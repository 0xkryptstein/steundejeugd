"use client";

import { useState } from "react";
import { DONATION_IBAN } from "../donationConfig";

export default function CopyIbanButton() {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");

  async function copyIban() {
    try {
      await navigator.clipboard.writeText(DONATION_IBAN.replace(/\s/g, ""));
      setStatus("copied");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="copyIbanControl">
      <button type="button" className="copyIbanButton" onClick={copyIban}>
        {status === "copied" ? "IBAN gekopieerd" : "Kopieer IBAN"}
      </button>
      <span className="copyIbanStatus" role="status">
        {status === "copied"
          ? "Het IBAN staat op je klembord."
          : status === "error"
            ? "Kopiëren is niet gelukt. Selecteer het IBAN hierboven handmatig."
            : ""}
      </span>
    </div>
  );
}
