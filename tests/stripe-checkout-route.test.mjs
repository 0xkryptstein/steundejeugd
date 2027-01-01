import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import * as donation from "../app/lib/stripe-donation.ts";

const require = createRequire(import.meta.url);
const routeSource = readFileSync(new URL("../app/api/stripe/checkout/route.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(routeSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
const origin = "https://preview.example";
const id = "550e8400-e29b-41d4-a716-446655440000";

// Execute the actual route with the official NextResponse implementation;
// replace only the Stripe network client with an isolated fake.
function loadRoute(create) {
  const mockRequire = specifier => {
    if (specifier === "../../../lib/stripe-donation") return donation;
    if (specifier === "../../../lib/stripe-test-server") return {
      getStripeTestClient: () => ({ checkout: { sessions: { create } } }),
    };
    return require(specifier);
  };
  const exports = {};
  new Function("require", "exports", outputText)(mockRequire, exports);
  return exports;
}

function request(body, ip = "test-route") {
  return new Request(origin + "/api/stripe/checkout", {
    method: "POST",
    headers: { origin, "x-vercel-forwarded-for": ip },
    body,
  });
}

test("actual checkout POST returns a safe redirect URL for both frequencies", async () => {
  const env = { ...process.env };
  Object.assign(process.env, {
    VERCEL_ENV: "preview",
    VERCEL_TARGET_ENV: "preview",
    VERCEL_URL: "preview.example",
    STRIPE_TEST_SECRET_KEY: "sk_test_fake",
  });
  const calls = [];
  const { POST } = loadRoute(async (params, options) => {
    calls.push({ params, options });
    return { livemode: false, url: "https://checkout.stripe.com/c/pay/cs_test_fake" };
  });
  try {
    for (const [amount, frequency, cents, mode] of [["25", "monthly", 2500, "subscription"], ["12,34", "once", 1234, "payment"]]) {
      const response = await POST(request(donation.buildCheckoutBody(amount, frequency, id)));
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { checkoutUrl: "https://checkout.stripe.com/c/pay/cs_test_fake", mode: "test" });
      const { params, options } = calls.at(-1);
      assert.equal(params.mode, mode);
      assert.equal(params.line_items[0].price_data.unit_amount, cents);
      assert.equal(params.line_items[0].price_data.recurring?.interval, mode === "subscription" ? "month" : undefined);
      assert.equal(options.idempotencyKey, "sdj-test-" + id);
    }
    const invalid = await POST(request(new URLSearchParams({ amount: "25", frequency: "monthly", submission_id: "" })));
    assert.equal(invalid.status, 400);
    assert.deepEqual(await invalid.json(), { error: "invalid_session" });
    assert.equal(calls.length, 2);

    const blocked = loadRoute(async () => ({ livemode: true, url: "https://checkout.stripe.com/c/pay/cs_live_fake" }));
    const response = await blocked.POST(request(donation.buildCheckoutBody("25", "monthly", id)));
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { error: "unavailable" });

    process.env.VERCEL_ENV = "production";
    const production = await POST(request(donation.buildCheckoutBody("25", "monthly", id)));
    assert.equal(production.status, 404);
    assert.equal(calls.length, 2);
  } finally {
    for (const key of ["VERCEL_ENV", "VERCEL_TARGET_ENV", "VERCEL_URL", "STRIPE_TEST_SECRET_KEY"]) {
      if (env[key] === undefined) delete process.env[key];
      else process.env[key] = env[key];
    }
  }
});
