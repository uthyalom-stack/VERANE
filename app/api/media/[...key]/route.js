import { GetObjectCommand, HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";

export const dynamic = "force-dynamic";

function notFound() {
  return new Response("Not found", { status: 404 });
}

function getStorageClient() {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  if (!accountId || !accessKeyId || !secretAccessKey) return null;

  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
    maxAttempts: 2,
  });
}

async function serve(request, context, headOnly = false) {
  const params = await context.params;
  const parts = Array.isArray(params?.key) ? params.key : [];
  const key = parts.join("/");

  // Only product-upload objects are publicly readable through this route.
  if (!key.startsWith("uploads/") || key.includes("..") || key.includes("\\")) {
    return notFound();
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
    headers.set("Cache-Control", result.CacheControl || "public, max-age=31536000, immutable");
    if (result.ETag) headers.set("ETag", result.ETag);
    if (result.ContentLength != null) headers.set("Content-Length", String(result.ContentLength));
    headers.set("X-Content-Type-Options", "nosniff");

    const body = headOnly
      ? null
      : (result.Body?.transformToWebStream
          ? result.Body.transformToWebStream()
          : result.Body);

    return new Response(body, { status: 200, headers });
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
