/**
 * Search, filter and sort helpers for /our-videos and /our-shorts.
 *
 * YouTube gives every upload the same category ("Real Estate"), so topic,
 * builder and area are read from the video title (and, for area, the start of
 * the description). Builder names come from the WordPress builder list, so a
 * new builder needs no code change. Nothing is guessed: a video that names no
 * builder simply has none, and is still found by search.
 */
import { matchesWords, normalise } from '@/lib/projectFilters';

export interface FilterableVideo {
  id: string;
  title: string;
  description: string;
  publishedAt: string;
  duration: string;
  views: string;
  viewCount?: number;
}

/**
 * Builders the channel covers that have no project listed on the site yet (so
 * no WordPress builder term). Only shown in the filter when a title names them.
 */
export const EXTRA_VIDEO_BUILDERS = ['Supertech', 'Hiranandani', 'SKA', 'Mahagun', 'Bhutani'];

export const TOPICS = ['Project Review', 'Comparison', 'Top Picks', 'Market & Advice', 'Builder Story'] as const;

export const VIDEO_AREAS = [
  'Noida',
  'Greater Noida',
  'Greater Noida West',
  'Yamuna Expressway',
  'Ghaziabad',
  'Pune',
  'Mumbai',
] as const;

export const VIDEO_SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'views', label: 'Most viewed' },
  { value: 'longest', label: 'Longest' },
  { value: 'shortest', label: 'Shortest' },
] as const;
export type VideoSortKey = (typeof VIDEO_SORTS)[number]['value'];

export interface VideoFacts<V extends FilterableVideo> {
  video: V;
  /** Position in the server's order (newest first) — the tie-breaker. */
  index: number;
  topic: string;
  builders: string[];
  areas: string[];
  year: string;
  time: number;
  views: number;
  /** Title, topic, builders and areas only — matches here rank first. */
  titleHaystack: string;
  seconds: number;
  haystack: string;
}

export function topicOf(title: string): string {
  const t = title.toLowerCase();
  if (/interview|rise and fall|founder|story of/.test(t)) return 'Builder Story';
  // "Honest Review: 3BHK vs 4BHK" is a review of one project, not a comparison.
  if (/\breview\b/.test(t) && !/better than|which one/.test(t)) return 'Project Review';
  if (/\bvs\.?\b|versus|compar|better than|which one|which is better/.test(t)) return 'Comparison';
  if (/\btop\s*\d|\bbest\b/.test(t)) return 'Top Picks';
  if (/review|honest|tour|walkthrough|launch|update|good enough|worth|sample flat|which flat|which unit|everything you need/.test(t))
    return 'Project Review';
  return 'Market & Advice';
}

/** Areas named in the text, most specific first, without double counting. */
export function areasIn(text: string): string[] {
  let t = ` ${text.toLowerCase()} `;
  const found: string[] = [];
  const take = (area: string, re: RegExp) => {
    if (re.test(t)) {
      found.push(area);
      t = t.replace(new RegExp(re.source, 'g'), ' ');
    }
  };
  take('Ghaziabad', /ghaziabad|indirapuram|wave city|siddharth vihar/);
  take('Pune', /pune|hinjewadi/);
  take('Mumbai', /mumbai|panvel|navi mumbai/);
  take('Yamuna Expressway', /yamuna expressway|yeida|jewar/);
  take('Greater Noida West', /greater noida west|noida extension|gaur city/);
  t = t.replace(/noida[\s–—-]*greater noida expressway/g, ' noida ');
  take('Greater Noida', /greater noida|jaypee greens|pari chowk|dmic/);
  take('Noida', /noida/);
  return found;
}

