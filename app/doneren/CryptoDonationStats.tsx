"use client";

import { useEffect, useState } from "react";
import { cryptoWallets, walletExplorerUrl, type CryptoDonationSnapshot, type CryptoWalletSnapshot } from "../lib/crypto-wallets";

const money = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat("nl-NL", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Amsterdam" });

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? dateTime.format(date) : "—";
}

// Retain exact on-chain decimals instead of round-tripping amounts through JS floats.
function amountLabel(value: string) {
  const [whole, fraction] = value.split(".");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (fraction ? "," + fraction : "");
}

function eurValue(wallet: CryptoWalletSnapshot | undefined): number | null {
  if (!wallet?.stats) return null;
  const amount = Number(wallet.stats.received);
  if (!Number.isFinite(amount) || amount < 0) return null;
  if (amount === 0) return 0;
  if (!wallet.price || !Number.isFinite(wallet.price.rate)) return null;
  const value = amount * wallet.price.rate;
  return Number.isFinite(value) ? value : null;
}

export default function CryptoDonationStats() {
  const [snapshot, setSnapshot] = useState<CryptoDonationSnapshot | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let controller: AbortController | undefined;
    async function refresh() {
      controller = new AbortController();
      try {
        const response = await fetch("/api/donations/crypto", { signal: controller.signal, cache: "no-cache" });
        if (!response.ok) throw new Error("Tracker unavailable");
        const data = await response.json() as CryptoDonationSnapshot;
        if (!Array.isArray(data.wallets) || typeof data.generatedAt !== "string") throw new Error("Invalid tracker data");
        if (active) {
          setSnapshot(data);
          setFailed(false);
        }
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) timer = setTimeout(refresh, 60_000);
      }
    }
    void refresh();
    return () => { active = false; clearTimeout(timer); controller?.abort(); };
  }, []);

  const available = cryptoWallets.map(wallet => snapshot?.wallets.find(row => row.ticker === wallet.ticker));
  const values = available.map(eurValue);
  const complete = values.every(value => value !== null);
  const total = complete ? values.reduce<number>((sum, value) => sum + (value ?? 0), 0) : null;
  const isLoading = snapshot === null && !failed;
  const lastChecked = available.filter(row => row?.stats).map(row => row!.stats!.checkedAt).sort()[0];

  return (
    <section className="cryptoTracker" aria-labelledby="crypto-tracker-heading">
      <div className="cryptoTrackerHead">
        <div>
          <span className="sectionKicker">Openbare blockchaingegevens</span>
          <h3 id="crypto-tracker-heading">Crypto-ontvangsten</h3>
          <p>Volg de ontvangen bedragen op de openbare donatieadressen van de stichting.</p>
        </div>
        <div className="cryptoTrackerLive" role="status">
          <span className={complete && !failed ? "cryptoTrackerDot cryptoTrackerDotReady" : "cryptoTrackerDot"} />
          {failed ? "Bijwerken mislukt" : isLoading ? "Gegevens ophalen…" : complete ? "Automatische updates" : "Deels of niet beschikbaar"}
        </div>
      </div>
      <div className="cryptoTrackerSummary">
        <div>
          <span>Totale ontvangen crypto · actuele eurowaarde</span>
          <strong>{total === null ? "—" : money.format(total)}</strong>
          <small>{isLoading ? "Even geduld…" : total === null ? "Totaal pas zichtbaar als alle gegevens beschikbaar zijn." : "Indicatief tegen de huidige marktkoersen, niet de waarde op donatiedatum."}</small>
        </div>
        {lastChecked && <div className="cryptoTrackerChecked"><span>Oudste beschikbare gegevens</span><strong>{dateLabel(lastChecked)}</strong></div>}
      </div>
      <div className="cryptoTrackerRows">
        {cryptoWallets.map((wallet, index) => {
          const row = available[index];
          const value = values[index];
          const stats = row?.stats;
          return (
            <article key={wallet.ticker} className="cryptoTrackerRow">
              <div className="cryptoTrackerAsset">
                <div className="walletSymbol" aria-hidden="true">{wallet.ticker === "BTC" ? "₿" : wallet.ticker === "ETH" ? "Ξ" : wallet.ticker === "SOL" ? "◎" : "$"}</div>
                <div>
                  <strong>{wallet.name}</strong>
                  <span>{wallet.network}</span>
                </div>
              </div>
              <dl className="cryptoTrackerNumbers">
                <div><dt>Ontvangen</dt><dd>{stats ? amountLabel(stats.received) + " " + wallet.ticker : "—"}</dd></div>
                <div><dt>Actuele waarde</dt><dd>{value !== null ? money.format(value) : "—"}</dd></div>
                <div><dt>Huidig saldo</dt><dd>{stats ? amountLabel(stats.balance) + " " + wallet.ticker : "—"}</dd></div>
                <div><dt>Ontvangen transacties</dt><dd>{stats ? stats.transactionCount.toLocaleString("nl-NL") : "—"}</dd></div>
              </dl>
              <div className="cryptoTrackerRowFoot">
                <small>{stats ? stats.lastReceivedAt ? "Laatste ontvangst: " + dateLabel(stats.lastReceivedAt) : "Geen gedateerde ontvangsten" : isLoading ? "Ophalen…" : "Gegevens niet beschikbaar"}</small>
                <a href={walletExplorerUrl(wallet)} target="_blank" rel="noopener noreferrer">Bekijk blockchain ↗</a>
              </div>
            </article>
          );
        })}
      </div>
      <p className="cryptoTrackerNote">
        {snapshot?.since ? "Ontvangsten sinds " + snapshot.since + " (UTC). " : "Ontvangsten over de door de databron beschikbare historie. "}
        Alleen bevestigde BTC-transacties, ETH-ontvangsten, officiële USDC-transfers op Ethereum en gefinaliseerde SOL-systeemtransfers worden meegenomen. Herkenbare eigen transfers worden uitgesloten.
        Dit overzicht toont on-chain ontvangsten, niet afzonderlijk geverifieerde giften. Bedragen die later worden uitgegeven, blijven opgenomen in het ontvangen totaal. Actualisatie wordt iedere minuut geprobeerd.
      </p>
    </section>
  );
}
