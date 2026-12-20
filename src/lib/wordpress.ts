import { cache } from 'react';
import { decodeHtml } from '@/lib/decodeHtml';

const API_URL = process.env.NEXT_PUBLIC_WORDPRESS_API_URL;

export interface WPPost {
  id: number;
  date: string;
  modified?: string;
  /** UTC timestamps from the REST API (no timezone suffix). */
  date_gmt?: string;
  modified_gmt?: string;
  slug: string;
  title: {
    rendered: string;
  };
  excerpt: {
    rendered: string;
  };
  content: {
    rendered: string;
  };
  acf?: {
    video_id?: string;
  };
  /** YouTube video ID set per-post in the WordPress backend (Custom Field key: ps_video_id). */
  ps_video_id?: string;
  yoast_head?: string;
  yoast_head_json?: Record<string, unknown>;
  rank_math_json?: Record<string, unknown>;
  _embedded?: {
    'wp:featuredmedia'?: Array<{
      source_url: string;
    }>;
    'wp:term'?: Array<Array<{
      id: number;
      name: string;
      slug: string;
    }>>;
  };
}

export interface WPPage {
  id: number;
  slug: string;
  title: {
    rendered: string;
  };
  content: {
    rendered: string;
  };
  acf?: Record<string, string>;
  yoast_head?: string;
  yoast_head_json?: {
    title?: string;
    description?: string;
    og_title?: string;
    og_description?: string;
    og_image?: Array<{ url: string }>;
  };
}

export interface WPProperty {
  id: number;
  slug: string;
  title: {
    rendered: string;
  };
  content: {
    rendered: string;
  };
  excerpt?: {
    rendered: string;
  };
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  acf: any;
  _embedded?: {
    'wp:featuredmedia'?: Array<{
      source_url: string;
    }>;
    'wp:term'?: Array<Array<{
      id: number;
      name: string;
      slug: string;
      taxonomy?: string;
    }>>;
  };
  property_gallery?: string[];
  yoast_head?: string;
  yoast_head_json?: {
    title?: string;
    description?: string;
    og_title?: string;
    og_description?: string;
    og_image?: Array<{ url: string }>;
    canonical?: string;
  };
  rank_math_json?: Record<string, unknown>;
}

// --- Builder Taxonomy Integration ---
// WordPress taxonomy: ps_builder (attached to the "properties" CPT, REST base "builder")
// ACF field group "Builder Profile" (see ps-core.php) on each builder term:
//   builder_logo, builder_description, builder_experience,
//   builder_delivered_projects, builder_ongoing_projects
export interface WPBuilderTerm {
  id: number;
  name: string;
  slug: string;
  count: number;
  acf?: {
    builder_logo?: string | false;
    builder_description?: string;
    builder_experience?: string;
    builder_delivered_projects?: string;
    builder_ongoing_projects?: string;
  };
}

export async function getBuilders(): Promise<WPBuilderTerm[]> {
  const data = await fetchAPI(`/builder?per_page=100&_fields=id,name,slug,count,acf`);
  return data && Array.isArray(data)
    ? (data as WPBuilderTerm[]).map((b) => ({ ...b, name: decodeHtml(b.name) }))
    : [];
}

/**
 * Like fetchAPI, but tells "WordPress is down or slow" apart from "WordPress
 * answered". It retries a few times and then THROWS, instead of returning
 * null. For a page whose existence depends on the answer, null meant
 * notFound(), and Next cached that 404 like a real page: on 29 Nov 16 builder
 * pages returned 404 during a crawl although their terms exist. Throwing
 * keeps the last good copy on an ISR refresh, or gives a 5xx on a cold
 * render, which Google retries rather than drops.
 */
