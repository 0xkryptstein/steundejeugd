import type { CryptoTicker, CryptoWallet } from "./crypto-wallets";

const ZERO = BigInt(0);
const MAX_HISTORY = 1000;
const USDC_CONTRACT = "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48";
const TIMEOUT = 22_000;

type Json = Record<string, unknown>;
type Receipt = { id: string; amount: bigint; timestamp: number | null };
type Stats = {
  received: bigint;
  balance: bigint;
  transactionCount: number;
  lastReceivedAt: string | null;
};
export type WalletStats = {
  ticker: CryptoTicker;
  received: string;
  balance: string;
  transactionCount: number;
  lastReceivedAt: string | null;
  checkedAt: string;
};

function record(value: unknown): Json {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid API object");
  }
  return value as Json;
}

function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error("Invalid API array");
  return value;
}

function str(value: unknown): string {
  if (typeof value !== "string" || !value) throw new Error("Invalid API string");
  return value;
}

function units(value: unknown): bigint {
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error("Invalid API integer");
    return BigInt(value);
  }
  if (typeof value !== "string" || !/^\d+$/.test(value)) throw new Error("Invalid API integer");
  return BigInt(value);
}

function timestamp(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || n > 8.64e12) throw new Error("Invalid timestamp");
  return n;
}

function normalize(address: string): string {
  return address.startsWith("0x") || /^bc1/i.test(address) ? address.toLowerCase() : address;
}

function sameAddress(a: unknown, b: string): boolean {
  return typeof a === "string" && normalize(a) === normalize(b);
}

export function excludedSender(sender: unknown, wallet: string, excluded: Set<string>): boolean {
  return typeof sender === "string" &&
    (sameAddress(sender, wallet) || excluded.has(normalize(sender)));
}

function excludedAddresses(): Set<string> {
  const list = (process.env.CRYPTO_EXCLUDED_SENDERS ?? "").split(",").map(a => a.trim()).filter(Boolean);
  return new Set(list.map(normalize));
}

function startDate(): number | null {
  const raw = process.env.CRYPTO_DONATIONS_SINCE?.trim();
  if (!raw) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new Error("Invalid start date");
  const time = Date.parse(raw + "T00:00:00Z");
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== raw) {
    throw new Error("Invalid start date");
  }
  return time / 1000;
}

export function decimal(value: bigint, decimals: number): string {
  const s = value.toString().padStart(decimals + 1, "0");
  if (decimals === 0) return s;
  const fraction = s.slice(-decimals).replace(/0+$/, "");
  return s.slice(0, -decimals) + (fraction ? "." + fraction : "");
}

export function aggregate(receipts: Receipt[], balance: bigint, since: number | null): Stats {
  let received = ZERO;
  let latest: number | null = null;
  const ids = new Set<string>();
  for (const receipt of receipts) {
    if (receipt.amount <= ZERO) continue;
    if (since !== null) {
      if (receipt.timestamp === null) throw new Error("Missing transfer date");
      if (receipt.timestamp < since) continue;
    }
    received += receipt.amount;
    ids.add(receipt.id);
    if (receipt.timestamp !== null) latest = Math.max(latest ?? 0, receipt.timestamp);
  }
  return { received, balance, transactionCount: ids.size, lastReceivedAt: latest === null ? null : new Date(latest * 1000).toISOString() };
}

async function json(url: string | URL, signal: AbortSignal, init: RequestInit = {}): Promise<unknown> {
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(8_000)]),
    headers: { Accept: "application/json", ...init.headers },
  });
  if (!response.ok) throw new Error("Upstream request failed");
  return response.json();
}

/** Count confirmed non-self Bitcoin outputs once; change from the same
 * address or a known excluded wallet is intentionally not counted. */
