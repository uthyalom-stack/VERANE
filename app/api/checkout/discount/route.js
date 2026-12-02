import { NextResponse } from "next/server";
import { validateDiscountCodeForCart } from "@/lib/paystack";

export async function POST(request) {
  try {
    const body = await request.json();
    const result = await validateDiscountCodeForCart({
      items: body?.items,
      discountCode: body?.discountCode,
    });
    return NextResponse.json({ success: true, discount: result });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error?.message || "Unable to validate discount." },
      { status: 400 }
    );
  }
}
