import Stripe from "stripe";
import { DONATION_MARKER, isStripeTestEnvironment, isStripeTestKey } from "./stripe-donation";

export function getStripeTestClient(): Stripe {
  const secret = process.env.STRIPE_TEST_SECRET_KEY?.trim();
  if (!isStripeTestEnvironment() || !secret || !isStripeTestKey(secret)) {
    throw new Error("Stripe test configuration unavailable");
  }
  return new Stripe(secret, { timeout: 10_000, maxNetworkRetries: 1 });
}

export function isDonationTestSession(session: Stripe.Checkout.Session): boolean {
  return !session.livemode && session.currency === "eur" && session.metadata?.purpose === DONATION_MARKER &&
    session.metadata?.environment === "test" &&
    ((session.mode === "subscription" && session.metadata?.frequency === "monthly") ||
      (session.mode === "payment" && session.metadata?.frequency === "once"));
}

export const DONATION_WEBHOOK_EVENTS = new Set<string>([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "invoice.paid",
  "invoice.payment_failed",
  "customer.subscription.updated",
  "customer.subscription.deleted",
]);
