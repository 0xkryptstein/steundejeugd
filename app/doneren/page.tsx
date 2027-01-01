import type { Metadata } from "next";
import { createPageMetadata } from "../siteMetadata";
import Image from "next/image";
import FooterBankDetails from "../FooterBankDetails";
import Link from "next/link";
import DonationWallets from "./DonationWallets";
import StripeDonationForm from "./StripeDonationForm";
import { isStripeTestEnvironment, isStripeTestKey } from "../lib/stripe-donation";
import CryptoDonationStats from "./CryptoDonationStats";
import CopyIbanButton from "./CopyIbanButton";
import {
  DONATION_BANK_NAME,
  DONATION_IBAN,
  GOFUNDME_URL,
} from "../donationConfig";

export const metadata: Metadata = createPageMetadata(
  "/doneren",
  "Doneer | Stichting Steun de Jeugd",
  "Geef jongeren een eerlijke kans. Steun Stichting Steun de Jeugd via GoFundMe, bankoverschrijving of cryptocurrency en draag bij aan een betere toekomst.",
);

const ArrowIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M5 12h14M13 6l6 6-6 6"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const HeartIcon = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <path
      d="M24 41S6 30.2 6 17.2C6 10.9 10.3 7 15.5 7c3.7 0 6.8 2.1 8.5 5.1C25.7 9.1 28.8 7 32.5 7 37.7 7 42 10.9 42 17.2 42 30.2 24 41 24 41Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinejoin="round"
    />
  </svg>
);

