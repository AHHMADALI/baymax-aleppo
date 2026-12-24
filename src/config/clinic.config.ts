/** Public, per-deployment branding. Never place secrets in this file. */
export const clinicConfig = {
  name: process.env.NEXT_PUBLIC_CLINIC_NAME || "عيادة الشفاء",
  tagline: process.env.NEXT_PUBLIC_CLINIC_TAGLINE || "رعاية متكاملة لابتسامتك",
  logoPath: process.env.NEXT_PUBLIC_CLINIC_LOGO || "/logo.svg",
  primaryColor: process.env.NEXT_PUBLIC_BRAND_COLOR || "#167d78",
  backgroundColor: process.env.NEXT_PUBLIC_BACKGROUND_COLOR || "#f5f8f7",
  timezone: process.env.NEXT_PUBLIC_CLINIC_TIMEZONE || "Asia/Damascus",
};
