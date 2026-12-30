import type { Metadata } from "next";

export const SITE_URL = "https://www.steundejeugd.nl";
const SITE_NAME = "Stichting Steun de Jeugd";

const socialImage = {
  url: "/images/social-preview.jpg",
  width: 1200,
  height: 630,
  type: "image/jpeg",
  alt: "Een kind met een rode superheldencape kijkt uit naar de toekomst.",
};

export function createPageMetadata(
  path: "/" | "/over-ons" | "/doneren",
  title: string,
  description: string,
): Metadata {
  return {
    metadataBase: new URL(SITE_URL),
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      locale: "nl_NL",
      siteName: SITE_NAME,
      title,
      description,
      url: path,
      images: [socialImage],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [{ url: socialImage.url, alt: socialImage.alt }],
    },
  };
}