async function fetchAPIStrict(endpoint: string, attempts = 3): Promise<unknown> {
  if (!API_URL) return null;
  let lastErr: unknown = null;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(`${API_URL}${endpoint}`, {
        next: { revalidate: 60 },
        signal: AbortSignal.timeout(WP_TIMEOUT_MS),
      });
      if (res.ok) return JSON.parse(rewriteWordPressHost(await res.text()));
      lastErr = new Error(`WP responded ${res.status} for ${endpoint}`);
    } catch (err) {
      lastErr = err;
      // A 10 s timeout means WordPress is stuck, not blipping: retrying just
      // keeps the visitor waiting another 10 s each time, so give up now.
      if (err instanceof Error && err.name === 'TimeoutError') break;
    }
    if (i < attempts - 1) {
      await new Promise((r) => setTimeout(r, 500 * Math.pow(3, i) + Math.random() * 300));
    }
  }
  throw new WordPressUnavailableError(`${endpoint}: ${String(lastErr)}`);
}

/**
 * Throws WordPressUnavailableError if WordPress can't be reached; null only
 * when the term really doesn't exist. Wrapped in React cache() so
 * generateMetadata and the page share one lookup per request (including a
 * failed one) instead of each waiting through their own retries.
 */
export const getBuilderBySlug = cache(async (slug: string): Promise<WPBuilderTerm | null> => {
  const data = await fetchAPIStrict(`/builder?slug=${encodeURIComponent(slug)}&_fields=id,name,slug,count,acf`);
  if (data && Array.isArray(data) && data.length > 0) {
    const b = data[0] as WPBuilderTerm;
    return { ...b, name: decodeHtml(b.name) };
  }
  return null;
});

/** Throws if WordPress can't be reached, so an outage never caches an empty project list. */
export async function getPropertiesByBuilder(termId: number, limit = 50): Promise<WPProperty[]> {
  const data = await fetchAPIStrict(`/properties?_embed&per_page=${limit}&builder=${termId}`);
  return data && Array.isArray(data) ? (data as WPProperty[]) : [];
}

// --- Video CPT Integration ---
// WordPress CPT slug: ps_video
export interface WPVideo {
  id: number;
  slug: string;
  title: { rendered: string };
  acf: {
    short_description?: string;
    about_this_video?: string;
    meta_title?: string;
    meta_description?: string;
    youtube_id?: string;
    /** One "MM:SS Title" per line. Drives Key Moments — see videoChapters.ts. */
    chapters?: string;
    /** The single Google query this page targets. */
    focus_keyword?: string;
    /**
     * FAQ repeater. ACF returns `false` for an empty repeater, not `[]`, so the
     * false has to stay in the type or every consumer needs a cast.
     */
    faqs?: false | Array<{ question?: string; answer?: string }>;
  };
}

export async function getWPVideoBySlug(slug: string): Promise<WPVideo | null> {
  const data = await fetchAPI(
    `/ps_video?slug=${slug}&acf_format=standard&_fields=id,slug,title,acf`
  );
  if (data && Array.isArray(data) && data.length > 0) return data[0] as WPVideo;
  return null;
}

export async function getWPVideos(limit = 100): Promise<WPVideo[]> {
  const data = await fetchAPI(
    `/ps_video?acf_format=standard&per_page=${limit}&_fields=id,slug,title,acf`
  );
  return data && Array.isArray(data) ? (data as WPVideo[]) : [];
}

import propertiesData from '@/data/properties.json';
import blogsData from '@/data/blogs.json';
import newsData from '@/data/news.json';

// Fallback Mock Blog Data
export const MOCK_BLOGS: WPPost[] = blogsData as WPPost[];

// Fallback Mock Property Data (Matches mockup exactly)
export const MOCK_PROPERTIES: WPProperty[] = propertiesData as WPProperty[];

// Fallback Daily-News Data. Empty by default — the real news comes from the
// WordPress "News" category (see getLatestNews). This exists only so the /news
// route still renders (an empty state) when the WordPress API is unreachable.
export const MOCK_NEWS: WPPost[] = newsData as WPPost[];