export default function DonatePage() {
  return (
    <main>
      <header className="siteHeader">
        <Link className="brand" href="/" aria-label="Steun de Jeugd home">
          <Image
            src="/images/logo.png"
            alt="Steun de Jeugd"
            width={521}
            height={104}
            className="brandLogo"
            priority
          />
        </Link>

        <nav className="nav" aria-label="Hoofdnavigatie">
          <a href="/over-ons">Over ons</a>
          <a href="/#missie-visie">Missie &amp; visie</a>
          <a href="/#doelstelling">Doelstelling</a>
          <a href="/#focus">Waar we helpen</a>
          <a href="/#fonds">Steun het fonds</a>
          <a href="#contact">Contact</a>
        </nav>

        <Link className="headerCta donateHeaderActive" href="/doneren">
          Doneren
        </Link>
      </header>

      <section className="donateHero">
        <div className="donateHeroCopy">
          <span className="eyebrow">Samen maken we verschil</span>

          <h1>
            Geef een jongere
            <br />
            een volgende kans.
          </h1>

          <p>
            Met jouw bijdrage help je Stichting Steun de Jeugd om projecten,
            activiteiten en ondersteuning voor jongeren mogelijk te maken.
            Iedere bijdrage, groot of klein, helpt ons verder.
          </p>

          <a className="primaryButton" href="#donatiemogelijkheden">
            Bekijk donatiemogelijkheden
            <ArrowIcon />
          </a>
        </div>

        <div className="donateHeroVisual">
          <Image
            src="/images/headerImage.png"
            alt="Kind verkleed als superheld"
            width={2048}
            height={1365}
            className="donateHeroImage"
            priority
          />

          {/* <div className="donateImpactCard">
            <span className="donateImpactIcon">
              <HeartIcon />
            </span>

            <div>
              <strong>Iedere bijdrage telt</strong>
              <small>Samen investeren we in de toekomst.</small>
            </div>
          </div> */}
        </div>
      </section>

      <section className="donationMethods" id="donatiemogelijkheden">
        <div className="donationSectionHeader">
          <span className="sectionKicker">Donatiemogelijkheden</span>

          <h2>Kies hoe je wilt bijdragen.</h2>

          <p>
            Je kunt Stichting Steun de Jeugd ondersteunen via GoFundMe,
            rechtstreeks via een bankoverschrijving of met cryptocurrency.
          </p>
        </div>

        {isStripeTestEnvironment() && (
          <StripeDonationForm configured={isStripeTestKey(process.env.STRIPE_TEST_SECRET_KEY)} />
        )}

        <div className="donationMethodGrid">
          <article className="gofundmeDonationCard">
            <span className="donationMethodNumber">01</span>
            <span className="donationMethodType">GoFundMe</span>

            <h3>Geef de jeugd een kans.</h3>

            <p>
              Steun onze officiële inzamelingsactie voor educatie, cultuur,
              sport, talentontwikkeling en een betere toekomst voor jongeren.
            </p>

            <div className="gofundmeDonationGoal">
              <span>Doelbedrag</span>
              <strong>€100.000</strong>
            </div>

            <a
              className="primaryButton donationCampaignButton"
              href={GOFUNDME_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Doneer via GoFundMe
              <ArrowIcon />
            </a>
          </article>

          <article className="bankDonationCard">
            <span className="donationMethodNumber">02</span>
            <span className="donationMethodType">Bankoverschrijving</span>

            <h3>Doneer rechtstreeks aan de stichting.</h3>

            <p>
              Maak zelf een bijdrage over via je eigen bank met onderstaande
              rekeninggegevens.
            </p>

            <div className="bankDetails">
              <div className="bankDetailRow">
                <span>Rekeninghouder</span>
                <strong>{DONATION_BANK_NAME}</strong>
              </div>

              <div className="bankDetailRow">
                <span>IBAN</span>
                <strong className="donationIban">{DONATION_IBAN}</strong>
              </div>
            </div>

            <CopyIbanButton />
          </article>

          <article className="cryptoDonationIntro">
            <span className="donationMethodNumber">03</span>
            <span className="donationMethodType">Crypto</span>

            <h3>Doneer met cryptocurrency.</h3>

            <p>
              Doneer rechtstreeks met Bitcoin (BTC), Ethereum (ETH), Solana
              (SOL) of USD Coin (USDC) via de ontvangstadressen van de stichting.
            </p>

            <div className="cryptoIntroNotice">
              <strong>Let op</strong>
              <p>
                Verstuur uitsluitend de aangegeven cryptocurrency via het
                aangegeven netwerk. Cryptotransacties zijn in principe
                onomkeerbaar.
              </p>
            </div>

            <a className="cryptoDonationLink" href="#crypto-wallets">
              Bekijk de wallets
              <ArrowIcon />
            </a>
          </article>
        </div>
      </section>

      <section className="cryptoSection" id="crypto-wallets">
        <div className="cryptoSectionHeader">
          <div>
            <span className="sectionKicker">Crypto wallets</span>

            <h2>Onze donatiewallets.</h2>
          </div>

          <p>
            Kopieer het ontvangstadres van de cryptocurrency waarmee je
            wilt doneren. Controleer altijd zowel het adres als het aangegeven
            netwerk voordat je een transactie verstuurt. Gebruik voor USDC
            uitsluitend het Ethereum-netwerk (ERC-20).
          </p>
        </div>

        <DonationWallets />
        <CryptoDonationStats />
      </section>

      <section className="donationTransparency">
        <div className="donationTransparencyLabel">Transparantie</div>

        <div className="donationTransparencyContent">
          <h2>Jouw bijdrage moet terechtkomen waar die nodig is.</h2>

          <p>
            We willen duidelijk communiceren over de projecten en activiteiten
            waarvoor bijdragen worden ingezet. Naarmate de website verder wordt
            uitgebreid, publiceren we hier meer informatie over projecten,
            bestedingen en resultaten.
          </p>
        </div>
      </section>

      <section className="donationContact">
        <div>
          <span className="sectionKicker light">Vragen over doneren?</span>

          <h2>Neem gerust contact met ons op.</h2>

          <p>
            Heb je een vraag over een donatie, bankoverschrijving,
            cryptotransactie of ontvangstbevestiging? Neem dan contact op met
            Stichting Steun de Jeugd.
          </p>
        </div>

        <a className="lightButton" href="mailto:info@steundejeugd.nl">
          Neem contact op
          <ArrowIcon />
        </a>
      </section>

      <footer className="footer" id="contact">
        <div className="footerBrand">
          <Link
            className="footerBrandLink"
            href="/"
            aria-label="Steun de Jeugd home"
          >
            <Image
              src="/images/logo.png"
              alt="Steun de Jeugd"
              width={521}
              height={104}
              className="footerLogo"
            />
          </Link>

          <p>Geef vuur aan de toekomst, steun de jeugd.</p>

          <FooterBankDetails />
        </div>

        <div className="footerColumn">
          <strong>Navigatie</strong>

          <a href="/over-ons">Over ons</a>
          {/* <a href="#over-ons">Over ons</a> */}
          <a href="/#missie-visie">Missie &amp; visie</a>
          <a href="/#doelstelling">Doelstelling</a>
          <a href="/#focus">Waar we helpen</a>
          <a href="/#fonds">Steun het fonds</a>
        </div>

        <div className="footerColumn">
          <strong>Community</strong>

          <a href="#">X (Twitter)</a>
          <a href="#">Instagram</a>
          <a href="#">Facebook</a>
          <a href="#">TikTok</a>
          <a href="#">Snapchat</a>
          <a href="#">LinkedIn</a>
        </div>

        <div className="footerColumn">
          <strong>Contact</strong>

          <a href="mailto:info@steundejeugd.nl">info@steundejeugd.nl</a>
          <span>Schaikstraat 42</span>
          <span>1107TB Amsterdam</span>
          <span>Nederland</span>
        </div>

        <div className="footerBottom">
          <span>© 2027 Stichting Steun de Jeugd</span>

          {/* <span>Stichting Steun de Jeugd</span> */}
        </div>
      </footer>
    </main>
  );
}

