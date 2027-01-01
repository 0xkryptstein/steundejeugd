import { NextResponse } from "next/server";
import {
  allowCheckoutAttempt, checkoutOrigin, createDonationSessionParams, isStripeTestEnvironment, isStripeTestKey,
  isTrustedStripeCheckoutUrl, parseCheckoutBody,
} from "../../../lib/stripe-donation";
import { getStripeTestClient } from "../../../lib/stripe-test-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const errorJson = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

/** Read-only sandbox readiness probe; never returns API keys or Stripe objects. */
export async function GET() {
  if (!isStripeTestEnvironment()) return errorJson("Not found", 404);
  if (!isStripeTestKey(process.env.STRIPE_TEST_SECRET_KEY)) return errorJson("Stripe test key missing or invalid", 503);
  try {
    await getStripeTestClient().products.list({ limit: 1 });
    return NextResponse.json({ ready: true, mode: "test" }, { headers: { "Cache-Control": "private, max-age=60" } });
  } catch {
    return errorJson("Stripe test connection unavailable", 503);
  }
}

export async function POST(request: Request) {
  if (!isStripeTestEnvironment()) return errorJson("not_found", 404);
  const origin = checkoutOrigin(request.url, request.headers.get("origin"));
  if (!origin) return errorJson("invalid_origin", 403);
  if (!isStripeTestKey(process.env.STRIPE_TEST_SECRET_KEY)) return errorJson("unavailable", 503);
  const ip = (request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim().slice(0, 100);
  if (!allowCheckoutAttempt(ip)) return errorJson("rate_limit", 429);
  if (!(request.headers.get("content-type") ?? "").startsWith("application/x-www-form-urlencoded")) return errorJson("invalid_request", 415);
  if (Number(request.headers.get("content-length") ?? 0) > 1024) return errorJson("invalid_request", 413);
  let parsed: ReturnType<typeof parseCheckoutBody>;
  try {
    const body = await request.text();
    if (body.length > 1024) return errorJson("invalid_request", 413);
    parsed = parseCheckoutBody(body);
  } catch { return errorJson("invalid_request", 400); }
  if (!parsed.ok) return errorJson(parsed.error, 400);
  const { amount, frequency, submissionId } = parsed.value;
  try {
    const client = getStripeTestClient();
    const params = createDonationSessionParams(amount, frequency, origin, process.env.STRIPE_TEST_DONATION_PRODUCT_ID);
    const session = await client.checkout.sessions.create(params, { idempotencyKey: "sdj-test-" + submissionId });
    if (session.livemode || !isTrustedStripeCheckoutUrl(session.url)) {
      console.warn("Stripe sandbox checkout response rejected");
      return errorJson("unavailable", 502);
    }
    return NextResponse.json({ checkoutUrl: session.url, mode: "test" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    // Stripe exceptions may contain credentials, request details or personal data.
    console.warn("Stripe sandbox checkout session creation failed");
    return errorJson("unavailable", 502);
  }
}
