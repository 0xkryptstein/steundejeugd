import { DONATION_BANK_NAME, DONATION_IBAN } from "./donationConfig";

export default function FooterBankDetails() {
  return (
    <div className="footerBankDetails">
      <strong>Bankoverschrijving</strong>
      <span>{DONATION_BANK_NAME}</span>
      <span className="footerIban">
        <span>IBAN</span> {DONATION_IBAN}
      </span>
    </div>
  );
}
