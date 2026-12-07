import { getNewsForFeed } from '@/lib/wordpress';
import { FRONTEND_URL, wpDateToISO8601 } from '@/lib/seo';

/**
 * RSS 2.0 feed of the latest News posts — for Feedly, Flipboard, news apps and
 * Bing/Google feed discovery. Every link points at the www site (never the
 * WordPress backend). Linked from <head> in the root layout.
 */
export const revalidate = 600;

const decode = (s: string) =>
  s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(parseInt(n, 10)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&hellip;/g, '…')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const xml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const rfc822 = (gmt?: string, local?: string) => new Date(wpDateToISO8601(gmt, local)).toUTCString();

export async function GET() {
  let items: string[] = [];
  let lastBuild = new Date().toUTCString();
  try {
    const news = await getNewsForFeed(50);
    if (news[0]) lastBuild = rfc822(news[0].date_gmt, news[0].date);
    items = news.map((n) => {
      const url = `${FRONTEND_URL}/news/${n.slug}`;
      const media = n._embedded?.['wp:featuredmedia']?.[0];
      const src = Array.isArray(media?.source_url) ? media?.source_url[0] : media?.source_url;
      const image =
        typeof src === 'string' && src
          ? `\n      <media:content url="${xml(src)}" medium="image"${media?.mime_type ? ` type="${xml(media.mime_type)}"` : ''} />`
          : '';
      return `    <item>
      <title>${xml(decode(n.title?.rendered ?? ''))}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <pubDate>${rfc822(n.date_gmt, n.date)}</pubDate>
      <dc:creator>Saraansh Seth</dc:creator>
      <description>${xml(decode(n.excerpt?.rendered ?? ''))}</description>${image}
    </item>`;
    });
  } catch (err) {
    console.error('Error generating RSS feed:', err);
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>Property Saraansh — Real Estate News</title>
    <link>${FRONTEND_URL}/noida-news</link>
    <atom:link href="${FRONTEND_URL}/feed.xml" rel="self" type="application/rss+xml" />
    <description>Noida, Greater Noida, Yamuna Expressway and Pune real estate news, explained for home buyers and investors.</description>
    <language>en-in</language>
    <lastBuildDate>${lastBuild}</lastBuildDate>
${items.join('\n')}
  </channel>
</rss>`;

  return new Response(body, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600',
    },
  });
}
