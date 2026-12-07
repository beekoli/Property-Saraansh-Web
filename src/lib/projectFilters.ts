/**
 * Search, filter and sort helpers for the /properties listing.
 *
 * Every value here is DERIVED from what editors already type into WordPress
 * (address, configuration, possession date, builder and type terms), so a new
 * project, sector or builder shows up in the filters without a code change.
 * Nothing is invented: a project whose possession date is blank is filed under
 * "Not announced yet", never given a guessed year.
 */
import { decodeHtml } from '@/lib/decodeHtml';
import { projectStatus } from '@/lib/prelaunch';
import { parseLaunchDate, rawLaunchDate } from '@/lib/launchDate';
import { getCardData, type WPProperty } from '@/lib/wordpress';

export const AREAS = [
  'Noida',
  'Greater Noida',
  'Greater Noida West',
  'Yamuna Expressway',
  'Ghaziabad',
] as const;

export const KINDS = ['Residential', 'Commercial', 'Plots'] as const;

export const SORTS = [
  { value: 'launch', label: 'Newest launch' },
  { value: 'added', label: 'Recently added' },
  { value: 'possession', label: 'Possession soonest' },
  { value: 'name', label: 'Name A–Z' },
] as const;
export type SortKey = (typeof SORTS)[number]['value'];

export const READY = 'Ready to move';
export const NOT_ANNOUNCED = 'Not announced yet';
export const STARTED = 'Possession started';

