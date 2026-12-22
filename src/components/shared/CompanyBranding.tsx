import { COMPANY, companyWhatsappUrl } from '../../lib/companyInfo';

/**
 * Professional "Developed by" branding band used in the Admin panel,
 * Builder Portal and Super Admin dashboard.
 */
export default function CompanyBranding({ compact = false }: { compact?: boolean }) {
  return (
    <div className="company-branding" role="contentinfo" aria-label={`${COMPANY.name} company details`}>
      <img
        src={`${import.meta.env.BASE_URL}${COMPANY.logo}`}
        alt={`${COMPANY.name} logo`}
        className="company-branding-logo"
      />
      <div className="company-branding-text">
        <span className="company-branding-eyebrow">Designed &amp; Developed by</span>
        <strong>{COMPANY.name}</strong>
        {!compact && (
          <>
            <span>{COMPANY.tagline}</span>
            <span className="company-branding-contact">
              <a href={COMPANY.phoneTel}>{COMPANY.phoneDisplay}</a>
              {' · '}
              <a href={COMPANY.websiteUrl} target="_blank" rel="noreferrer">{COMPANY.website}</a>
              {' · '}
              <a href={companyWhatsappUrl('Hi Wixfox Technologies, I want to discuss a software / website project.')} target="_blank" rel="noreferrer">WhatsApp us</a>
            </span>
          </>
        )}
      </div>
    </div>
  );
}
