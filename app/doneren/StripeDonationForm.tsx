"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { DONATION_AMOUNTS, buildCheckoutBody, formatDonation, isTrustedStripeCheckoutUrl, parseDonationAmount, type DonationFrequency } from "../lib/stripe-donation";

const messages: Record<string, string> = {
  cancelled: "Je bent teruggekeerd uit de testbetaling. Er is geen nieuwe testdonatie bevestigd.",
  invalid: "Het vorige verzoek kon niet worden verwerkt. Probeer het opnieuw.",
  invalid_amount: "Kies een geldig bedrag tussen € 1 en € 10.000 en probeer het opnieuw.",
  invalid_frequency: "Kies eenmalig of maandelijks en probeer het opnieuw.",
  invalid_session: "Het verzoeknummer is ongeldig. Probeer het opnieuw.",
  invalid_request: "Het formulier kon niet worden verwerkt. Probeer het opnieuw.",
  invalid_origin: "Open deze donatiepagina rechtstreeks in de testomgeving en probeer opnieuw.",
  network: "De verbinding is onderbroken. Probeer het opnieuw.",
  unavailable: "Stripe Checkout is tijdelijk niet beschikbaar. Probeer het later opnieuw.",
  rate_limit: "Je hebt te veel pogingen gedaan. Wacht een minuut voordat je opnieuw probeert.",
};

export default function StripeDonationForm({ configured }: { configured: boolean }) {
  const [frequency, setFrequency] = useState<DonationFrequency>("monthly");
  const [selected, setSelected] = useState<number | "custom">(25);
  const [custom, setCustom] = useState("");
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [ready, setReady] = useState(false);
  const inFlight = useRef(false);
  const attempt = useRef<{ selection: string; id: string } | null>(null);

  useEffect(() => {
    const readNotice = () => {
      const status = new URLSearchParams(window.location.search).get("stripe") ?? "";
      setNotice(Object.prototype.hasOwnProperty.call(messages, status) ? messages[status] : "");
      setReady(true);
      inFlight.current = false;
      attempt.current = null;
      setSubmitting(false);
    };
    readNotice();
    window.addEventListener("pageshow", readNotice);
    return () => window.removeEventListener("pageshow", readNotice);
  }, []);

  const amount = selected === "custom" ? custom : String(selected);
  const cents = parseDonationAmount(amount);

  function chooseCustom() {
    setSelected("custom");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || !configured || cents === null || inFlight.current) return;
    if (!window.crypto?.randomUUID) {
      setNotice("Open deze testomgeving via een beveiligde verbinding (HTTPS).");
      return;
    }
    const selection = `${frequency}:${cents}`;
    if (attempt.current?.selection !== selection) {
      attempt.current = { selection, id: window.crypto.randomUUID() };
    }
    // Preserve this exact snapshot even when React rerenders the form.
    const body = buildCheckoutBody((cents / 100).toFixed(2), frequency, attempt.current.id);
    inFlight.current = true;
    setSubmitting(true);
    setNotice("");
    let navigating = false;
    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { Accept: "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
        body,
      });
      const result = await response.json();
      if (response.ok && result.mode === "test" && isTrustedStripeCheckoutUrl(result.checkoutUrl)) {
        window.location.assign(result.checkoutUrl);
        navigating = true;
        return;
      }
      const code = typeof result.error === "string" ? result.error : "unavailable";
      setNotice(Object.prototype.hasOwnProperty.call(messages, code) ? messages[code] : messages.unavailable);
      // A definitive validation error needs a fresh submission ID.
      if (response.status === 400) attempt.current = null;
    } catch {
      setNotice(messages.network);
    } finally {
      if (!navigating) {
        inFlight.current = false;
        setSubmitting(false);
      }
    }
  }

  return (
    <section className="stripeDonationPanel" id="stripe-donations" aria-labelledby="stripe-donation-title">
      <div className="stripeDonationIntro">
        <span className="stripeTestBadge">Testomgeving · Geen echte afschrijving</span>
        <span className="sectionKicker">Rechtstreeks bijdragen</span>
        <h3 id="stripe-donation-title">Een kleine bijdrage.<br />Een groot verschil.</h3>
        <p>Geef eenmalig of ondersteun Stichting Steun de Jeugd iedere maand. Kies zelf welk bedrag bij je past.</p>
        <p className="stripeDonationSafe">Veilig betalen via Stripe. Je betaalgegevens worden door Stripe verwerkt, niet door onze website.</p>
      </div>
      <form className="stripeDonationForm" action="/api/stripe/checkout" method="post" onSubmit={submit} aria-busy={submitting}>
        <noscript><p className="stripeDonationNotice">Schakel JavaScript in om de testdonatie te starten.</p></noscript>
        <fieldset className="stripeDonationFieldset" disabled={submitting}>
          <legend>Hoe vaak wil je bijdragen?</legend>
          <div className="stripeFrequency">
            <label>
              <input type="radio" name="frequency-choice" checked={frequency === "once"} onChange={() => setFrequency("once")} />
              <span>Eenmalig</span>
            </label>
            <label>
              <input type="radio" name="frequency-choice" checked={frequency === "monthly"} onChange={() => setFrequency("monthly")} />
              <span>Maandelijks</span>
            </label>
          </div>
        </fieldset>
        <fieldset className="stripeDonationFieldset" disabled={submitting}>
          <legend>Kies een bedrag</legend>
          <div className="stripeAmountGrid">
            {DONATION_AMOUNTS.map(value => (
              <label key={value}>
                <input type="radio" name="amount-choice" checked={selected === value} onChange={() => setSelected(value)} />
                <span>€ {value}</span>
              </label>
            ))}
          </div>
          <label className="stripeCustomLabel" htmlFor="stripe-other-amount">Of vul zelf een bedrag in</label>
          <div className={"stripeCustomInput" + (selected === "custom" ? " stripeCustomInputActive" : "")}>
            <span aria-hidden="true">€</span>
            <input id="stripe-other-amount" type="text" inputMode="decimal" autoComplete="off" maxLength={12}
              placeholder="Ander bedrag" value={custom} aria-describedby="stripe-custom-hint"
              aria-invalid={selected === "custom" && custom !== "" && cents === null}
              onFocus={chooseCustom} onChange={event => { setCustom(event.target.value); setSelected("custom"); }} />
          </div>
          <small id="stripe-custom-hint">Minimaal € 1, maximaal € 10.000.</small>
        </fieldset>
        <div className="stripeDonationSummary" aria-live="polite">
          <span>{frequency === "monthly" ? "Jouw maandelijkse bijdrage" : "Jouw eenmalige bijdrage"}</span>
          <strong>{cents === null ? "—" : formatDonation(cents)}{frequency === "monthly" && cents !== null ? " / maand" : ""}</strong>
        </div>
        {notice && <p className="stripeDonationNotice" role="status">{notice}</p>}
        {!configured && <p className="stripeDonationNotice" role="status">Stripe is nog niet ingesteld voor deze testomgeving.</p>}
        <button className="primaryButton stripeDonationButton" type="submit" disabled={!ready || !configured || cents === null || submitting}>
          {submitting ? "Stripe Checkout openen…" : "Verder naar testdonatie"} <span aria-hidden="true">→</span>
        </button>
        <p className="stripeDonationHint">{frequency === "monthly" ? "Dit simuleert een doorlopende maandelijkse bijdrage. " : "Dit simuleert één betaling. "}Gebruik uitsluitend Stripe-testgegevens. Er wordt geen werkelijk bedrag afgeschreven.</p>
      </form>
    </section>
  );
}
