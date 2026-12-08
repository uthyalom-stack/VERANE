import { GetObjectCommand, HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";

export const dynamic = "force-dynamic";

const MEDIA_CACHE_CONTROL = "public, max-age=31536000, s-maxage=31536000, immutable";
let storageClient;

function notFound() {
  return new Response("Not found", { status: 404 });
}

function getStorageClient() {
  if (storageClient) return storageClient;

  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  if (!accountId || !accessKeyId || !secretAccessKey) return null;

  // Reuse one connection pool/client for requests handled by the same Worker isolate.
  storageClient = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
    maxAttempts: 2,
  });
  return storageClient;
}

async function serve(request, context, headOnly = false) {
  const params = await context.params;
  const parts = Array.isArray(params?.key) ? params.key : [];
  const key = parts.join("/");

  // Only product-upload objects are publicly readable through this route.
  if (!key.startsWith("uploads/") || key.includes("..") || key.includes("\\\\")) {
    return notFound();
  }

  // Product uploads use unique object keys, so a year-long edge/browser cache is safe.
  // The Worker Cache API is important here: ordinary Cache-Control alone does not
  // guarantee that a workers.dev response is stored at Cloudflare's edge.
  const edgeCache = !headOnly ? globalThis.caches?.default : null;
  const cacheKey = edgeCache ? new Request(request.url, { method: "GET" }) : null;

  if (edgeCache && cacheKey) {
    try {
      const cached = await edgeCache.match(cacheKey);
      if (cached) {
        const headers = new Headers(cached.headers);
        headers.set("X-VERANE-MEDIA-CACHE", "HIT");
        return new Response(cached.body, {
          status: cached.status,
          statusText: cached.statusText,
          headers,
        });
      }
    } catch (error) {
      console.warn("[product-media] Edge cache lookup failed", error?.message || error);
    }
  }

  const s3 = getStorageClient();
  if (!s3) return new Response("Image storage unavailable", { status: 503 });

  try {
    const bucket = process.env.R2_BUCKET_NAME?.trim() || "verane";
    const result = await s3.send(
      headOnly
        ? new HeadObjectCommand({ Bucket: bucket, Key: key })
        : new GetObjectCommand({ Bucket: bucket, Key: key })
    );

    const headers = new Headers();
    headers.set("Content-Type", result.ContentType || "application/octet-stream");
    headers.set("Cache-Control", MEDIA_CACHE_CONTROL);
    if (result.ETag) headers.set("ETag", result.ETag);
    if (result.ContentLength != null) headers.set("Content-Length", String(result.ContentLength));
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("X-VERANE-MEDIA-CACHE", "MISS");

    const body = headOnly
      ? null
      : (result.Body?.transformToWebStream
          ? result.Body.transformToWebStream()
          : result.Body);

    const response = new Response(body, { status: 200, headers });

    if (edgeCache && cacheKey && response.ok) {
      try {
        // Cache API stores an independent clone; the original streams to the visitor.
        await edgeCache.put(cacheKey, response.clone());
      } catch (error) {
        console.warn("[product-media] Edge cache write failed", error?.message || error);
      }
    }

    return response;
  } catch (error) {
    const status = error?.$metadata?.httpStatusCode;
    if (status === 404 || error?.name === "NoSuchKey" || error?.name === "NotFound") {
      return notFound();
    }
    console.error("[product-media] R2 read failed", {
      name: error?.name || "Error",
      message: error?.message || String(error),
      code: error?.Code || error?.code || null,
    });
    return new Response("Image unavailable", { status: 502 });
  }
}

export async function GET(request, context) {
  return serve(request, context, false);
}

export async function HEAD(request, context) {
  return serve(request, context, true);
}