export interface ProjectFacts {
  project: WPProperty;
  title: string;
  builder: string;
  area: string;
  sector: string;
  kinds: string[];
  /** "1 BHK" … "5+ BHK", "Studio" */
  configs: string[];
  /** "Ready to move", "2028", or "Not announced yet" */
  possession: string;
  /** Sort key for "Possession soonest": ready, started, then year+month, unknown last. */
  possessionRank: number;
  addedTime: number;
  launchTime: number;
  /** Lower-case text the keyword search runs against. */
  haystack: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function termNames(p: WPProperty, ...taxes: string[]): string[] {
  const terms: any[] = (p._embedded?.['wp:term'] ?? []).flat();
  return terms
    .filter((t) => t && taxes.includes(t.taxonomy))
    .map((t) => decodeHtml(String(t.name || '')))
    .filter(Boolean);
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/**
 * City-level area from the free-text address. Order matters:
 * "Noida–Greater Noida Expressway" is a Noida road, so that phrase is removed
 * before looking for "Greater Noida"; "Jaypee Greens Wish Town" is Sector 128
 * Noida, unlike the rest of Jaypee Greens at Pari Chowk.
 */
export function areaOf(address: string, locationTerms: string[] = []): string {
  const t = `${address} ${locationTerms.join(' ')}`.toLowerCase();
  if (/ghaziabad|wave city|siddharth vihar|indirapuram/.test(t)) return 'Ghaziabad';
  if (/yamuna|yeida|sector\s*22\s*[a-d]\b/.test(t)) return 'Yamuna Expressway';
  if (/greater noida\s*\(?\s*west|noida extension|techzone/.test(t)) return 'Greater Noida West';
  const cleaned = t
    .replace(/noida\s*[–—-]\s*greater noida expressway/g, ' ')
    .replace(/jaypee greens wish town|wish town/g, ' ');
  if (/greater noida|jaypee greens|pari chowk|omicron/.test(cleaned)) return 'Greater Noida';
  return 'Noida';
}

const SECTOR_RE = /\bsector[\s-]*(\d{1,3}\s?[a-d]?|pi|mu|sigma\s*iii|zeta\s*1|omicron\s*1a)\b/i;
const LANDMARKS: Array<[RegExp, string]> = [
  [/techzone\s*4/i, 'Techzone 4'],
  [/omicron\s*1a/i, 'Omicron 1A'],
  [/zeta\s*1/i, 'Zeta 1'],
  [/wave city/i, 'Wave City'],
  [/siddharth vihar/i, 'Siddharth Vihar'],
  [/jaypee greens/i, 'Jaypee Greens'],
];

/** "Sector 150", "Sector 22D", "Techzone 4" … or '' when the address has none. */
export function sectorOf(address: string): string {
  const m = address.match(SECTOR_RE);
  if (m) {
    const raw = m[1].replace(/\s+/g, ' ').trim();
    const pretty = /^\d/.test(raw)
      ? raw.replace(/\s/g, '').toUpperCase()
      : raw.replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bIii\b/, 'III').replace(/\bMu\b/, 'MU');
    return `Sector ${pretty}`;
  }
  for (const [re, name] of LANDMARKS) if (re.test(address)) return name;
  return '';
}

/** BHK buckets from free text like "2, 3 & 4 BHK", "4BHK, 4.5BHK", "3.5 & 4.5 BHK". */
export function configsOf(configuration: string): string[] {
  const out = new Set<string>();
  const text = configuration.replace(/ /g, ' ');
  // Every number that is followed (possibly after a list of others) by "BHK".
  const groups = text.match(/(?:\d(?:\.\d)?\s*(?:,|&|and|\/)?\s*)+bhk/gi) ?? [];
  for (const g of groups) {
    for (const n of g.match(/\d(?:\.\d)?/g) ?? []) {
      const whole = Math.floor(parseFloat(n));
      if (whole >= 1) out.add(whole >= 5 ? '5+ BHK' : `${whole} BHK`);
    }
  }
  if (/studio/i.test(text)) out.add('Studio');
  return [...out];
}

export const CONFIG_ORDER = ['Studio', '1 BHK', '2 BHK', '3 BHK', '4 BHK', '5+ BHK'];

function kindsOf(p: WPProperty, configuration: string, typeTerms: string[]): string[] {
  const kinds = new Set<string>();
  const types = typeTerms.join(' ').toLowerCase();
  const conf = configuration.toLowerCase();
  if (/plot/.test(conf) || /plot/.test(types)) kinds.add('Plots');
  if (/commercial|retail|office|shop|food court|f&b|multiplex/.test(`${types} ${conf}`)) kinds.add('Commercial');
  if (/bhk|apartment|residen|villa|penthouse|duplex|studio apartment/.test(`${types} ${conf}`)) kinds.add('Residential');
  if (kinds.size === 0) kinds.add('Residential');
  return [...kinds];
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function possessionOf(p: WPProperty, text: string): { label: string; rank: number } {
  if (projectStatus(p) === 'ready-to-move') return { label: READY, rank: 0 };
  // "Possession Started (phased, from Dec 2025)", "Operational (possession
  // from 2026)": handover has begun, so a year bucket would mislead.
  if (/possession\s+(started|began|has begun)|operational/i.test(text)) return { label: STARTED, rank: 1 };
  const m = text.match(/(?:\b([a-z]{3})[a-z]*\.?\s+)?(?:\d{1,2}\s+)?\b(20\d{2})\b/i);
  if (m) {
    const year = Number(m[2]);
    const month = m[1] ? MONTHS.indexOf(m[1].toLowerCase()) : -1;
    // Year-only dates sort after that year's dated ones.
    return { label: String(year), rank: year * 100 + (month >= 0 ? month : 12) };
  }
  return { label: NOT_ANNOUNCED, rank: 999999 };
}

export function projectFacts(p: WPProperty): ProjectFacts {
  const card = getCardData(p);
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  const acf: any = p.acf || {};
  const title = decodeHtml(p.title?.rendered || '');
  const address = String(acf.address || acf.location || '');
  const configuration = String(acf.configuration || '');
  const typeTerms = termNames(p, 'ps_property_type', 'property_type');
  const locationTerms = termNames(p, 'ps_location', 'location');
  const builderTerms = termNames(p, 'ps_builder', 'builder');
  const builder = card.developer || builderTerms[0] || '';
  const area = areaOf(address, locationTerms);
  const sector = sectorOf(address);
  const possession = possessionOf(p, String(acf.possession_date || ''));
  const added = Date.parse(String((p as unknown as { date?: string }).date || ''));
  const launch = parseLaunchDate(rawLaunchDate(p));

  const haystack = normalise(
    [
      title,
      p.slug.replace(/-/g, ' '),
      builder,
      ...builderTerms,
      address,
      area,
      sector,
      ...locationTerms,
      configuration,
      ...typeTerms,
      String(acf.rera_number || ''),
    ].join(' ')
  );

  return {
    project: p,
    title,
    builder,
    area,
    sector,
    kinds: kindsOf(p, configuration, typeTerms),
    configs: configsOf(configuration),
    possession: possession.label,
    possessionRank: possession.rank,
    addedTime: Number.isFinite(added) ? added : 0,
    launchTime: launch ? launch.time : 0,
    haystack,
  };
}

export function normalise(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&amp;/g, '&')
    // "L&T" and "L & T" become one word, so they don't turn into the
    // single letters "l" and "t" that match half the catalogue.
    .replace(/\b([a-z])\s*&\s*([a-z])\b/g, '$1$2')
    .replace(/[^a-z0-9.]+/g, ' ')
    .trim();
}

/**
 * At most one typo between a typed word and a word on the page — a missing,
 * extra or wrong letter, or two neighbouring letters swapped ("sobah" → sobha).
 */
function oneTypoApart(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) {
    const diff: number[] = [];
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff.push(i);
    if (diff.length === 1) return true;
    return diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]];
  }
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  for (let i = 0; i < long.length; i++) {
    if (long.slice(0, i) + long.slice(i + 1) === short) return true;
  }
  return false;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Every word typed must be found (AND).
 * - "3 bhk" / "3bhk" checks the project's BHK list, not any "3" on the page.
 * - "sector 150" / "sector150" must be that sector, not a plot size of 150.
 * - Other words match the start of a word on the card; words of 4+ letters
 *   also tolerate one typo.
 */