/**
 * Rewrite the WordPress host -> frontend host for page/post links, but NEVER
 * for media (/wp-content, /wp-includes). Media must keep pointing at
 * WordPress: next.config's images.remotePatterns already allows that host,
 * and the /wp-content proxy rewrite does not actually resolve — so a
 * rewritten image URL 404s. The negative lookahead also tolerates
 * JSON-escaped slashes (\/), which is how WordPress encodes URLs.
 */
function rewriteWordPressHost(rawText: string): string {
  const wpUrl = process.env.NEXT_PUBLIC_WORDPRESS_URL || 'https://login.propertysaraansh.com';
  const frontendUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.propertysaraansh.com';

  const wpHost = wpUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const frontendHost = frontendUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');

  if (!wpHost || !frontendHost || wpHost === frontendHost) return rawText;

  const wpHostEscaped = wpHost.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hostRegex = new RegExp(
    wpHostEscaped + '(?!\\\\?/wp-content|\\\\?/wp-includes)',
    'g'
  );
  return rawText.replace(hostRegex, frontendHost);
}

/**
 * Per-request time limit for WordPress calls. Without one, a single stuck
 * backend request held the whole page open — the 29 Nov crawl saw responses
 * of 135 s and 182 s. With a limit, an expired ISR page that can't refresh in
 * time keeps serving its last good copy instead of hanging.
 */
export const WP_TIMEOUT_MS = 10_000;

async function fetchAPI(endpoint: string) {
  if (!API_URL) {
    return null;
  }
  try {
    const res = await fetch(`${API_URL}${endpoint}`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(WP_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    return JSON.parse(rewriteWordPressHost(await res.text()));
  } catch (err) {
    console.error("WordPress Fetch Error:", err);
    return null;
  }
}

/**
 * Thrown when WordPress could not be reached at all — a network failure, a
 * timeout, a 5xx or a rate limit. Distinct from "WordPress answered, and the
 * post does not exist".
 */
export class WordPressUnavailableError extends Error {
  constructor(detail: string) {
    super(`WordPress unavailable: ${detail}`);
    this.name = "WordPressUnavailableError";
  }
}

/**
 * Look a post up by slug, telling a real miss apart from an unreachable API.
 *
 * fetchAPI() returns null for both cases, and every by-slug route turned that
 * null into notFound(). Next then CACHES that 404 for the revalidate window, so
 * a single momentary WordPress hiccup while Googlebot happened to be crawling
 * left a live article recorded as "Not found (404)" in Search Console — pages
 * that render perfectly on the next request. That is the difference between a
 * page Google drops and a page Google comes back for.
 *
 * A transient failure now throws, which Next serves as a 500: uncached, and
 * read by crawlers as "try again", not "this is gone". Only a genuine empty
 * answer from WordPress returns null and becomes a 404.
 *
 * The slug is interpolated raw, exactly as before — some news slugs are stored
 * in WordPress already percent-encoded, and re-encoding them breaks the match.
 */
async function fetchPostBySlugStrict(slug: string): Promise<WPPost | null> {
  if (!API_URL) return null;

  let res: Response;
  try {
    res = await fetch(`${API_URL}/posts?_embed&slug=${slug}`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(WP_TIMEOUT_MS),
    });
  } catch (err) {
    throw new WordPressUnavailableError(`request failed for slug "${slug}": ${String(err)}`);
  }

  // 5xx and 429 are the API having a bad moment, not a verdict on this slug.
  if (res.status >= 500 || res.status === 429) {
    throw new WordPressUnavailableError(`status ${res.status} for slug "${slug}"`);
  }
  if (!res.ok) return null;

  try {
    const data = JSON.parse(rewriteWordPressHost(await res.text()));
    return Array.isArray(data) && data.length > 0 ? data[0] : null;
  } catch (err) {
    throw new WordPressUnavailableError(`unparseable response for slug "${slug}": ${String(err)}`);
  }
}

/** The subset of a WordPress item that a slim, _fields-limited query returns. */
export interface SlimItem {
  slug?: string;
  title?: string | { rendered?: string };
  ps_video_id?: string;
  acf?: Record<string, unknown>;
}

/**
 * A read for callers that need a few fields across MANY items.
 *
 * The full /properties collection is over 2MB, which is past the size Next will
 * cache — so a caller wanting only slugs and video ids would refetch the whole
 * lot on every render. Pass an endpoint with _fields already narrowed and this
 * stays small enough to cache properly.
 *
 * Returns [] rather than throwing: every current caller is enriching a page,
 * not building it, so a failure here should cost a link, not the page.
 */
export async function fetchSlim(endpoint: string): Promise<SlimItem[]> {
  const data = await fetchAPI(endpoint);
  return Array.isArray(data) ? (data as SlimItem[]) : [];
}

/**
 * Same as fetchAPI, but also surfaces the WordPress pagination headers.
 * WordPress returns the collection size in X-WP-Total and the number of
 * available pages in X-WP-TotalPages; we need those to render real pagination
 * links on /blog so that no post is left without an internal link.
 *
 * Kept separate from fetchAPI so that fetchAPI's loose return type (JSON.parse
 * yields `any`) stays intact for its many existing callers.
 */
async function fetchAPIWithMeta(
  endpoint: string
): Promise<{ data: unknown; total: number; totalPages: number } | null> {
  if (!API_URL) {
    return null;
  }
  try {
    const res = await fetch(`${API_URL}${endpoint}`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(WP_TIMEOUT_MS),
    });
    if (!res.ok) return null;

    return {
      data: JSON.parse(rewriteWordPressHost(await res.text())),
      total: Number(res.headers.get('x-wp-total') || 0),
      totalPages: Number(res.headers.get('x-wp-totalpages') || 0),
    };
  } catch (err) {
    console.error("WordPress Fetch Error:", err);
    return null;
  }
}

