/**
 * Google Ads conversion tracking (account Property Portfolio, 210-717-5276).
 *
 * The Ads tag is configured on the same gtag.js that loads GA4 (see layout.tsx),
 * so there is no extra script. Conversions are sent with direct gtag calls, not
 * through GTM: one set of actions per property page that runs ads.
 *
 * To track a new project page, create its three conversion actions in Google
 * Ads ("<Project>-<Developer>-Web - Lead Form / Call Click / WhatsApp Click")
 * and add a line below keyed by the page slug (/properties/<slug>).
 */
export const GOOGLE_ADS_ID = 'AW-10828813008';

type AdsLabels = { lead: string; call: string; whatsapp: string };

const PROPERTY_CONVERSIONS: Record<string, AdsLabels> = {
  'crc-the-peridona': {
    lead: 'M8lRCPen2cEdENClyqso', // Peridona-CRC-Web - Lead Form
    call: 'OldOCPqn2cEdENClyqso', // Peridona-CRC-Web - Call Click
    whatsapp: 'oIRbCP2n2cEdENClyqso', // Peridona-CRC-Web - WhatsApp Click
  },
};

export type AdsConversionKind = keyof AdsLabels;

/** The property slug of the current page, if it is /properties/<slug>. */
function currentPropertySlug(): string {
  const m = window.location.pathname.match(/^\/properties\/([^/?#]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}

/**
 * Sends one Google Ads conversion for the current property page. Does nothing
 * on pages without conversion actions, or if gtag has not loaded.
 */
export function trackAdsConversion(kind: AdsConversionKind, slug = ''): void {
  try {
    const labels = PROPERTY_CONVERSIONS[slug || currentPropertySlug()];
    if (!labels) return;
    const w = window as unknown as { gtag?: (...args: unknown[]) => void };
    if (typeof w.gtag !== 'function') return;
    w.gtag('event', 'conversion', {
      send_to: `${GOOGLE_ADS_ID}/${labels[kind]}`,
      transport_type: 'beacon',
    });
  } catch {
    /* never let tracking break the page */
  }
}