export function bitcoinReceipt(value: unknown, address: string, excluded: Set<string>): Receipt | null {
  const tx = record(value);
  if (record(tx.status).confirmed !== true) return null;
  if (array(tx.vin).some(input => {
    const prevout = record(input).prevout;
    return prevout && excludedSender(record(prevout).scriptpubkey_address, address, excluded);
  })) return null;
  let amount = ZERO;
  for (const output of array(tx.vout)) {
    const out = record(output);
    if (sameAddress(out.scriptpubkey_address, address)) amount += units(out.value);
  }
  return amount > ZERO ? { id: str(tx.txid), amount, timestamp: timestamp(record(tx.status).block_time) } : null;
}

async function bitcoin(wallet: CryptoWallet, signal: AbortSignal, excluded: Set<string>, since: number | null): Promise<Stats> {
  const base = "https://mempool.space/api/address/" + encodeURIComponent(wallet.address);
  const stats = record(record(await json(base, signal)).chain_stats);
  const funded = units(stats.funded_txo_sum);
  const spent = units(stats.spent_txo_sum);
  const count = units(stats.tx_count);
  if (funded < spent || count > BigInt(MAX_HISTORY)) throw new Error("Incomplete Bitcoin history");
  const receipts: Receipt[] = [];
  const seen = new Set<string>();
  let cursor = "";
  while (BigInt(seen.size) < count) {
    const rows = array(await json(base + "/txs/chain" + (cursor ? "/" + encodeURIComponent(cursor) : ""), signal));
    if (!rows.length) throw new Error("Incomplete Bitcoin history");
    for (const row of rows) {
      const id = str(record(row).txid);
      if (seen.has(id)) throw new Error("Repeated Bitcoin history");
      seen.add(id);
      const receipt = bitcoinReceipt(row, wallet.address, excluded);
      if (receipt) receipts.push(receipt);
    }
    if (seen.size > MAX_HISTORY) throw new Error("Bitcoin history limit");
    cursor = str(record(rows[rows.length - 1]).txid);
    if (rows.length < 25 && BigInt(seen.size) < count) throw new Error("Incomplete Bitcoin history");
  }
  return aggregate(receipts, funded - spent, since);
}

type EvmAction = "txlist" | "txlistinternal" | "tokentx" | "balance" | "tokenbalance";
type EvmProvider = { endpoint: string; params: Record<string, string> };
let nextEvmRequest = 0;

function evmProvider(): EvmProvider {
  const key = process.env.ETHERSCAN_API_KEY?.trim();
  return key
    ? { endpoint: "https://api.etherscan.io/v2/api", params: { chainid: "1", apikey: key } }
    : { endpoint: "https://eth.blockscout.com/api", params: {} };
}

async function evmRequest(provider: EvmProvider, action: EvmAction, wallet: CryptoWallet, signal: AbortSignal, extra: Record<string, string> = {}): Promise<Json> {
  // Avoid bursting beyond the standard API rate limit when ETH and USDC refresh together.
  const scheduled = Math.max(Date.now(), nextEvmRequest);
  nextEvmRequest = scheduled + 375;
  if (scheduled > Date.now()) {
    await new Promise<void>((resolve, reject) => {
      if (signal.aborted) { reject(new Error("Timed out")); return; }
      const abort = () => { clearTimeout(timer); reject(new Error("Timed out")); };
      const timer = setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, scheduled - Date.now());
      signal.addEventListener("abort", abort, { once: true });
    });
  }
  const url = new URL(provider.endpoint);
  url.search = new URLSearchParams({ ...provider.params, module: "account", action, address: wallet.address, ...extra }).toString();
  return record(await json(url, signal));
}

function evmRows(response: Json): unknown[] {
  if (String(response.status) === "1") return array(response.result);
  if (String(response.status) === "0" && /no (transactions?|records?) found/i.test(String(response.message)) && Array.isArray(response.result) && response.result.length === 0) return [];
  throw new Error("Ethereum explorer unavailable");
}

