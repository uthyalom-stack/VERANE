import { NextResponse } from "next/server";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import prisma from "@/lib/prisma";
import { getAdminSession } from "@/lib/admin-auth";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

const EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

/**
 * Moves one legacy base64 product image to R2 per request.
 * The super-admin layout calls this repeatedly until no base64 product images remain.
 */
export async function POST() {
  const admin = await getAdminSession();

  if (!admin?.isSuperAdmin) {
    return NextResponse.json(
      { success: false, error: "Super Admin access is required." },
      { status: 403 }
    );
  }

  const requiredConfig = [
    "R2_ACCOUNT_ID",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
    "R2_PUBLIC_URL",
  ];
  const missing = requiredConfig.filter((key) => !process.env[key]?.trim());

  if (missing.length) {
    return NextResponse.json(
      { success: false, error: "R2 image storage is not fully configured." },
      { status: 503 }
    );
  }

  try {
    const product = await prisma.product.findFirst({
      where: { images: { contains: "data:image/" } },
      orderBy: { createdAt: "asc" },
      select: { id: true, images: true },
    });

    if (!product) {
      return NextResponse.json({
        success: true,
        migratedImages: 0,
        remaining: 0,
        complete: true,
      });
    }

    let images;
    try {
      images = typeof product.images === "string"
        ? JSON.parse(product.images || "[]")
        : product.images;
    } catch {
      return NextResponse.json(
        { success: false, error: "A product has an unreadable image list.", failedCount: 1 },
        { status: 422 }
      );
    }

    if (!Array.isArray(images)) {
      return NextResponse.json(
        { success: false, error: "A product image list is not an array.", failedCount: 1 },
        { status: 422 }
      );
    }

    const imageIndex = images.findIndex(
      (image) => typeof image === "string" && image.startsWith("data:image/")
    );

    if (imageIndex < 0) {
      return NextResponse.json(
        { success: false, error: "A legacy image record could not be parsed.", failedCount: 1 },
        { status: 422 }
      );
    }

    const dataUrl = images[imageIndex];
    const match = /^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i.exec(dataUrl);

    if (!match || !ALLOWED_TYPES.has(match[1].toLowerCase())) {
      return NextResponse.json(
        { success: false, error: "A legacy product image uses an unsupported format.", failedCount: 1 },
        { status: 422 }
      );
    }

    const contentType = match[1].toLowerCase();
    const buffer = Buffer.from(match[2], "base64");

    if (!buffer.length || buffer.length > 10 * 1024 * 1024) {
      return NextResponse.json(
        { success: false, error: "A legacy product image is empty or exceeds 10MB.", failedCount: 1 },
        { status: 422 }
      );
    }

    const s3 = new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID.trim()}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID.trim(),
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY.trim(),
      },
      maxAttempts: 2,
    });

    const key = `uploads/products/${product.id}/legacy-${imageIndex}-${Date.now()}.${EXTENSIONS[contentType]}`;

    await s3.send(new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME?.trim() || "verane",
      Key: key,
      Body: buffer,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    }));

    images[imageIndex] = `${process.env.R2_PUBLIC_URL.trim().replace(/\/$/, "")}/${key}`;

    await prisma.product.update({
      where: { id: product.id },
      data: { images: JSON.stringify(images) },
    });

    const remaining = await prisma.product.count({
      where: { images: { contains: "data:image/" } },
    });

    return NextResponse.json({
      success: true,
      migratedImages: 1,
      productId: product.id,
      remaining,
      complete: remaining === 0,
    });
  } catch (error) {
    console.error("Legacy product image migration error:", {
      name: error?.name,
      message: error?.message,
      code: error?.code,
    });
    return NextResponse.json(
      { success: false, error: "Could not migrate a legacy product image to R2.", failedCount: 1 },
      { status: 500 }
    );
  }
}
