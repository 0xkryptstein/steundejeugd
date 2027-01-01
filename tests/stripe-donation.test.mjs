import test from "node:test";
import assert from "node:assert/strict";
import {
  DONATION_AMOUNTS, parseDonationAmount, parseFrequency, isStripeTestEnvironment,
  isStripeTestKey, checkoutOrigin, createDonationSessionParams, isTestSessionId,
  isSubmissionId, allowCheckoutAttempt,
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
