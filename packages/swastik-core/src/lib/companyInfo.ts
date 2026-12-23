// Company branding — shown across the website, admin panel and customer viewer.
export const COMPANY = {
  name: 'Wixfox Technologies',
  legalName: 'Wixfox Technologies',
  tagline: 'Software, Websites & SaaS Platforms',
  phoneDisplay: '+91 85110 83277',
  phoneTel: 'tel:+918511083277',
  whatsapp: '918511083277',
  website: 'www.wixfox.com',
  websiteUrl: 'https://www.wixfox.com',
  logo: 'wixfox-logo.svg',
} as const;

export const companyWhatsappUrl = (message: string) =>
  `https://wa.me/${COMPANY.whatsapp}?text=${encodeURIComponent(message)}`;
