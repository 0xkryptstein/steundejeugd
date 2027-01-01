import test from "node:test";
import assert from "node:assert/strict";
import {
  DONATION_AMOUNTS, parseDonationAmount, parseFrequency, isStripeTestEnvironment,
  isStripeTestKey, checkoutOrigin, createDonationSessionParams, isTestSessionId,
  isSubmissionId, allowCheckoutAttempt, buildCheckoutBody, parseCheckoutBody, isTrustedStripeCheckoutUrl,
} from "../app/lib/stripe-donation.ts";

test("preset and custom amounts are exact integer cents", () => {
  for (const euros of DONATION_AMOUNTS) assert.equal(parseDonationAmount(String(euros)), euros * 100);
  for (const [value, cents] of [["5,42",542],["1",100],["25.5",2550],["10000",1000000]]) {
    assert.equal(parseDonationAmount(value), cents);
  }
  for (const value of ["0","0.99","10000.01","-5","1e3","5.001","5,2.1","NaN","",null,5]) assert.equal(parseDonationAmount(value),null);
  assert.equal(parseFrequency("once"),"once");
  assert.equal(parseFrequency("monthly"),"monthly");
  assert.equal(parseFrequency("yearly"),null);
});

test("production and live Stripe keys are always blocked", () => {
  assert.equal(isStripeTestEnvironment({VERCEL_ENV:"production", STRIPE_ALLOW_LOCAL_TEST:"true"}),false);
  assert.equal(isStripeTestEnvironment({VERCEL_ENV:"preview", VERCEL_TARGET_ENV:"production"}),false);
  assert.equal(isStripeTestEnvironment({VERCEL_ENV:"preview"}),true);
  assert.equal(isStripeTestEnvironment({NODE_ENV:"production"}),false);
  assert.equal(isStripeTestEnvironment({NODE_ENV:"development"}),true);
  assert.equal(isStripeTestKey("sk_test_example"),true);
  assert.equal(isStripeTestKey("rk_test_example"),true);
  assert.equal(isStripeTestKey("sk_live_example"),false);
  assert.equal(isStripeTestKey("pk_test_example"),false);
});

test("redirects are bound to an authorized origin; reject live domains", () => {
  const env = {VERCEL_ENV:"preview",VERCEL_URL:"example-preview.vercel.app",VERCEL_BRANCH_URL:"example-branch.vercel.app"};
  for (const host of ["example-preview.vercel.app","example-branch.vercel.app"]) {
    assert.equal(checkoutOrigin("https://"+host+"/api/stripe/checkout","https://"+host,env),"https://"+host);
  }
  for (const origin of ["https://evil.example","https://www.steundejeugd.nl","https://example-preview.vercel.app.evil.example","https://user@example-preview.vercel.app","http://example-preview.vercel.app",null]) {
    assert.equal(checkoutOrigin("https://example-preview.vercel.app/api/stripe/checkout",origin,env),null);
  }
  assert.equal(checkoutOrigin("http://localhost:3000/api/stripe/checkout","http://localhost:3000",{NODE_ENV:"development"}),"http://localhost:3000");
});

test("Stripe receives exactly the selected amount and frequency", () => {
  const origin = "https://example-preview.vercel.app";
  for (const euros of DONATION_AMOUNTS) {
    for (const frequency of ["once","monthly"]) {
      const session = createDonationSessionParams(euros*100,frequency,origin);
      assert.equal(session.mode,frequency==="monthly"?"subscription":"payment");
      assert.equal(session.line_items[0].price_data.unit_amount,euros*100);
      assert.equal(session.line_items[0].price_data.currency,"eur");
      assert.equal(session.line_items[0].price_data.recurring?.interval,frequency==="monthly"?"month":undefined);
      assert.equal(session.metadata.environment,"test");
      assert.equal(session.success_url,origin+"/doneren/bedankt?session_id={CHECKOUT_SESSION_ID}");
      assert.ok(session.cancel_url.startsWith(origin+"/doneren"));
    }
  }
  const custom = createDonationSessionParams(1234,"monthly",origin,"prod_Example");
  assert.equal(custom.line_items[0].price_data.product,"prod_Example");
  assert.equal(custom.line_items[0].price_data.unit_amount,1234);
  assert.equal(custom.line_items[0].price_data.product_data,undefined);
});

test("test session IDs, idempotency IDs, and request burst limit", () => {
  assert.ok(isTestSessionId("cs_test_abc1234567890"));
  assert.equal(isTestSessionId("cs_live_abc1234567890"),false);
  assert.ok(isSubmissionId("550e8400-e29b-41d4-a716-446655440000"));
  assert.equal(isSubmissionId("test"),false);
  for (let i=0;i<10;i++) assert.equal(allowCheckoutAttempt("unit-test",100),true);
  assert.equal(allowCheckoutAttempt("unit-test",100),false);
  assert.equal(allowCheckoutAttempt("unit-test",60100),true);
});

test("submit payload round-trips the exact selection and a stable request ID", () => {
  const id = "550e8400-e29b-41d4-a716-446655440000";
  for (const frequency of ["once", "monthly"]) {
    for (const euros of [...DONATION_AMOUNTS.map(String), "12,34", "10000"]) {
      const body = buildCheckoutBody(euros, frequency, id);
      assert.equal(body.get("submission_id"), id);
      assert.deepEqual(parseCheckoutBody(body.toString()), {
        ok: true, value: { amount: parseDonationAmount(euros), frequency, submissionId: id }
      });
      const selection = parseCheckoutBody(body.toString()).value;
      const params = createDonationSessionParams(selection.amount, selection.frequency, "https://preview.example");
      assert.equal(params.line_items[0].price_data.unit_amount, selection.amount);
      assert.equal(params.mode, frequency === "monthly" ? "subscription" : "payment");
    }
  }
});

test("missing request IDs don't falsely report a valid amount as invalid", () => {
  const id = "550e8400-e29b-41d4-a716-446655440000";
  assert.deepEqual(parseCheckoutBody("amount=25&frequency=monthly&submission_id="), { ok: false, error: "invalid_session" });
  assert.deepEqual(parseCheckoutBody("amount=25&frequency=monthly"), { ok: false, error: "invalid_session" });
  assert.deepEqual(parseCheckoutBody(buildCheckoutBody("0","monthly",id).toString()), { ok: false, error: "invalid_amount" });
  assert.deepEqual(parseCheckoutBody("amount=25&frequency=weekly&submission_id="+id), { ok: false, error: "invalid_frequency" });
  assert.deepEqual(parseCheckoutBody("amount=25&amount=50&frequency=monthly&submission_id="+id), { ok: false, error: "invalid_request" });
});

test("redirects only to trusted Stripe Checkout HTTPS domains", () => {
  for (const url of ["https://checkout.stripe.com/c/pay/cs_test_example","https://pay.steundejeugd.nl/c/pay/cs_test_example"]) assert.equal(isTrustedStripeCheckoutUrl(url),true);
  for (const url of [null,"http://checkout.stripe.com","https://checkout.stripe.com.evil.example","https://checkout.stripe.com:1234","https://attacker@checkout.stripe.com","javascript:alert(1)","https://steundejeugd.nl"]) assert.equal(isTrustedStripeCheckoutUrl(url),false);
});
