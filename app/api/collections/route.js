import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function GET() {
  try {
    const collections =
      await prisma.collection.findMany({
        where: {
          enabled: true,
        },
        orderBy: {
          createdAt: "desc",
        },
      });

    return NextResponse.json(collections, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=240" } });
  } catch (error) {
    console.error(
      "GET /api/collections error:",
      error
    );

    return NextResponse.json(
      {
        error: "Failed to load collections.",
      },
      {
        status: 500,
      }
    );
  }
}