export function matchesQuery(f: ProjectFacts, query: string): boolean {
  let q = normalise(query);
  if (!q) return true;

  for (const m of [...q.matchAll(/\b(\d)(?:\.\d)?\s*bhk\b/g)]) {
    const n = Number(m[1]);
    if (!f.configs.includes(n >= 5 ? '5+ BHK' : `${n} BHK`)) return false;
  }
  q = q.replace(/\b\d(?:\.\d)?\s*bhk\b/g, ' ');

  for (const m of [...q.matchAll(/\bsector\s*([a-z0-9]+)/g)]) {
    const re = new RegExp(`\\bsector\\s*${escapeRe(m[1])}\\b`);
    if (!re.test(f.haystack)) return false;
  }
  q = q.replace(/\bsector\s*[a-z0-9]+/g, ' ');

  return matchesWords(f.haystack, q);
}

/**
 * Word-by-word match of an already-normalised query against normalised text:
 * each typed word must start a word in the text, or (4+ letters) appear inside
 * it or be one typo away. Shared with the video search.
 */
export function matchesWords(haystack: string, q: string): boolean {
  const words = haystack.split(' ');
  const compact = haystack.replace(/\s/g, '');
  return q
    .split(' ')
    .filter(Boolean)
    .every((token) => {
      if (words.some((w) => w.startsWith(token))) return true;
      if (token.length >= 4 && compact.includes(token)) return true; // "lt green" vs "l&t", RERA ids
      if (token.length >= 4) {
        return words.some((w) => oneTypoApart(token, w) || oneTypoApart(token, w.slice(0, token.length)));
      }
      return false;
    });
}

export function sortFacts(list: ProjectFacts[], key: SortKey): ProjectFacts[] {
  const out = [...list]; // input already arrives in "newest launch" order
  if (key === 'added') out.sort((a, b) => b.addedTime - a.addedTime);
  if (key === 'possession') out.sort((a, b) => a.possessionRank - b.possessionRank);
  if (key === 'name') out.sort((a, b) => a.title.localeCompare(b.title, 'en', { sensitivity: 'base' }));
  return out; // Array.prototype.sort is stable, so ties keep launch order
}
