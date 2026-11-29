'use client';

import { useEffect } from 'react';
import { trackAdsConversion } from '@/lib/googleAds';

/**
 * Mounted once in the root layout. Sends a Google Ads conversion for every
 * call (tel:) and WhatsApp (wa.me) click on property pages that have their own
 * conversion actions (see src/lib/googleAds.ts). Other pages are ignored.
 * Capture phase, so it runs even when WhatsAppDeepLink rewrites the click.
 */
export default function AdsClickConversions() {
  useEffect(() => {
    function onClick(e: MouseEvent) {
      const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a) return;
      const href = a.getAttribute('href') || '';
      if (href.startsWith('tel:')) trackAdsConversion('call');
      else if (href.includes('wa.me/')) trackAdsConversion('whatsapp');
    }
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  return null;
}
