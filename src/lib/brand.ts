// Centralized Branding & Client Customization Config
// Update this single file to rebrand the entire DEMO ERP for any construction client.

export const BRAND = {
  name: "DEMO",
  shortName: "DEMO",
  tagline: "Construction Management System",
  fullTitle: "DEMO | Construction Management System",
  description:
    "Modern, universal Construction Management System & Building Material Supply ERP.",
  legalName: "DEMO Construction Management",
  logoUrl: "/images/blank-logo.svg",
  faviconUrl: "/images/blank-logo.svg",
  website: "https://demo-erp.local",

  // Theme tokens (mirrored in globals.css)
  colors: {
    primary: "#2563eb",
    primaryHover: "#1d4ed8",
    primaryLight: "#eff6ff",
    charcoal: "#0f172a",
    charcoalLight: "#1e293b",
  },

  // Default Contact Information
  email: "contact@demo-erp.local",
  phone: "+91 90000 12345",
  altPhone: "+91 90000 67890",
  address: "100 Business Park, Ring Road Phase 2",
  city: "Pune",
  state: "Maharashtra",
  stateCode: "27",
  pincode: "411028",

  // Default Tax & Compliance
  gstin: "27AABCB0000B1Z5",
  pan: "AABCB0000B",

  // Default Banking Details
  bankName: "National Demo Bank",
  bankAccountNo: "50200000001234",
  bankIfsc: "DEMO0001234",
  bankBranch: "Central Business Branch",
  upiId: "demoerp@demo",

  // Document Numbering Prefixes
  prefixes: {
    invoice: "INV-26/",
    quotation: "QTN-26/",
    purchase: "PO-26/",
    payment: "REC-26/",
    site: "SITE-",
    dispatch: "DSP-26/",
    creditNote: "CN-26/",
    transfer: "TRF-26/",
    measurement: "MS-26/",
  },

  // Default Invoice Terms
  invoiceTerms: `1. Goods once sold will not be accepted back after 7 days.
2. Interest @ 18% p.a. will be levied on overdue payments.
3. Quality disputes must be reported within 24 hours of delivery.
4. Subject to local jurisdiction only.`,

  // Demo Mode Accounts (never used for real production authentication bypass)
  demo: {
    enabledByDefault: true,
    adminEmail: "demo@demo-erp.local",
    billingEmail: "billing@demo-erp.local",
    storeEmail: "store@demo-erp.local",
    sessionCookieName: "demo_erp_session",
  },
} as const;

export const DEFAULT_COMPANY_PROFILE = {
  name: BRAND.name,
  legalName: BRAND.legalName,
  gstin: BRAND.gstin,
  pan: BRAND.pan,
  email: BRAND.email,
  phone: BRAND.phone,
  altPhone: BRAND.altPhone,
  address: BRAND.address,
  city: BRAND.city,
  state: BRAND.state,
  stateCode: BRAND.stateCode,
  pincode: BRAND.pincode,
  logoUrl: BRAND.logoUrl,
  bankName: BRAND.bankName,
  bankAccountNo: BRAND.bankAccountNo,
  bankIfsc: BRAND.bankIfsc,
  bankBranch: BRAND.bankBranch,
  upiId: BRAND.upiId,
  invoiceTerms: BRAND.invoiceTerms,
  invoicePrefix: BRAND.prefixes.invoice,
  quotationPrefix: BRAND.prefixes.quotation,
  purchasePrefix: BRAND.prefixes.purchase,
  paymentPrefix: BRAND.prefixes.payment,
  sitePrefix: BRAND.prefixes.site,
  dispatchPrefix: BRAND.prefixes.dispatch,
  creditNotePrefix: BRAND.prefixes.creditNote,
  transferPrefix: BRAND.prefixes.transfer,
  measurementPrefix: BRAND.prefixes.measurement,
};

export function isDemoModeEnabled(): boolean {
  const envVal = process.env.DEMO_MODE ?? process.env.NEXT_PUBLIC_DEMO_MODE;
  if (envVal === "false" || envVal === "0") return false;
  return true;
}

export function hasConfiguredDatabase(): boolean {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return false;
  if (url.includes("localhost:5432/demo_erp_db")) return false;
  if (url.includes("user:password@host")) return false;
  return true;
}
