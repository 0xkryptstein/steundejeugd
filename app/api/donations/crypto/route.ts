import { unstable_cache } from "next/cache";
import { NextResponse } from "next/server";
import { cryptoWallets, walletDecimals, type CryptoDonationSnapshot } from "../../../lib/crypto-wallets";
import { readPrice, readWalletStats } from "../../../lib/crypto-tracker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const getWallets = cryptoWallets.map(wallet => ({
  ticker: wallet.ticker,
  getStats: unstable_cache(
    () => readWalletStats(wallet, walletDecimals[wallet.ticker]),
    ["crypto-receipts-v1", wallet.ticker, wallet.address, process.env.CRYPTO_DONATIONS_SINCE ?? "", process.env.CRYPTO_EXCLUDED_SENDERS ?? "", process.env.ETHERSCAN_API_KEY ? "etherscan" : "blockscout"],
    { revalidate: 60 },
  ),
  getPrice: unstable_cache(
    () => readPrice(wallet.ticker),
    ["crypto-eur-price-v1", wallet.ticker],
    { revalidate: 300 },
  ),
}));

async function safe<T>(work: () => Promise<T>): Promise<T | null> {
  try {
    return await work();
  } catch {
    // Don't log provider URLs, keys, or upstream payloads.
    return null;
  }
}

export async function GET() {
  const wallets = await Promise.all(getWallets.map(async ({ ticker, getStats, getPrice }) => {
    const [stats, price] = await Promise.all([safe(getStats), safe(getPrice)]);
    return { ticker, stats, price };
  }));
  const snapshot: CryptoDonationSnapshot = {
    wallets,
    since: process.env.CRYPTO_DONATIONS_SINCE?.trim() || null,
    generatedAt: new Date().toISOString(),
  };
  return NextResponse.json(snapshot, {
    headers: {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
    },
  });
}
