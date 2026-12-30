"use client";

import { useState } from "react";

type CryptoWallet = {
  name: string;
  ticker: string;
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

const cryptoWallets: CryptoWallet[] = [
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

export default function DonationWallets() {
  const [copiedWallet, setCopiedWallet] = useState<string | null>(null);

  const copyAddress = async (ticker: string, address: string) => {
    if (!address) {
      return;
    }

    try {
      await navigator.clipboard.writeText(address);

      setCopiedWallet(ticker);

      window.setTimeout(() => {
        setCopiedWallet(null);
      }, 2000);
    } catch {
      setCopiedWallet(null);
    }
  };

  return (
    <div className="cryptoWalletGrid">
      {cryptoWallets.map((wallet) => {
        const available = wallet.address.trim().length > 0;

        return (
          <article
            className={`cryptoWalletCard ${
              !available ? "cryptoWalletUnavailable" : ""
            }`}
            key={`${wallet.ticker}-${wallet.network}`}
          >
            <div className="walletTop">
              <div className="walletSymbol">
                {wallet.ticker.substring(0, 1)}
              </div>

              <div className="walletIdentity">
                <strong>{wallet.name}</strong>
                <span>{wallet.ticker}</span>
              </div>
            </div>

            <div className="walletNetwork">
              <span>Netwerk</span>

              <strong>{wallet.network}</strong>
            </div>

            <p className="walletDescription">{wallet.description}</p>

            {available ? (
              <>
                <div className="walletAddressBlock">
                  <span>Walletadres</span>

                  <code>{wallet.address}</code>
                </div>

                <button
                  type="button"
                  className="copyWalletButton"
                  onClick={() => copyAddress(wallet.ticker, wallet.address)}
                >
                  {copiedWallet === wallet.ticker
                    ? "Adres gekopieerd"
                    : "Kopieer adres"}
                </button>
              </>
            ) : (
              <div className="walletNotAvailable">
                <span>Walletadres</span>

                <strong>Wordt binnenkort toegevoegd</strong>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