/**
 * Resolve the WordPress term id of the "News" category (slug: news).
 * The daily Real Estate News section is a normal WordPress "post" filed under
 * this category. We look the id up by slug so nothing is hard-coded — if the
 * category has not been created in WordPress yet this returns null and callers
 * fall back gracefully (blog behaves as before, /news shows its empty state).
 */
export async function getNewsCategoryId(): Promise<number | null> {
  const data = await fetchAPI(`/categories?slug=news&_fields=id`);
  if (data && Array.isArray(data) && data.length > 0 && typeof data[0]?.id === 'number') {
    return data[0].id as number;
  }
  return null;
}

export async function getLatestBlogs(limit = 3): Promise<WPPost[]> {
  // Keep daily news OUT of the evergreen blog feed. If the News category
  // exists, exclude it; otherwise behave exactly as before.
  const newsCatId = await getNewsCategoryId();
  const exclude = newsCatId ? `&categories_exclude=${newsCatId}` : '';
  // orderby/order are pinned explicitly. Relying on the WordPress default made
  // ordering vulnerable to sticky posts and plugin filters, which silently
  // pushed recent articles off the listing and left them without any internal
  // link (orphan pages Google then declines to index).
  const data = await fetchAPI(
    `/posts?_embed&per_page=${limit}&orderby=date&order=desc${exclude}`
  );
  return data && data.length > 0 ? data : MOCK_BLOGS.slice(0, limit);
}

export interface BlogPage {
  posts: WPPost[];
  page: number;
  perPage: number;
  totalPages: number;
  total: number;
}

/**
 * One page of the evergreen blog feed, newest first.
 *
 * /blog previously rendered a fixed slice of 20 posts with no pagination, so
 * every article past the 20th had zero inbound internal links. Paginating means
 * each post stays reachable from a crawlable <a href>, no matter how much the
 * archive grows.
 */