async function evmHistory(provider: EvmProvider, action: "txlist" | "txlistinternal" | "tokentx", wallet: CryptoWallet, signal: AbortSignal): Promise<Json[]> {
  const all: Json[] = [];
  const size = 100;
  const pages = new Set<string>();
  for (let page = 1; page <= MAX_HISTORY / size + 1; page++) {
    const rows = evmRows(await evmRequest(provider, action, wallet, signal, {
      startblock: "0", endblock: "99999999", page: String(page), offset: String(size), sort: "asc",
      ...(action === "tokentx" ? { contractaddress: USDC_CONTRACT } : {}),
    }));
    if (rows.length) {
      const fingerprint = JSON.stringify(rows);
      if (pages.has(fingerprint)) throw new Error("Repeated Ethereum history");
      pages.add(fingerprint);
    }
    all.push(...rows.map(record));
    if (all.length > MAX_HISTORY) throw new Error("Ethereum history limit");
    if (rows.length < size) return all;
  }
  throw new Error("Incomplete Ethereum history");
}

function successful(row: Json, internal: boolean): boolean {
  if (row.isError !== undefined && String(row.isError) !== "0" && row.isError !== false) return false;
  if (row.txreceipt_status !== undefined && String(row.txreceipt_status) !== "1" && row.txreceipt_status !== "") return false;
  // ERC-20 transfer events are emitted only by successful transactions.
  if (internal && row.isError === undefined && row.errCode) return false;
  return true;
}

export function evmReceipts(normal: Json[], internal: Json[], token: Json[], address: string, excluded: Set<string>, ticker: "ETH" | "USDC"): Receipt[] {
  const result: Receipt[] = [];
  const roots = new Set<string>();
  const rootKey = (row: Json) => [row.hash, String(row.from).toLowerCase(), String(row.to).toLowerCase(), units(row.value).toString()].join(":");
  function add(row: Json, isInternal: boolean, isToken: boolean) {
    if (!sameAddress(row.to, address) || excludedSender(row.from, address, excluded) || !successful(row, isInternal)) return;
    if (isToken && !sameAddress(row.contractAddress, USDC_CONTRACT)) return;
    if (typeof row.from !== "string") throw new Error("Missing sender");
    const amount = units(row.value);
    if (amount === ZERO) return;
    if (isInternal && roots.has(rootKey(row)) && ["", "0", "0_0"].includes(String(row.traceId ?? ""))) return;
    if (!isInternal && !isToken) roots.add(rootKey(row));
    result.push({ id: str(row.hash), amount, timestamp: timestamp(row.timeStamp) });
  }
  if (ticker === "USDC") token.forEach(row => add(row, false, true));
  else {
    normal.forEach(row => add(row, false, false));
    internal.forEach(row => add(row, true, false));
  }
  return result;
}

async function ethereum(wallet: CryptoWallet, signal: AbortSignal, excluded: Set<string>, since: number | null): Promise<Stats> {
  const provider = evmProvider();
  const isToken = wallet.ticker === "USDC";
  const first = await evmHistory(provider, isToken ? "tokentx" : "txlist", wallet, signal);
  const internal = isToken ? [] : await evmHistory(provider, "txlistinternal", wallet, signal);
  const body = await evmRequest(provider, isToken ? "tokenbalance" : "balance", wallet, signal, {
    tag: "latest",
    ...(isToken ? { contractaddress: USDC_CONTRACT } : {}),
  });
  if (String(body.status) !== "1") throw new Error("Ethereum balance unavailable");
  if (!first.length && !internal.length && units(body.result) > ZERO) throw new Error("Missing Ethereum history");
  const receipts = evmReceipts(isToken ? [] : first, internal, isToken ? first : [], wallet.address, excluded, isToken ? "USDC" : "ETH");
  return aggregate(receipts, units(body.result), since);
}

async function solRpc(method: string, params: unknown[], signal: AbortSignal): Promise<unknown> {
  const url = process.env.SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com";
  const data = record(await json(url, signal, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  }));
  if (data.error || !("result" in data)) throw new Error("Solana RPC unavailable");
  return data.result;
}

