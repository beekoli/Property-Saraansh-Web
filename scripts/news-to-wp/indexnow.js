/**
 * IndexNow — tells Bing (and through it ChatGPT search / Copilot), Yandex,
 * Seznam, Naver etc. that a URL is new or changed, so they crawl it within
 * minutes instead of days. Google does not use IndexNow (it reads our sitemaps).
 *
 * The key is public by design: it must be served at
 * https://www.propertysaraansh.com/<key>.txt (file lives in ps-web/public/).
 *
 * Used automatically by create-news-drafts.js after a --publish run.
 * Manual use:
 *   node indexnow.js <url> [<url> ...]   submit specific www URLs
 *   node indexnow.js --all-news          submit every live News post
 */
const INDEXNOW_KEY = '090553337817333647fb8f355df2dd86';
const HOST = 'www.propertysaraansh.com';
const SITE = `https://${HOST}`;

async function submitIndexNow(urls) {
  // Only ever submit www URLs — never the WordPress backend (login.*).
  const list = [...new Set(urls)].filter((u) => typeof u === 'string' && u.startsWith(SITE + '/'));
  if (!list.length) return { ok: true, count: 0 };
  let lastErr = '';
  for (let i = 0; i < list.length; i += 10000) {
    const urlList = list.slice(i, i + 10000);
    try {
      const res = await fetch('https://api.indexnow.org/indexnow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ host: HOST, key: INDEXNOW_KEY, keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`, urlList }),
        signal: AbortSignal.timeout(30000),
      });
      // 200 = received, 202 = accepted (key check pending). Anything else is a problem.
      if (res.status !== 200 && res.status !== 202) lastErr = `HTTP ${res.status} ${(await res.text()).slice(0, 200)}`;
    } catch (e) {
      lastErr = e.message;
    }
  }
  return lastErr ? { ok: false, count: list.length, error: lastErr } : { ok: true, count: list.length };
}

async function allNewsUrls() {
  const urls = [];
  for (let page = 1; page <= 20; page++) {
    const res = await fetch(`https://login.propertysaraansh.com/wp-json/wp/v2/posts?categories=186&per_page=100&page=${page}&_fields=slug`);
    if (!res.ok) break;
    const data = await res.json();
    if (!Array.isArray(data) || !data.length) break;
    urls.push(...data.map((p) => `${SITE}/news/${p.slug}`));
    if (data.length < 100) break;
    await new Promise((r) => setTimeout(r, 600)); // be gentle with the WP backend
  }
  return urls;
}

export { submitIndexNow, INDEXNOW_KEY };

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  (async () => {
    const args = process.argv.slice(2);
    const urls = args.includes('--all-news')
      ? [`${SITE}/noida-news`, `${SITE}/pune-news`, `${SITE}/real-estate-news`, ...(await allNewsUrls())]
      : args.filter((a) => !a.startsWith('--'));
    if (!urls.length) { console.log('Usage: node indexnow.js <url> ... | --all-news'); return; }
    const r = await submitIndexNow(urls);
    console.log(r.ok ? `✅ IndexNow: submitted ${r.count} URL(s)` : `✗ IndexNow failed for ${r.count} URL(s): ${r.error}`);
  })();
}