export async function getBlogsPage(page = 1, perPage = 12): Promise<BlogPage> {
  const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
  const newsCatId = await getNewsCategoryId();
  const exclude = newsCatId ? `&categories_exclude=${newsCatId}` : '';

  const result = await fetchAPIWithMeta(
    `/posts?_embed&per_page=${perPage}&page=${safePage}&orderby=date&order=desc${exclude}`
  );

  const posts = (result?.data as WPPost[] | null) ?? null;

  if (!posts || posts.length === 0) {
    // Fall back to the bundled snapshot so the page still renders if WordPress
    // is unreachable, paginating the local list the same way.
    const start = (safePage - 1) * perPage;
    return {
      posts: MOCK_BLOGS.slice(start, start + perPage),
      page: safePage,
      perPage,
      totalPages: Math.max(1, Math.ceil(MOCK_BLOGS.length / perPage)),
      total: MOCK_BLOGS.length,
    };
  }

  return {
    posts,
    page: safePage,
    perPage,
    totalPages: Math.max(1, result?.totalPages || 1),
    total: result?.total || posts.length,
  };
}

/**
 * True when a WordPress post is filed under the "News" category.
 *
 * /blog/[slug] and /news/[slug] used to run the exact same slug lookup with no
 * category constraint, so EVERY post resolved under BOTH routes with a 200 and
 * its own self-referencing canonical. That is duplicate content across the
 * whole archive. Callers now use this to decide which route owns a post and
 * redirect the other one.
 */
export function isNewsPost(post: WPPost, newsCatId: number | null): boolean {
  if (!newsCatId) return false;

  const terms = post._embedded?.['wp:term']?.[0] || [];
  if (terms.length > 0) {
    return terms.some((t) => t.id === newsCatId || t.slug === 'news');
  }

  // _embed missing (e.g. the bundled snapshot): fall back to the raw ids.
  const categories = (post as WPPost & { categories?: number[] }).categories;
  return Array.isArray(categories) ? categories.includes(newsCatId) : false;
}

export type PostSection = 'blog' | 'news';

/**
 * Resolve a post by slug together with the section that owns it, so the route
 * handlers can 301 a request that arrived on the wrong path.
 */
export async function getPostBySlugWithSection(
  slug: string
): Promise<{ post: WPPost; section: PostSection } | null> {
  const [found, newsCatId] = await Promise.all([
    fetchPostBySlugStrict(slug),
    getNewsCategoryId(),
  ]);

  const post: WPPost | undefined =
    found ??
    (MOCK_BLOGS.find((b) => b.slug === slug) || MOCK_NEWS.find((n) => n.slug === slug));

  if (!post) return null;

  return { post, section: isNewsPost(post, newsCatId) ? 'news' : 'blog' };
}

export async function getBlogBySlug(slug: string): Promise<WPPost | null> {
  const post = await fetchPostBySlugStrict(slug);
  if (post) return post;
  const local = MOCK_BLOGS.find(b => b.slug === slug);
  return local || null;
}

/**
 * Latest daily Real Estate News — WordPress posts in the "News" category,
 * newest first. Falls back to MOCK_NEWS (empty by default) when the category
 * doesn't exist yet or the API is unreachable.
 */
export async function getLatestNews(limit = 20): Promise<WPPost[]> {
  const newsCatId = await getNewsCategoryId();
  if (!newsCatId) return MOCK_NEWS.slice(0, limit);
  const data = await fetchAPI(`/posts?_embed&per_page=${limit}&categories=${newsCatId}&orderby=date&order=desc`);
  return data && data.length > 0 ? data : MOCK_NEWS.slice(0, limit);
}

/** Slim News entry for the sitemaps: only what a sitemap row needs. */
export interface NewsSitemapEntry {
  slug: string;
  date?: string;
  date_gmt?: string;
  modified?: string;
  title?: { rendered?: string };
}

/**
 * EVERY News post (all pages of 100), slim fields only, newest first.
 * The sitemap used getLatestNews(100), so posts older than the newest 100
 * silently dropped out of it. Slim _fields keep each page small enough for
 * the Next data cache (the _embed payload is not).
 */
