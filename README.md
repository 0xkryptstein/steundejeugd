# Steun de Jeugd — Next.js

Een schone Next.js 15 App Router setup voor de nieuwe Steun de Jeugd homepage.

## Starten

```bash
pnpm install
pnpm dev
```

Open daarna `http://localhost:3000`.

## Productiecheck

```bash
pnpm build
pnpm start
```

## Belangrijk

- Next.js is vastgezet op `15.5.24`.
- pnpm is vastgezet op `9.15.9` om verschillen tussen lokaal en Vercel te beperken.
- Er zijn geen externe fonts, image hosts of UI libraries nodig.
- Vervang de tijdelijke social links en het contactadres wanneer de definitieve gegevens bekend zijn.


## Crypto Donation Tracker

De openbare ontvangstadressen staan centraal in `app/lib/crypto-wallets.ts`; de
donatiepagina en server gebruiken dezelfde adressen. De tracker leest alleen
blockchain- en openbare marktgegevens. Geen walletverbinding, private keys of
seed phrases nodig.

Optionele server-side omgevingsvariabelen (lokaal in `.env.local` of in de hostingomgeving):

- `ETHERSCAN_API_KEY`: aanbevolen voor betrouwbare ETH- en USDC-historie via
  Etherscan V2, Ethereum chain ID 1. Zonder sleutel gebruikt de tracker de
  publieke, Etherscan-compatibele Ethereum Blockscout-API; deze kan geautomatiseerde
  verzoeken beperken. Een fout wordt nooit als een bedrag van nul getoond.
- `SOLANA_RPC_URL`: optionele eigen Solana-mainnet-RPC met historische
  transactieondersteuning. Standaard wordt de openbare mainnet-RPC gebruikt.
- `CRYPTO_EXCLUDED_SENDERS`: optionele komma-gescheiden openbare adressen van
  eigen wallets, om herkenbare interne overboekingen niet mee te tellen.
- `CRYPTO_DONATIONS_SINCE`: optionele startdatum (`YYYY-MM-DD`, UTC). Zonder
  startdatum worden alle door de databron beschikbare ontvangsten meegenomen.

BTC gebruikt Mempool.space, ETH/USDC Etherscan of Blockscout, SOL de Solana RPC
en de actuele EUR-marktprijzen komen van Kraken. De tracker vernieuwt
blockchainresultaten op een interval van 60 seconden en marktprijzen om de
5 minuten, met server-side caching. Bij ontbrekende data is het totaal
onbeschikbaar en blijven afzonderlijke succesvolle resultaten zichtbaar.

De teller is geen boekhouding: alleen herkenbare bevestigde ontvangsten worden
geteld (BTC zonder herkenbaar wisselgeld, ETH reguliere/interne transfers,
officiële USDC ERC-20 transfers en gefinaliseerde SOL systeemtransfers).
Andere ontvangsten, onbekende eigen wallets en niet-geïndexeerde transacties
vereisen aparte controle. Het totale ontvangen bedrag is niet hetzelfde als het
huidige saldo; de eurowaarde is indicatief tegen actuele marktkoersen.
De scan heeft een limiet van 1.000 transacties per bron en een time-out;
bij grotere volumes is een persistente, incrementele indexer nodig. Gebruik
voor Solana zo nodig een archief-RPC, omdat publieke nodes oudere historie
kunnen missen.

Test de berekeningen met Node.js 22.18+ en `node --test tests/crypto-tracker.test.mjs`.

## Stripe-donaties — alleen testomgeving

De donatiepagina biedt in Vercel Preview/Development een eenmalige of maandelijkse
Stripe Checkout-testdonatie in EUR (5, 10, 25, 50, 100, 250 euro of een eigen bedrag).
De huidige testlimieten zijn € 1 – € 10.000. Maandelijks is de standaardkeuze.
De productiepagina en API accepteren geen Stripe-testdonaties; live sleutels zijn
eveneens geblokkeerd. De bestaande bank-, crypto- en GoFundMe-opties blijven staan.

Server-side variabelen, uitsluitend voor Preview/Development:

- `STRIPE_TEST_SECRET_KEY`: verplicht, een Stripe-sandboxesleutel met prefix
  `sk_test_` (of een geschikte restricted key met `rk_test_`).
- `STRIPE_TEST_WEBHOOK_SECRET`: optioneel tijdens het testen, vereist voor
  ondertekende webhookverzoeken (prefix `whsec_`).
- `STRIPE_TEST_DONATION_PRODUCT_ID`: optioneel, één Stripe-sandboxproduct
  (`prod_...`) voor alle bedragen. Aanbevolen om losse testproducten te voorkomen.
- `STRIPE_TEST_BASE_URL`: optioneel, een exact toegestane extra HTTPS-previeworigin.
  De standaard Vercel-deployment- en branch-URL's zijn al toegestaan.
- `STRIPE_ALLOW_LOCAL_TEST=true`: lokaal testen met een productiebuild (zonder
  Vercel-omgeving). `pnpm dev` staat lokaal testen standaard toe.

Er is geen publishable key nodig: Stripe Checkout wordt server-side gestart.
`GET /api/stripe/checkout` controleert de sandboxverbinding zonder een betaling
aan te maken. De bedankpagina verifieert de ontvangen Checkout Session bij Stripe.

Webhook: maak een sandbox-eventbestemming aan voor
`/api/stripe/webhook`, zodra de preview-URL voor Stripe bereikbaar is. Voor lokale
ontwikkeling kan de Stripe CLI de verzoeken doorsturen:
`stripe listen --forward-to localhost:3000/api/stripe/webhook`.
Selecteer `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
`checkout.session.async_payment_failed`, `invoice.paid`, `invoice.payment_failed`,
`customer.subscription.updated` en `customer.subscription.deleted`.
Sla de signing secret uitsluitend server-side op. Vercel Deployment Protection kan
externe webhookverzoeken blokkeren; gebruik zo nodig de lokale CLI of een apart
toegankelijk sandboxendpoint. De webhook verifieert events en logt type en ID;
er is nog geen persistente donatieboekhouding, automatische e-mail of klantportaal.

Tests: `node --test tests/*.test.mjs`.
