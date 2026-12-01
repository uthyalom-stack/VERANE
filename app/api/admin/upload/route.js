import { NextResponse } from "next/server";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getAdminSession } from "@/lib/admin-auth";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

const EXTENSION_TYPES = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
};

/**
 * Determines the allowed image MIME type for a file.
 * @param {File} file - The file whose MIME type or filename extension is checked.
 * @return {string} The recognized MIME type, or an empty string for unsupported files.
 */
function getFileType(file) {
  if (ALLOWED_TYPES.has(file.type)) return file.type;

  const extension = file.name?.split(".").pop()?.toLowerCase() || "";
  return EXTENSION_TYPES[extension] || "";
}

function detectImageType(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))) return "image/png";
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (buffer.length >= 6) {
    const signature = buffer.toString("ascii", 0, 6);
    if (signature === "GIF87a" || signature === "GIF89a") return "image/gif";
  }
  if (buffer.length >= 16 && buffer.toString("ascii", 4, 8) === "ftyp") {
    // ISO-BMFF major_brand is at byte 8; compatible brands follow the
    // minor-version field and may identify AVIF even when major_brand is mif1.
    for (let offset = 8; offset + 4 <= Math.min(buffer.length, 64); offset += 4) {
      const brand = buffer.toString("ascii", offset, offset + 4);
      if (brand === "avif" || brand === "avis") return "image/avif";
    }
  }
  return "";
}

/**
 * Authenticates an admin and uploads a supported image to R2 storage.
 * @param {Request} request - The request containing the image in multipart form data.
 * @return {Promise<Response>} A response containing the uploaded image URL and key, or an error status.
 */
export async function POST(request) {
  const admin = await getAdminSession();

  if (!admin) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const startTime = Date.now();

  const configStatus = {
    R2_ACCOUNT_ID: Boolean(process.env.R2_ACCOUNT_ID?.trim()),
    R2_ACCESS_KEY_ID: Boolean(process.env.R2_ACCESS_KEY_ID?.trim()),
    R2_SECRET_ACCESS_KEY: Boolean(process.env.R2_SECRET_ACCESS_KEY?.trim()),
    R2_PUBLIC_URL: Boolean(process.env.R2_PUBLIC_URL?.trim()),
    R2_BUCKET_NAME: Boolean(process.env.R2_BUCKET_NAME?.trim()),
  };

  console.log(`[R2 UPLOAD] Config check at ${new Date(startTime).toISOString()}:`, JSON.stringify(configStatus));

  if (
    !process.env.R2_ACCOUNT_ID?.trim() ||
    !process.env.R2_ACCESS_KEY_ID?.trim() ||
    !process.env.R2_SECRET_ACCESS_KEY?.trim() ||
    !process.env.R2_PUBLIC_URL?.trim()
  ) {
    console.error(`[R2 UPLOAD] Missing required environment variables at ${Date.now() - startTime}ms`);
    return NextResponse.json(
      {
        success: false,
        error: "Image storage is not configured on the server.",
      },
      { status: 500 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || typeof file === "string") {
      return NextResponse.json(
        { success: false, error: "No file selected." },
        { status: 400 }
      );
    }

    if (file.size <= 0) {
      return NextResponse.json(
        { success: false, error: "The selected image is empty." },
        { status: 400 }
      );
    }

    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { success: false, error: "Image must be smaller than 10MB." },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const contentType = detectImageType(buffer);
    const declaredType = getFileType(file);

    if (!contentType || !ALLOWED_TYPES.has(contentType) || (declaredType && declaredType !== contentType)) {
      return NextResponse.json(
        {
          success: false,
          error: "The uploaded file is not a valid supported image. Use JPG, PNG, WEBP, GIF or AVIF.",
        },
        { status: 400 }
      );
    }

    const extension = contentType === "image/jpeg"
      ? "jpg"
      : contentType.split("/")[1];

    const filename = `${Date.now()}-${Math.random()
      .toString(36)
      .substring(2, 10)}.${extension}`;

    const key = `uploads/${filename}`;

    console.log(`[R2 UPLOAD] Prepared buffer (${buffer.length} bytes) in ${Date.now() - startTime}ms. Initializing S3Client...`);

    const s3 = new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID.trim()}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID.trim(),
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY.trim(),
      },
      maxAttempts: 2,
    });

    const bucketName = process.env.R2_BUCKET_NAME?.trim() || "verane";

    console.log(`[R2 UPLOAD] Sending PutObjectCommand to bucket '${bucketName}' at ${Date.now() - startTime}ms...`);

    await s3.send(
      new PutObjectCommand({
        Bucket: bucketName,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        CacheControl: "public, max-age=31536000, immutable",
      })
    );

    const publicUrl = `${process.env.R2_PUBLIC_URL.trim().replace(/\/$/, "")}/${key}`;

    console.log(`[R2 UPLOAD] Upload completed successfully in ${Date.now() - startTime}ms`);

    return NextResponse.json({
      success: true,
      url: publicUrl,
      key,
    });
  } catch (error) {
    const errorDuration = Date.now() - startTime;
    console.error(`[R2 UPLOAD ERROR] Failed after ${errorDuration}ms:`, {
      name: error?.name,
      message: error?.message,
      code: error?.code,
    });

    return NextResponse.json(
      {
        success: false,
        error: "Failed to upload image to storage.",
      },
      { status: 500 }
    );
  }
}