export async function getAllNewsForSitemap(): Promise<NewsSitemapEntry[]> {
  const newsCatId = await getNewsCategoryId();
  if (!newsCatId) return [];
  const all: NewsSitemapEntry[] = [];
  for (let page = 1; page <= 20; page++) {
    const data = await fetchAPI(
      `/posts?per_page=100&page=${page}&categories=${newsCatId}&orderby=date&order=desc&_fields=slug,date,date_gmt,modified,title`
    );
    if (!Array.isArray(data) || data.length === 0) break;
    all.push(...(data as NewsSitemapEntry[]));
    if (data.length < 100) break;
  }
  return all;
}

/** A News post as the RSS feed needs it (slim fields + featured image). */
export interface NewsFeedEntry {
  slug: string;
  date?: string;
  date_gmt?: string;
  modified?: string;
  title?: { rendered?: string };
  excerpt?: { rendered?: string };
  _embedded?: { 'wp:featuredmedia'?: Array<{ source_url?: string | string[]; mime_type?: string }> };
}

/** Latest News posts for /feed.xml — slim fields, featured image embedded (~230 KB for 50). */
export async function getNewsForFeed(limit = 50): Promise<NewsFeedEntry[]> {
  const newsCatId = await getNewsCategoryId();
  if (!newsCatId) return [];
  const data = await fetchAPI(
    `/posts?per_page=${limit}&categories=${newsCatId}&orderby=date&order=desc&_embed=wp:featuredmedia&_fields=slug,date,date_gmt,modified,title,excerpt,_links.wp:featuredmedia,_embedded`
  );
  return Array.isArray(data) ? (data as NewsFeedEntry[]) : [];
}

/**
 * One page of the News feed, newest first. Mirrors getBlogsPage — /news was
 * capped at 24 items with no pagination, so older news articles had no inbound
 * internal link once they fell off the listing.
 */
export async function getNewsPage(page = 1, perPage = 12): Promise<BlogPage> {
  const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
  const newsCatId = await getNewsCategoryId();

  const emptyFallback = (): BlogPage => {
    const start = (safePage - 1) * perPage;
    return {
      posts: MOCK_NEWS.slice(start, start + perPage),
      page: safePage,
      perPage,
      totalPages: Math.max(1, Math.ceil(MOCK_NEWS.length / perPage)),
      total: MOCK_NEWS.length,
    };
  };

  if (!newsCatId) return emptyFallback();

  const result = await fetchAPIWithMeta(
    `/posts?_embed&per_page=${perPage}&page=${safePage}&categories=${newsCatId}&orderby=date&order=desc`
  );

  const posts = (result?.data as WPPost[] | null) ?? null;
  if (!posts || posts.length === 0) return emptyFallback();

  return {
    posts,
    page: safePage,
    perPage,
    totalPages: Math.max(1, result?.totalPages || 1),
    total: result?.total || posts.length,
  };
}

export async function getNewsBySlug(slug: string): Promise<WPPost | null> {
  const post = await fetchPostBySlugStrict(slug);
  if (post) return post;
  const local = MOCK_NEWS.find(n => n.slug === slug);
  return local || null;
}

/* -----------------------------------------------------------------------
 * City-scoped News (Noida / Pune)
 * -----------------------------------------------------------------------
 * News is split into two city pages — /noida-news and /pune-news — each
 * fetching its own WordPress category (slug: noida-news | pune-news). Every
 * news post still carries the parent "News" category too, so /blog exclusion,
 * isNewsPost() and the shared /news/[slug] article route keep working; the city
 * category is an ADDITIONAL tag used only to route the listing.
 * --------------------------------------------------------------------- */

/** City category slug -> WordPress term id (noida-news | pune-news). */
export async function getCityNewsCategoryId(citySlug: string): Promise<number | null> {
  const data = await fetchAPI(`/categories?slug=${encodeURIComponent(citySlug)}&_fields=id`);
  if (data && Array.isArray(data) && data.length > 0 && typeof data[0]?.id === 'number') {
    return data[0].id as number;
  }
  return null;
}

/** Latest news for one city, newest first (empty when the category is absent). */
export async function getLatestNewsByCity(citySlug: string, limit = 20): Promise<WPPost[]> {
  const catId = await getCityNewsCategoryId(citySlug);
  if (!catId) return [];
  const data = await fetchAPI(
    `/posts?_embed&per_page=${limit}&categories=${catId}&orderby=date&order=desc`
  );
  return data && data.length > 0 ? data : [];
}

