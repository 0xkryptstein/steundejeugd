import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDonation, isStripeTestEnvironment, isTestSessionId } from "../../lib/stripe-donation";
import { getStripeTestClient, isDonationTestSession } from "../../lib/stripe-test-server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Testdonatie | Stichting Steun de Jeugd",
  robots: { index: false, follow: false },
};

type Confirmation = {
  state: "paid" | "pending" | "unknown";
  amount?: number;
  monthly?: boolean;
};

async function readConfirmation(id: unknown): Promise<Confirmation> {
  if (!isTestSessionId(id)) return { state: "unknown" };
  try {
    const session = await getStripeTestClient().checkout.sessions.retrieve(id);
    if (!isDonationTestSession(session) || session.status !== "complete" || typeof session.amount_total !== "number") return { state: "unknown" };
    return {
      state: session.payment_status === "paid" ? "paid" : "pending",
      amount: session.amount_total,
      monthly: session.mode === "subscription",
    };
  } catch {
    return { state: "unknown" };
  }
}

export default async function DonationThanks({ searchParams }: { searchParams: Promise<{ session_id?: string | string[] }> }) {
  if (!isStripeTestEnvironment()) notFound();
  const params = await searchParams;
  const confirmation = await readConfirmation(params.session_id);
  return (
    <main className="stripeThanksPage">
      <Link href="/" aria-label="Steun de Jeugd home">
        <Image src="/images/logo.png" height={104} width={521} className="stripeThanksLogo" alt="Steun de Jeugd" />
      </Link>
      <div className="stripeThanksCard">
        <span className="stripeTestBadge">Stripe testomgeving</span>
        <h1>{confirmation.state === "paid" ? "Bedankt voor je testdonatie!" : confirmation.state === "pending" ? "Je testbetaling wordt verwerkt." : "We kunnen je testbetaling nog niet bevestigen."}</h1>
        {confirmation.amount !== undefined && <div className="stripeThanksAmount">{formatDonation(confirmation.amount)}{confirmation.monthly ? " / maand" : ""}</div>}
        <p>{confirmation.state === "paid" ? "Stripe heeft de testbetaling bevestigd. " : confirmation.state === "pending" ? "Stripe heeft de checkout verwerkt, maar de betaling is nog niet bevestigd. " : "Ga terug naar de donatiepagina of controleer de status in Stripe. " }{ "Er is geen echt geld afgeschreven." }</p>
        <Link className="primaryButton" href="/doneren#stripe-donations">Terug naar doneren <span aria-hidden="true">→</span></Link>
      </div>
    </main>
  );
}
