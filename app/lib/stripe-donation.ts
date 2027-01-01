import type Stripe from "stripe";

export const DONATION_AMOUNTS = [5, 10, 25, 50, 100, 250] as const;
export const MIN_DONATION_CENTS = 100;
export const MAX_DONATION_CENTS = 1_000_000;
export const DONATION_MARKER = "steundejeugd-donation";
export type DonationFrequency = "once" | "monthly";
type Env = Record<string, string | undefined>;

/** Fail closed: never enable a test payment on Vercel Production. */
export function isStripeTestEnvironment(env: Env = process.env): boolean {
  if (env.VERCEL_ENV === "production" || env.VERCEL_TARGET_ENV === "production") return false;
  return env.VERCEL_ENV === "preview" || env.VERCEL_ENV === "development" ||
    (!env.VERCEL_ENV && (env.NODE_ENV === "development" || env.STRIPE_ALLOW_LOCAL_TEST === "true"));
}

export function isStripeTestKey(value: string | undefined): boolean {
  return typeof value === "string" && /^(?:sk|rk)_test_[A-Za-z0-9_]+$/.test(value.trim());
}

export function parseDonationAmount(value: unknown): number | null {
  if (typeof value !== "string" || value.length > 12) return null;
  const normalized = value.trim().replace(",", ".");
  if (!/^\d{1,5}(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents >= MIN_DONATION_CENTS && cents <= MAX_DONATION_CENTS ? cents : null;
}

export function parseFrequency(value: unknown): DonationFrequency | null {
  return value === "once" || value === "monthly" ? value : null;
}

export function isSubmissionId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export type CheckoutRequest = { amount: number; frequency: DonationFrequency; submissionId: string };
export type CheckoutInputError = "invalid_amount" | "invalid_frequency" | "invalid_session" | "invalid_request";

/** Serialize the selected value directly, not via a React-managed hidden field. */
export function buildCheckoutBody(amount: string, frequency: DonationFrequency, submissionId: string): URLSearchParams {
  return new URLSearchParams({ amount, frequency, submission_id: submissionId });
}

export function parseCheckoutBody(body: string): { ok: true; value: CheckoutRequest } | { ok: false; error: CheckoutInputError } {
  const form = new URLSearchParams(body);
  if (["frequency", "amount", "submission_id"].some(key => form.getAll(key).length > 1)) return { ok: false, error: "invalid_request" };
  const amount = parseDonationAmount(form.get("amount"));
  if (amount === null) return { ok: false, error: "invalid_amount" };
  const frequency = parseFrequency(form.get("frequency"));
  if (!frequency) return { ok: false, error: "invalid_frequency" };
  const submissionId = form.get("submission_id");
  if (!isSubmissionId(submissionId)) return { ok: false, error: "invalid_session" };
  return { ok: true, value: { amount, frequency, submissionId } };
}

export function isTrustedStripeCheckoutUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password && !u.port &&
      ["checkout.stripe.com", "pay.steundejeugd.nl"].includes(u.hostname);
  } catch { return false; }
}

export function isTestSessionId(value: unknown): value is string {
  return typeof value === "string" && /^cs_test_[a-zA-Z0-9]{10,250}$/.test(value);
}

function safeBase(value: string | undefined, allowLocal = false): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.search || url.hash || url.pathname !== "/") return null;
    if (url.protocol === "https:" || (allowLocal && url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) return url.origin;
  } catch { /* Invalid config */ }
  return null;
}

/** Never use an arbitrary incoming Host header for Stripe redirect URLs. */
export function checkoutOrigin(requestUrl: string, origin: string | null, env: Env = process.env): string | null {
  if (!origin || !isStripeTestEnvironment(env)) return null;
  const local = !env.VERCEL_ENV;
  const candidate = safeBase(origin, local);
  if (!candidate) return null;
  const allowed = new Set([
    safeBase(env.STRIPE_TEST_BASE_URL, local),
    safeBase(env.VERCEL_URL ? "https://" + env.VERCEL_URL : undefined),
    safeBase(env.VERCEL_BRANCH_URL ? "https://" + env.VERCEL_BRANCH_URL : undefined),
  ].filter(Boolean));
  if (local) {
    try {
      const current = new URL(requestUrl);
      if (["localhost", "127.0.0.1", "[::1]"].includes(current.hostname)) {
        allowed.add(safeBase(current.origin, true));
      }
    } catch { /* Invalid request */ }
  }
  return allowed.has(candidate) ? candidate : null;
}

export function formatDonation(cents: number): string {
  return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(cents / 100);
}

/** Short-lived, per-instance burst control; preview access protection is the primary guard. */
const attemptWindows = new Map<string, { started: number; count: number }>();
export function allowCheckoutAttempt(key: string, now = Date.now()): boolean {
  const windowSize = 60_000;
  for (const [k, item] of attemptWindows) if (now - item.started >= windowSize) attemptWindows.delete(k);
  let current = attemptWindows.get(key);
  if (!current) {
    if (attemptWindows.size >= 1000) return false;
    current = { started: now, count: 0 };
    attemptWindows.set(key, current);
  }
  if (current.count >= 10) return false;
  current.count++;
  return true;
}

export function createDonationSessionParams(
  amount: number,
  frequency: DonationFrequency,
  origin: string,
  productId?: string,
): Stripe.Checkout.SessionCreateParams {
  const monthly = frequency === "monthly";
  const metadata = { purpose: DONATION_MARKER, environment: "test", frequency };
  const priceData: Stripe.Checkout.SessionCreateParams.LineItem.PriceData = {
    currency: "eur",
    unit_amount: amount,
    ...(productId && /^prod_[a-zA-Z0-9]+$/.test(productId)
      ? { product: productId }
      : { product_data: { name: "Donatie Stichting Steun de Jeugd", description: monthly ? "Maandelijkse vrijwillige bijdrage" : "Eenmalige vrijwillige bijdrage" } }),
    ...(monthly ? { recurring: { interval: "month" as const } } : {}),
  };
  return {
    mode: monthly ? "subscription" : "payment",
    line_items: [{ price_data: priceData, quantity: 1 }],
    locale: "nl",
    ...(monthly
      ? { subscription_data: { metadata } }
      : { submit_type: "donate", payment_intent_data: { metadata } }),
    metadata,
    success_url: origin + "/doneren/bedankt?session_id={CHECKOUT_SESSION_ID}",
    cancel_url: origin + "/doneren?stripe=cancelled#stripe-donations",
  };
}