export function solanaReceipt(value: unknown, id: string, address: string, excluded: Set<string>): Receipt | null {
  const tx = record(value);
  const meta = record(tx.meta);
  if (meta.err !== null) return null;
  const message = record(record(tx.transaction).message);
  const instructions = [...array(message.instructions)];
  for (const group of array(meta.innerInstructions ?? [])) instructions.push(...array(record(group).instructions));
  let amount = ZERO;
  for (const instruction of instructions) {
    const i = record(instruction);
    if (i.program !== "system" || !i.parsed) continue;
    const parsed = record(i.parsed);
    if (parsed.type !== "transfer" && parsed.type !== "transferWithSeed") continue;
    const info = record(parsed.info);
    if (!sameAddress(info.destination, address)) continue;
    if (typeof info.source !== "string") throw new Error("Missing Solana sender");
    if (excludedSender(info.source, address, excluded)) continue;
    amount += units(info.lamports);
  }
  return amount > ZERO ? { id, amount, timestamp: timestamp(tx.blockTime) } : null;
}

async function solana(wallet: CryptoWallet, signal: AbortSignal, excluded: Set<string>, since: number | null): Promise<Stats> {
  const rows = array(await solRpc("getSignaturesForAddress", [wallet.address, { commitment: "finalized", limit: MAX_HISTORY }], signal)).map(record);
  // A full page may hide older history; don't silently report a partial total.
  if (rows.length >= MAX_HISTORY) throw new Error("Solana history limit");
  const seen = new Set<string>();
  const receipts: Receipt[] = [];
  const signatures = rows.filter(row => row.err === null).map(row => str(row.signature));
  for (let index = 0; index < signatures.length; index += 3) {
    const chunk = signatures.slice(index, index + 3);
    const results = await Promise.all(chunk.map(async id => {
      if (seen.has(id)) throw new Error("Repeated Solana history");
      seen.add(id);
      if (index >= 9) await new Promise(resolve => setTimeout(resolve, 350));
      const data = await solRpc("getTransaction", [id, { commitment: "finalized", encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }], signal);
      if (data === null) throw new Error("Missing Solana history; archival RPC required");
      return solanaReceipt(data, id, wallet.address, excluded);
    }));
    for (const receipt of results) if (receipt) receipts.push(receipt);
  }
  const balance = record(await solRpc("getBalance", [wallet.address, { commitment: "finalized" }], signal));
  if (!rows.length && units(balance.value) > ZERO) throw new Error("Missing Solana history; archival RPC required");
  return aggregate(receipts, units(balance.value), since);
}

export async function readWalletStats(wallet: CryptoWallet, decimals: number): Promise<WalletStats> {
  const signal = AbortSignal.timeout(TIMEOUT);
  const excluded = excludedAddresses();
  const since = startDate();
  const stats = wallet.ticker === "BTC" ? await bitcoin(wallet, signal, excluded, since)
    : wallet.ticker === "SOL" ? await solana(wallet, signal, excluded, since)
    : await ethereum(wallet, signal, excluded, since);
  return { ticker: wallet.ticker, received: decimal(stats.received, decimals), balance: decimal(stats.balance, decimals), transactionCount: stats.transactionCount, lastReceivedAt: stats.lastReceivedAt, checkedAt: new Date().toISOString() };
}

export type PriceQuote = { rate: number; checkedAt: string };
export async function readPrice(ticker: CryptoTicker): Promise<PriceQuote> {
  const pair = ticker === "BTC" ? "XBTEUR" : ticker + "EUR";
  const data = record(await json("https://api.kraken.com/0/public/Ticker?pair=" + pair, AbortSignal.timeout(8_000)));
  if (array(data.error).length) throw new Error("Market price unavailable");
  const values = Object.values(record(data.result));
  if (values.length !== 1) throw new Error("Unexpected market pair");
  const rate = Number(array(record(values[0]).c)[0]);
  if (!Number.isFinite(rate) || rate <= 0) throw new Error("Invalid market price");
  return { rate, checkedAt: new Date().toISOString() };
}
