import test from "node:test";
import assert from "node:assert/strict";
import {
  aggregate, bitcoinReceipt, decimal, evmReceipts, readWalletStats, readPrice, solanaReceipt,
} from "../app/lib/crypto-tracker.ts";
import { cryptoWallets, walletDecimals } from "../app/lib/crypto-wallets.ts";

const BTC = cryptoWallets.find(w => w.ticker === "BTC");
const ETH = cryptoWallets.find(w => w.ticker === "ETH");
const USDC = cryptoWallets.find(w => w.ticker === "USDC");
const SOL = cryptoWallets.find(w => w.ticker === "SOL");
const USDC_CONTRACT = "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48";
const excluded = new Set(["0xown", "own-sol", "own-btc"]);
const time = 1798675200;
const json = data => new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } });

test("exact native-unit decimals do not lose precision", () => {
  assert.equal(decimal(1234567890123456789n, 18), "1.234567890123456789");
  assert.equal(decimal(1n, 8), "0.00000001");
  assert.equal(decimal(0n, 6), "0");
});

test("aggregation keeps spending separate and counts multiple transfers of one transaction once", () => {
  const x = aggregate([
    { id: "a", amount: 12n, timestamp: time },
    { id: "a", amount: 3n, timestamp: time },
    { id: "old", amount: 100n, timestamp: time - 100 },
  ], 2n, time);
  assert.equal(x.received, 15n);
  assert.equal(x.balance, 2n);
  assert.equal(x.transactionCount, 1);
  assert.equal(x.lastReceivedAt, new Date(time * 1000).toISOString());
});

function btcTx(id, sender, outputs, confirmed = true) {
  return { txid: id, status: { confirmed, block_time: time }, vin: [{ prevout: { scriptpubkey_address: sender } }], vout: outputs.map(value => ({ scriptpubkey_address: BTC.address, value })) };
}

test("BTC excludes unconfirmed transactions and change sent from its own or known wallets", () => {
  assert.equal(bitcoinReceipt(btcTx("received", "sender", [100, 200]), BTC.address, excluded)?.amount, 300n);
  assert.equal(bitcoinReceipt(btcTx("change", BTC.address, [500]), BTC.address, excluded), null);
  assert.equal(bitcoinReceipt(btcTx("own", "own-btc", [500]), BTC.address, excluded), null);
  assert.equal(bitcoinReceipt(btcTx("pending", "sender", [500], false), BTC.address, excluded), null);
});

test("ETH counts successful external and internal receipts, not self / failed / duplicate root", () => {
  const normal = { hash: "a", from: "0xSender", to: ETH.address.toUpperCase().replace("0X", "0x"), value: "500", isError: "0", txreceipt_status: "1", timeStamp: String(time) };
  const receipts = evmReceipts([normal, { ...normal, hash: "b", isError: "1" }, { ...normal, hash: "c", from: ETH.address }, { ...normal, hash: "d", from: "0xown" }], [
    { ...normal, traceId: "0" },
    { ...normal, hash: "e", traceId: "0_1", value: "200" },
  ], [], ETH.address, excluded, "ETH");
  assert.deepEqual(receipts.map(r => [r.id, r.amount]), [["a", 500n], ["e", 200n]]);
});

test("USDC counts official contract only and preserves multiple logs", () => {
  const transfer = { hash: "token-tx", from: "0xsender", to: USDC.address, contractAddress: USDC_CONTRACT, value: "1000000", timeStamp: String(time) };
  const receipts = evmReceipts([], [], [transfer, { ...transfer, value: "250000" }, { ...transfer, contractAddress: "0xspam" }, { ...transfer, from: USDC.address }], USDC.address, excluded, "USDC");
  assert.equal(aggregate(receipts, 0n, null).received, 1250000n);
  assert.equal(aggregate(receipts, 0n, null).transactionCount, 1);
});

function solTransfer(source, lamports, program = "system") {
  return { program, parsed: { type: "transfer", info: { source, destination: SOL.address, lamports } } };
}

test("SOL native system transfers include inner transfers, not failed, SPL or own transfers", () => {
  const tx = {
    blockTime: time,
    meta: { err: null, innerInstructions: [{ instructions: [solTransfer("outside", 200), solTransfer("own-sol", 90)] }] },
    transaction: { message: { instructions: [solTransfer("other", 100), solTransfer("other", 700, "spl-token"), solTransfer(SOL.address, 80)] } },
  };
  assert.equal(solanaReceipt(tx, "a", SOL.address, excluded)?.amount, 300n);
  assert.equal(solanaReceipt({ ...tx, meta: { ...tx.meta, err: { type: "failure" } } }, "b", SOL.address, excluded), null);
});

test("end-to-end BTC history reports true cumulative receipts and distinct balance", async (t) => {
  t.mock.method(globalThis, "fetch", async url => String(url).endsWith("/txs/chain")
    ? json([btcTx("receipt", "sender", [800]), btcTx("change", BTC.address, [200])])
    : json({ chain_stats: { funded_txo_sum: 1000, spent_txo_sum: 800, tx_count: 2 } }));
  const result = await readWalletStats(BTC, walletDecimals.BTC);
  assert.equal(result.received, "0.000008");
  assert.equal(result.balance, "0.000002");
  assert.equal(result.transactionCount, 1);
});

test("an upstream error does not become a zero donation amount", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("Unavailable", { status: 503 }));
  await assert.rejects(readWalletStats(BTC, walletDecimals.BTC), /Upstream request failed/);
});

test("price only uses a valid positive EUR quote", async (t) => {
  t.mock.method(globalThis, "fetch", async url => {
    assert.match(String(url), /pair=XBTEUR$/);
    return json({ error: [], result: { XXBTZEUR: { c: ["75000.00", "1.0"] } } });
  });
  assert.equal((await readPrice("BTC")).rate, 75000);
});
