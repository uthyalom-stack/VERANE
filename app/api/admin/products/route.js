import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAdminSession } from "@/lib/admin-auth";

export async function GET() {
  try {
    const admin = await getAdminSession();

    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized." },
        { status: 401 }
      );
    }

    if (admin.isSuperAdmin) {
      return NextResponse.json(
        {
          success: false,
          error: "Super Admin does not manage store products.",
        },
        { status: 403 }
      );
    }

    // The list screen only renders these fields. Avoid loading every Product
    // scalar and unrelated relations: older Turso databases can have additive
    // schema drift even after the core product columns have been repaired.
    const products = await prisma.product.findMany({
      where: {
        brand: admin.brand,
        archivedAt: null,
      },
      select: {
        id: true,
        name: true,
        brand: true,
        price: true,
        inventory: true,
        images: true,
        category: true,
        createdAt: true,
        categoryRef: {
          select: {
            name: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return NextResponse.json(products);
  } catch (error) {
    // Keep the browser response generic, but log Prisma's structured fields so
    // Cloudflare Workers observability can expose the actual database failure.
    console.error("[admin-products] GET failed", {
      name: error?.name || "Error",
      message: error?.message || String(error),
      code: error?.code || null,
      meta: error?.meta || null,
      clientVersion: error?.clientVersion || null,
    });

    return NextResponse.json(
      {
        success: false,
        error: "Failed to load products.",
      },
      { status: 500 }
    );
  }
}