/** One page of a city's News feed, newest first. Mirrors getNewsPage, scoped. */
export async function getNewsPageByCity(
  citySlug: string,
  page = 1,
  perPage = 12
): Promise<BlogPage> {
  const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
  const catId = await getCityNewsCategoryId(citySlug);

  const emptyFallback = (): BlogPage => ({
    posts: [],
    page: safePage,
    perPage,
    totalPages: 1,
    total: 0,
  });

  if (!catId) return emptyFallback();

  const result = await fetchAPIWithMeta(
    `/posts?_embed&per_page=${perPage}&page=${safePage}&categories=${catId}&orderby=date&order=desc`
  );

  const posts = (result?.data as WPPost[] | null) ?? null;
  if (!posts || posts.length === 0) return emptyFallback();

  return {
    posts,
    page: safePage,
    perPage,
    totalPages: Math.max(1, result?.totalPages || 1),
    total: result?.total || posts.length,
  };
}

/**
 * The only property fields any listing card reads.
 *
 * Asking WordPress for whole records made every listing fetch 6-9MB — over the
 * 2MB ceiling Next.js will put in its data cache. So the cache silently refused
 * them and the full payload was re-downloaded from WordPress on every render,
 * which is what put TTFB at roughly ten seconds and started drawing ECONNRESET
 * from the origin. `content.rendered` and `yoast_head` are the bulk of that
 * weight and no card touches either.
 *
 * The `_links` entries have to stay: with `_fields` present, WordPress only
 * populates `_embedded` (the featured image and taxonomy terms) for link rels
 * that were explicitly requested. Verified against the live API: 62 of 62
 * properties come back with both the featured image and their terms.
 *
 * Keep this list in step with getCardData, launchDate and prelaunch — a key
 * dropped here renders as a blank field on the card, not an error.
 */
const CARD_FIELDS = [
  'id',
  'slug',
  'title',
  // projectFilters: "Recently added" sort
  'date',
  // Only the two link rels the embed actually needs. Asking for all of `_links`
  // left the payload at 2.34MB; narrowing it to these two brought it to 0.68MB,
  // which is what finally gets it under the cache ceiling.
  '_links.wp:featuredmedia',
  '_links.wp:term',
  // getCardData
  'acf.address',
  'acf.configuration',
  'acf.developer',
  'acf.developer_name',
  'acf.location',
  'acf.possession_date',
  'acf.price',
  'acf.price_display',
  'acf.property_type',
  'acf.rera_number',
  'acf.video_id',
  'acf.video_review_text',
  'acf.youtube_url',
  // launchDate.rawLaunchDate + prelaunch.partitionPreLaunch / projectStatus
  'acf.launch_date',
  'acf.expected_launch',
  'acf.is_prelaunch',
  'acf.status_override',
].join(',');

export async function getProperties(limit = 10, propertyType?: string): Promise<WPProperty[]> {
  const data = await fetchAPI(`/properties?_embed&per_page=${limit}&_fields=${CARD_FIELDS}`);
  const list = data && data.length > 0 ? data : MOCK_PROPERTIES;

  if (propertyType) {
    return list.filter((p: WPProperty) =>
      getCardData(p).type.toLowerCase().includes(propertyType.toLowerCase())
    );
  }
  return list.slice(0, limit);
}

type SitemapProperty = { slug: string; date?: string };

/**
 * EVERY published project (all pages of 100), slim fields only, for the sitemap.
 * getProperties(100) stops at WordPress's per_page cap, so projects past the
 * newest 100 silently dropped out of the sitemap.
 */
