import { NextResponse } from "next/server";
import { isStripeTestEnvironment } from "../../../lib/stripe-donation";
import { DONATION_WEBHOOK_EVENTS, getStripeTestClient } from "../../../lib/stripe-test-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isStripeTestEnvironment()) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const secret = process.env.STRIPE_TEST_WEBHOOK_SECRET?.trim();
  const signature = request.headers.get("stripe-signature");
  if (!secret || !secret.startsWith("whsec_")) return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
  if (!signature) return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  if (Number(request.headers.get("content-length") ?? 0) > 1_048_576) return NextResponse.json({ error: "Payload too large" }, { status: 413 });

  try {
    const raw = await request.text();
    if (raw.length > 1_048_576) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    const stripe = getStripeTestClient();
    const event = stripe.webhooks.constructEvent(raw, signature, secret);
    if (event.livemode) return NextResponse.json({ error: "Live events are not accepted" }, { status: 400 });
    // Sandbox verification only: Stripe remains the source of truth. No
    // persistent accounting, emails or other side effects on retry.
    if (DONATION_WEBHOOK_EVENTS.has(event.type)) console.info("Stripe test event verified", event.type, event.id);
    return NextResponse.json({ received: true, mode: "test" });
  } catch {
    return NextResponse.json({ error: "Invalid webhook" }, { status: 400 });
  }
}
