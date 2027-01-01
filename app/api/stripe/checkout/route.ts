import { NextResponse } from "next/server";
import {
  allowCheckoutAttempt, checkoutOrigin, createDonationSessionParams, isStripeTestEnvironment, isStripeTestKey,
  isSubmissionId, parseDonationAmount, parseFrequency,
} from "../../../lib/stripe-donation";
import { getStripeTestClient, isTrustedStripeCheckoutUrl } from "../../../lib/stripe-test-server";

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
  if (!isStripeTestEnvironment()) return errorJson("Not found", 404);
  const origin = checkoutOrigin(request.url, request.headers.get("origin"));
  if (!origin) return errorJson("Invalid origin", 403);
  const back = (status: string) => NextResponse.redirect(origin + "/doneren?stripe=" + status + "#stripe-donations", 303);

  if (!isStripeTestKey(process.env.STRIPE_TEST_SECRET_KEY)) return back("unavailable");
  const ip = (request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim().slice(0, 100);
  if (!allowCheckoutAttempt(ip)) return back("rate_limit");
  if (!(request.headers.get("content-type") ?? "").startsWith("application/x-www-form-urlencoded")) return errorJson("Invalid content type", 415);
  if (Number(request.headers.get("content-length") ?? 0) > 1024) return errorJson("Request too large", 413);
  let form: URLSearchParams;
  try {
    const body = await request.text();
    if (body.length > 1024) return errorJson("Request too large", 413);
    form = new URLSearchParams(body);
    if (["frequency", "amount", "submission_id"].some(key => form.getAll(key).length !== 1)) return back("invalid");
  } catch { return back("invalid"); }
  const amount = parseDonationAmount(form.get("amount"));
  const frequency = parseFrequency(form.get("frequency"));
  const submissionId = form.get("submission_id");
  if (amount === null || !frequency || !isSubmissionId(submissionId)) return back("invalid");
  try {
    const client = getStripeTestClient();
    const params = createDonationSessionParams(amount, frequency, origin, process.env.STRIPE_TEST_DONATION_PRODUCT_ID);
    const session = await client.checkout.sessions.create(params, { idempotencyKey: "sdj-test-" + submissionId });
    if (session.livemode || !session.url || !isTrustedStripeCheckoutUrl(session.url)) return back("unavailable");
    return NextResponse.redirect(session.url, 303);
  } catch {
    // Stripe exceptions may contain credentials, request details or personal data.
    return back("unavailable");
  }
}