export async function getAllPropertiesForSitemap(): Promise<SitemapProperty[]> {
  const all: SitemapProperty[] = [];
  for (let page = 1; page <= 20; page++) {
    const data = await fetchAPI(`/properties?per_page=100&page=${page}&_fields=slug,date`);
    if (!Array.isArray(data) || data.length === 0) break;
    all.push(...(data as SitemapProperty[]));
    if (data.length < 100) break;
  }
  return all.length > 0 ? all : (MOCK_PROPERTIES as SitemapProperty[]);
}

/**
 * Fetch properties filtered server-side by the property-type taxonomy term id.
 *   Residential = 74, Commercial = 75
 */
export async function getPropertiesByTypeTerm(limit = 20, termId: number): Promise<WPProperty[]> {
  const data = await fetchAPI(`/properties?_embed&per_page=${limit}&property-type=${termId}&_fields=${CARD_FIELDS}`);
  return data && data.length > 0 ? data : [];
}

export async function getPropertyBySlug(slug: string): Promise<WPProperty | null> {
  const data = await fetchAPI(`/properties?_embed&slug=${slug}`);
  if (data && data.length > 0) return data[0];
  const local = MOCK_PROPERTIES.find(p => p.slug === slug);
  return local || null;
}

/* -----------------------------------------------------------------------
 * getCardData — single source of truth for listing-card fields.
 * Prefers the NEW field structure + taxonomy terms; old flat fields remain
 * only as fallbacks so nothing breaks while old data is being cleaned up.
 * --------------------------------------------------------------------- */
const YT_ID_RE = /(?:v=|youtu\.be\/|embed\/)([\w-]{11})/;

export function getCardData(prop: WPProperty) {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const acf: any = prop.acf || {};
  const terms: any[] = (prop._embedded?.['wp:term'] ?? []).flat();
  const term = (...taxes: string[]) => {
    for (const tax of taxes) {
      const t = terms.find((x: any) => x?.taxonomy === tax);
      if (t?.name) return t.name as string;
    }
    return '';
  };

  const videoId: string =
    (typeof acf.youtube_url === 'string' && (acf.youtube_url.match(YT_ID_RE)?.[1] ?? '')) ||
    (typeof acf.video_id === 'string' ? (acf.video_id.match(YT_ID_RE)?.[1] ?? acf.video_id) : '') ||
    '';

  return {
    developer: decodeHtml(term('ps_builder', 'builder') || acf.developer_name || acf.developer || ''),
    location: acf.address || acf.location || term('location') || 'Noida',
    price: acf.price_display || acf.price || 'Price on Request',
    type: term('ps_property_type', 'property_type') || acf.property_type || 'Residential',
    videoId,
    // No Saraansh Verdict means the video is the developer's walkthrough,
    // not our review — the card badge must say so.
    isWalkthrough: !String(acf.video_review_text || "").trim(),
    bhk: acf.configuration ? String(acf.configuration).split(', ') : [],
    reraNumber: (acf.rera_number as string) || '',
    possessionDate: (acf.possession_date as string) || '',
  };
}

export function getFeaturedImage(post: WPPost | WPProperty): string {
  // Prefer the real featured image (works with the new field structure)
  if (post._embedded && post._embedded['wp:featuredmedia'] && post._embedded['wp:featuredmedia'].length > 0) {
    // External-image attachments return source_url as an array; take the first URL.
    const src: unknown = post._embedded['wp:featuredmedia'][0].source_url;
    const url = Array.isArray(src) ? src[0] : src;
    if (typeof url === 'string' && url) return url;
  }

  if ('acf' in post && post.acf) {
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    const acf = post.acf as any;
    if (acf.gallery_image_1) {
      return acf.gallery_image_1;
    }
  }

  if ('property_gallery' in post && post.property_gallery && post.property_gallery.length > 0) {
    return post.property_gallery[0];
  }

  return "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=800&q=80";
}

export function stripHtml(html: string) {
  return html.replace(/<[^>]*>?/gm, '');
}

export async function getPageBySlug(slug: string): Promise<WPPage | null> {
  const data = await fetchAPI(`/pages?slug=${slug}&_embed`);
  return data && data.length > 0 ? data[0] : null;
}
