import { isProEnabled } from "@/lib/feature-flags";
import { NextResponse } from "next/server";
import { getStripe, getStripeCatalog } from "../../../../../pro/licensing/stripe";
import { isRevocationConfigured } from "../../../../../pro/licensing/revocation";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const stripe = getStripe();
  const catalog = getStripeCatalog();
  if (
    !isProEnabled() ||
    !stripe ||
    !catalog ||
    !process.env.LICENSE_KEY_SECRET ||
    !process.env.RESEND_API_KEY ||
    !isRevocationConfigured()
  )
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  try {
    const site = new URL(request.url).origin;
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [{ price: catalog.priceId, quantity: 1 }],
      managed_payments: { enabled: true },
      success_url: `${site}/pro/thank-you?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${site}/pro`,
      custom_text: {
        submit: {
          message:
            "JSON Viewer PRO: ad-free access. One-time purchase; existing JSON tools stay free.",
        },
      },
    });
    if (!session.url) throw new Error("missing_checkout_url");
    return NextResponse.json(
      { url: session.url },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    console.warn("[stripe] checkout_unavailable");
    return NextResponse.json(
      { error: "checkout_unavailable" },
      { status: 502 }
    );
  }
}
