import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

function notFound() {
  return new Response("Not found", { status: 404 });
}

async function serve(request, context) {
  try {
    const params = await context.params;
    const parts = Array.isArray(params?.key) ? params.key : [];
    const key = parts.join("/");

    if (!key.startsWith("uploads/") || key.includes("..") || key.includes("\\")) {
      return notFound();
    }

    const { env } = getCloudflareContext();
    const bucket = env.VERANE_MEDIA;
    if (!bucket) return new Response("Image storage unavailable", { status: 503 });

    const object = await bucket.get(key);
    if (!object) return notFound();

    const headers = new Headers();
    headers.set("Content-Type", object.httpMetadata?.contentType || "application/octet-stream");
    headers.set("Cache-Control", object.httpMetadata?.cacheControl || "public, max-age=31536000, immutable");
    headers.set("ETag", object.httpEtag);
    headers.set("X-Content-Type-Options", "nosniff");
    if (object.size != null) headers.set("Content-Length", String(object.size));

    return new Response(request.method === "HEAD" ? null : object.body, { status: 200, headers });
  } catch (error) {
    console.error("[product-media] R2 read failed", {
      name: error?.name || "Error",
      message: error?.message || String(error),
    });
    return new Response("Image unavailable", { status: 502 });
  }
}

export async function GET(request, context) {
  return serve(request, context);
}

export async function HEAD(request, context) {
  return serve(request, context);
}
