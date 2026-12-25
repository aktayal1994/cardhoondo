/**
 * Who we are, in one place, for the structured data Google reads.
 *
 * The founder writes the brand as two words, "Car Dhoondo"; the site and the
 * domain run it together. `alternateName` tells Google both are the same brand.
 * Add a profile to PROFILES only once it is live and really ours.
 */
export const SITE_URL = "https://cardhoondo.com";
export const FOUNDER_NAME = "Aakash Tayal";
export const BRAND_ALTERNATE_NAME = "Car Dhoondo";

const PROFILES = ["https://www.crunchbase.com/organization/car-dhoondo"];

const ORGANIZATION_ID = `${SITE_URL}/#organization`;
const FOUNDER_ID = `${SITE_URL}/about#founder`;

export const founderJsonLd = {
  "@type": "Person",
  "@id": FOUNDER_ID,
  name: FOUNDER_NAME,
  url: `${SITE_URL}/about`,
};

export const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": ORGANIZATION_ID,
  name: "CarDhoondo",
  alternateName: BRAND_ALTERNATE_NAME,
  url: SITE_URL,
  logo: `${SITE_URL}/cardhoondo-logo.png`,
  description:
    "AI-powered car recommendation platform for first and second-time car buyers in India. Honest, unbiased recommendations backed by real review evidence. No dealer commissions, no sponsored results.",
  founder: founderJsonLd,
  foundingDate: "2026",
  email: "mycardhoondo@gmail.com",
  address: {
    "@type": "PostalAddress",
    addressLocality: "Gurugram",
    addressRegion: "Haryana",
    addressCountry: "IN",
  },
  areaServed: { "@type": "Country", name: "India" },
  sameAs: PROFILES,
};

export const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: "CarDhoondo",
  alternateName: BRAND_ALTERNATE_NAME,
  url: SITE_URL,
  description: "Honest, unbiased car recommendations for first and second-time buyers in India.",
  publisher: { "@id": ORGANIZATION_ID },
};

export const aboutPageJsonLd = {
  "@context": "https://schema.org",
  "@type": "AboutPage",
  url: `${SITE_URL}/about`,
  name: "About CarDhoondo",
  inLanguage: "en-IN",
  mainEntity: { "@id": ORGANIZATION_ID },
};