/** Turns WordPress builder names into title matchers: "ACE Group" → /\bace\b/. */
export function builderMatchers(names: string[]): Array<{ name: string; re: RegExp }> {
  const STRIP = /\b(group|india|realty|properties|projects|developers?|infra(?:structure)?|ltd|limited|pvt)\b/g;
  const out: Array<{ name: string; re: RegExp }> = [];
  const seen = new Set<string>();
  // Shortest names first, so "M3M" is in place before "m3m trump tower".
  const sorted = [...names].map((n) => n.trim()).filter(Boolean).sort((a, b) => a.length - b.length);
  for (const name of sorted) {
    let key = normalise(name).replace(STRIP, ' ').replace(/\s+/g, ' ').trim();
    // Brands written in capitals ("ATS Homekraft", "CRC Group") are named in
    // titles by that word alone.
    const first = name.split(/\s+/)[0];
    let label = name;
    if (/^[A-Z0-9&]{2,6}$/.test(first) && first !== name) {
      key = normalise(first);
      label = first; // "ATS Greens" and "ATS Homekraft" are both just "ATS" in titles
    }
    if (!key || seen.has(key)) continue;
    // A term like "m3m trump tower" is a project mislabelled as a builder; it
    // is already covered by "M3M".
    if (out.some((b) => b.re.test(` ${key} `))) continue;
    seen.add(key);
    let pattern = key
      .split(' ')
      .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('\\s*');
    if (key === 'gaursons') pattern = 'gaurs?(?:ons)?';
    if (/estates$/.test(key)) pattern = pattern.replace(/estates$/, 'estates?');
    out.push({ name: label, re: new RegExp(`\\b${pattern}\\b`) });
  }
  return out;
}

/** "10:17", "1:02:03" or "1 Hrs 2 Mins 3 Secs" → seconds. */
export function durationSeconds(d: string): number {
  if (d.includes(':')) return d.split(':').reduce((acc, part) => acc * 60 + (parseInt(part, 10) || 0), 0);
  const h = /(\d+)\s*h/i.exec(d)?.[1];
  const m = /(\d+)\s*m/i.exec(d)?.[1];
  const s = /(\d+)\s*s/i.exec(d)?.[1];
  return (Number(h) || 0) * 3600 + (Number(m) || 0) * 60 + (Number(s) || 0);
}

/** "12K views", "1.2M views", "345 views" → a number good enough to sort by. */
export function viewsNumber(v: FilterableVideo): number {
  if (typeof v.viewCount === 'number') return v.viewCount;
  const m = /([\d.,]+)\s*([km])?/i.exec(v.views || '');
  if (!m) return 0;
  const n = parseFloat(m[1].replace(/,/g, ''));
  const mult = m[2]?.toLowerCase() === 'm' ? 1e6 : m[2]?.toLowerCase() === 'k' ? 1e3 : 1;
  return Number.isFinite(n) ? n * mult : 0;
}

export function videoFacts<V extends FilterableVideo>(
  video: V,
  index: number,
  matchers: Array<{ name: string; re: RegExp }>
): VideoFacts<V> {
  const titleNorm = ` ${normalise(video.title)} `;
  const builders = matchers.filter((b) => b.re.test(titleNorm)).map((b) => b.name);
  let areas = areasIn(video.title);
  if (areas.length === 0) areas = areasIn(video.description.slice(0, 300));
  const time = Date.parse(video.publishedAt);
  const topic = topicOf(video.title);
  return {
    video,
    index,
    topic,
    builders,
    areas,
    year: Number.isFinite(time) ? String(new Date(time).getFullYear()) : '',
    time: Number.isFinite(time) ? time : 0,
    views: viewsNumber(video),
    seconds: durationSeconds(video.duration),
    titleHaystack: normalise([video.title, topic, ...builders, ...areas].join(' ')),
    haystack: normalise([video.title, video.description, topic, ...builders, ...areas].join(' ')),
  };
}

export function matchesVideoQuery<V extends FilterableVideo>(f: VideoFacts<V>, query: string): boolean {
  const q = normalise(query);
  return !q || matchesWords(f.haystack, q);
}

/** True when the search words are found without looking at the description. */
export function matchesVideoTitle<V extends FilterableVideo>(f: VideoFacts<V>, query: string): boolean {
  const q = normalise(query);
  return !q || matchesWords(f.titleHaystack, q);
}

export function sortVideoFacts<V extends FilterableVideo>(list: VideoFacts<V>[], key: VideoSortKey): VideoFacts<V>[] {
  const out = [...list].sort((a, b) => a.index - b.index);
  if (key === 'newest') out.sort((a, b) => b.time - a.time);
  if (key === 'oldest') out.sort((a, b) => a.time - b.time);
  if (key === 'views') out.sort((a, b) => b.views - a.views);
  if (key === 'longest') out.sort((a, b) => b.seconds - a.seconds);
  if (key === 'shortest') out.sort((a, b) => a.seconds - b.seconds);
  return out;
}

/** Display helper: "2026-12-03" → "3 Dec 2026". Leaves anything else as it is. */
export function prettyDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${Number(m[3])} ${months[Number(m[2]) - 1]} ${m[1]}`;
}
