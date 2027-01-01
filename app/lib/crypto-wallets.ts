export type CryptoTicker = "BTC" | "ETH" | "SOL" | "USDC";

export type CryptoWallet = {
  name: string;
  ticker: CryptoTicker;
  network: string;
  address: string;
  description: string;
};

/*
  ==========================================================
  HIER VOEG JE DE OFFICIËLE PUBLIC WALLETADRESSEN TOE
  ==========================================================

  Vul uitsluitend publieke ontvangstadressen in.
  NOOIT private keys, recovery phrases of seed phrases.

  Voorbeeld:

  {
    name: "Ethereum",
    ticker: "ETH",
    network: "Ethereum",
    address: "0x1234...",
    description: "ETH via het Ethereum netwerk.",
  }
*/

const ETHEREUM_DONATION_ADDRESS = "0x2554b4700a9a9a3abe545507926D877eDa8a1be0";

export const cryptoWallets: CryptoWallet[] = [
  {
    name: "Bitcoin",
    ticker: "BTC",
    network: "Bitcoin",
    address: "bc1qm7nvz6zaqrhmzudnkz5fd8r4qfp9x9yycv3nrx",
    description: "Verstuur uitsluitend BTC via het Bitcoin-mainnet.",
  },
  {
    name: "Ethereum",
    ticker: "ETH",
    network: "Ethereum",
    address: ETHEREUM_DONATION_ADDRESS,
    description: "Verstuur uitsluitend ETH via het Ethereum-mainnet.",
  },
  {
    name: "Solana",
    ticker: "SOL",
    network: "Solana",
    address: "64JghKcg3crqbBhmCirWbM2utRfFrDpLuhaU8BvbuFAs",
    description: "Verstuur uitsluitend SOL via het Solana-mainnet.",
  },
  {
    name: "USD Coin",
    ticker: "USDC",
    network: "Ethereum (ERC-20)",
    address: ETHEREUM_DONATION_ADDRESS,
    description: "Verstuur uitsluitend USDC (ERC-20) via het Ethereum-mainnet.",
  },
];

export const walletDecimals: Record<CryptoTicker, number> = {
  BTC: 8, ETH: 18, SOL: 9, USDC: 6,
};

export function walletExplorerUrl(wallet: CryptoWallet) {
  const address = encodeURIComponent(wallet.address);
  switch (wallet.ticker) {
    case "BTC": return `https://mempool.space/address/${address}`;
    case "SOL": return `https://explorer.solana.com/address/${address}`;
    default: return `https://etherscan.io/address/${address}`;
  }
}

export type CryptoWalletSnapshot = {
  ticker: CryptoTicker;
  stats: {
    received: string;
    balance: string;
    transactionCount: number;
    lastReceivedAt: string | null;
    checkedAt: string;
  } | null;
  price: { rate: number; checkedAt: string } | null;
};

export type CryptoDonationSnapshot = {
  wallets: CryptoWalletSnapshot[];
  since: string | null;
  generatedAt: string;
};
