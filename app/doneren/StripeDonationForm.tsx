"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { DONATION_AMOUNTS, formatDonation, parseDonationAmount, type DonationFrequency } from "../lib/stripe-donation";

const messages: Record<string, string> = {
  cancelled: "Je bent teruggekeerd uit de testbetaling. Er is geen nieuwe testdonatie bevestigd.",
  invalid: "Kies een geldig bedrag tussen € 1 en € 10.000 en probeer het opnieuw.",
  unavailable: "Stripe Checkout is tijdelijk niet beschikbaar. Probeer het later opnieuw.",
  rate_limit: "Je hebt te veel pogingen gedaan. Wacht een minuut voordat je opnieuw probeert.",
};

export default function StripeDonationForm({ configured }: { configured: boolean }) {
  const [frequency, setFrequency] = useState<DonationFrequency>("monthly");
  const [selected, setSelected] = useState<number | "custom">(25);
  const [custom, setCustom] = useState("");
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const idRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const readNotice = () => {
      const status = new URLSearchParams(window.location.search).get("stripe") ?? "";
      setNotice(messages[status] ?? "");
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

  function submit(event: FormEvent<HTMLFormElement>) {
    if (!configured || cents === null || submitting || !idRef.current) {
      event.preventDefault();
      return;
    }
    if (!window.crypto?.randomUUID) {
      event.preventDefault();
      setNotice("Open deze testomgeving via een beveiligde verbinding (HTTPS).");
      return;
    }
    idRef.current.value = window.crypto.randomUUID();
    setSubmitting(true);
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
      <form className="stripeDonationForm" action="/api/stripe/checkout" method="post" onSubmit={submit}>
        <input type="hidden" name="frequency" value={frequency} />
        <input type="hidden" name="amount" value={amount} />
        <input type="hidden" name="submission_id" ref={idRef} defaultValue="" />
        <fieldset className="stripeDonationFieldset">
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
        <fieldset className="stripeDonationFieldset">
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
        <button className="primaryButton stripeDonationButton" type="submit" disabled={!configured || cents === null || submitting}>
          {submitting ? "Stripe Checkout openen…" : "Verder naar testdonatie"} <span aria-hidden="true">→</span>
        </button>
        <p className="stripeDonationHint">{frequency === "monthly" ? "Dit simuleert een doorlopende maandelijkse bijdrage. " : "Dit simuleert één betaling. "}Gebruik uitsluitend Stripe-testgegevens. Er wordt geen werkelijk bedrag afgeschreven.</p>
      </form>
    </section>
  );
}
