"use client";

import { useEffect, useMemo, useState } from 'react';
import {
  TOPICS,
  VIDEO_AREAS,
  VIDEO_SORTS,
  builderMatchers,
  matchesVideoQuery,
  matchesVideoTitle,
  sortVideoFacts,
  videoFacts,
  type FilterableVideo,
  type VideoFacts,
  type VideoSortKey,
} from '@/lib/videoFilters';

/**
 * Search / filter / sort state for a list of videos, mirrored into the address
 * bar (replaceState) so a filtered view can be shared. The page canonical is
 * unchanged, so no new URLs reach Google.
 *
 * `ordered` is EVERY video in display order with a `shown` flag. Pages keep
 * rendering all cards and only hide the rest, because "Load more" is a button
 * Googlebot never clicks — dropping cards from the HTML would orphan their
 * watch pages.
 */
export function useVideoFilters<V extends FilterableVideo>(
  videos: V[],
  builderNames: string[],
  opts: { pageSize: number; withDuration: boolean }
) {
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('All');
  const [builder, setBuilder] = useState('All');
  const [area, setArea] = useState('All');
  const [year, setYear] = useState('All');
  const [sort, setSort] = useState<VideoSortKey>('newest');
  const [visibleCount, setVisibleCount] = useState(opts.pageSize);
  const [urlReady, setUrlReady] = useState(false);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const get = (k: string) => sp.get(k) || '';
    if (get('q')) setQuery(get('q'));
    if (get('topic')) setTopic(get('topic'));
    if (get('builder')) setBuilder(get('builder'));
    if (get('area')) setArea(get('area'));
    if (get('year')) setYear(get('year'));
    const s = get('sort');
    if (VIDEO_SORTS.some((o) => o.value === s)) setSort(s as VideoSortKey);
    setUrlReady(true);
  }, []);

  useEffect(() => {
    if (!urlReady) return;
    const sp = new URLSearchParams();
    if (query.trim()) sp.set('q', query.trim());
    if (topic !== 'All') sp.set('topic', topic);
    if (builder !== 'All') sp.set('builder', builder);
    if (area !== 'All') sp.set('area', area);
    if (year !== 'All') sp.set('year', year);
    if (sort !== 'newest') sp.set('sort', sort);
    const qs = sp.toString();
    const next = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.history.replaceState(window.history.state, '', next);
    }
  }, [urlReady, query, topic, builder, area, year, sort]);

  // A new search starts again from the first page of results.
  useEffect(() => {
    setVisibleCount(opts.pageSize);
  }, [query, topic, builder, area, year, sort, opts.pageSize]);

  const matchers = useMemo(() => builderMatchers(builderNames), [builderNames]);
  const facts = useMemo(() => videos.map((v, i) => videoFacts(v, i, matchers)), [videos, matchers]);

  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))];
  const options = {
    topic: TOPICS.filter((t) => facts.some((f) => f.topic === t)),
    builder: uniq(facts.flatMap((f) => f.builders)).sort((a, b) => a.localeCompare(b)),
    area: VIDEO_AREAS.filter((a) => facts.some((f) => f.areas.includes(a))),
    year: uniq(facts.map((f) => f.year)).sort().reverse(),
  };

  const matches = (f: VideoFacts<V>) =>
    matchesVideoQuery(f, query) &&
    (topic === 'All' || f.topic === topic) &&
    (builder === 'All' || f.builders.includes(builder)) &&
    (area === 'All' || f.areas.includes(area)) &&
    (year === 'All' || f.year === year);

  const sorted = sortVideoFacts(facts, opts.withDuration ? sort : sort === 'longest' || sort === 'shortest' ? 'newest' : sort);
  // Videos with the search words in the title come before ones that only
  // mention them in the description; the chosen sort applies within each group.
  const matched = [
    ...sorted.filter((f) => matches(f) && matchesVideoTitle(f, query)),
    ...sorted.filter((f) => matches(f) && !matchesVideoTitle(f, query)),
  ];
  const shownIds = new Set(matched.slice(0, visibleCount).map((f) => f.video.id));
  // Matches first (in sort order), then everything else, hidden.
  const ordered = [...matched, ...sorted.filter((f) => !matches(f))].map((f) => ({
    video: f.video,
    shown: shownIds.has(f.video.id),
  }));

  const active: Array<{ label: string; clear: () => void }> = [
    ...(query.trim() ? [{ label: `“${query.trim()}”`, clear: () => setQuery('') }] : []),
    ...(topic !== 'All' ? [{ label: topic, clear: () => setTopic('All') }] : []),
    ...(builder !== 'All' ? [{ label: builder, clear: () => setBuilder('All') }] : []),
    ...(area !== 'All' ? [{ label: area, clear: () => setArea('All') }] : []),
    ...(year !== 'All' ? [{ label: year, clear: () => setYear('All') }] : []),
  ];

  return {
    state: { query, topic, builder, area, year, sort },
    set: { setQuery, setTopic, setBuilder, setArea, setYear, setSort },
    options,
    ordered,
    matchedCount: matched.length,
    total: videos.length,
    hasMore: visibleCount < matched.length,
    loadMore: () => setVisibleCount((n) => n + opts.pageSize),
    active,
    clearAll: () => {
      setQuery('');
      setTopic('All');
      setBuilder('All');
      setArea('All');
      setYear('All');
    },
  };
}

type Filters = ReturnType<typeof useVideoFilters>;

const selectCls =
  'w-full bg-brand-primary/20 border border-brand-light/30 text-white rounded-lg p-3 outline-none focus:border-brand-accent text-sm font-semibold transition-colors';
const optionCls = 'bg-brand-dark text-white';

function Select({
  label,
  value,
  onChange,
  allLabel,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  allLabel: string;
  options: readonly string[];
}) {
  return (
    <div>
      <label className="block text-xs font-bold text-brand-accent uppercase tracking-widest mb-2">{label}</label>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={selectCls} aria-label={label}>
        <option value="All" className={optionCls}>{allLabel}</option>
        {options.map((o) => (
          <option key={o} value={o} className={optionCls}>{o}</option>
        ))}
      </select>
    </div>
  );
}

export default function VideoFilterBar({
  filters,
  noun,
  withDuration,
}: {
  filters: Filters;
  /** "videos" or "shorts" — used in the placeholder and the result count. */
  noun: string;
  withDuration: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { state, set, options, active } = filters;
  const filterCount = active.filter((a) => !a.label.startsWith('“')).length;
  const sorts = VIDEO_SORTS.filter((s) => withDuration || (s.value !== 'longest' && s.value !== 'shortest'));
  const searchId = `${noun}-search`;

  return (
    <section className="bg-brand-dark border border-brand-light/20 rounded-2xl shadow-lg p-4 md:p-6 mb-8">
      <div className="flex flex-col md:flex-row gap-3 md:items-end">
        <div className="flex-1">
          <label htmlFor={searchId} className="block text-xs font-bold text-brand-accent uppercase tracking-widest mb-2">
            Search {noun}
          </label>
          <div className="relative">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-brand-pale/60 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z" />
            </svg>
            <input
              id={searchId}
              type="search"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              value={state.query}
              onChange={(e) => set.setQuery(e.target.value)}
              placeholder="Project, builder or place — e.g. Godrej, Sector 150, studio"
              className="w-full bg-brand-primary/20 border border-brand-light/30 text-white placeholder:text-brand-pale/50 rounded-lg py-3 pl-10 pr-10 outline-none focus:border-brand-accent text-sm font-semibold transition-colors [&::-webkit-search-cancel-button]:hidden"
            />
            {state.query && (
              <button
                type="button"
                onClick={() => set.setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-brand-pale/70 hover:text-white"
                aria-label="Clear search"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        </div>
        <div className="flex gap-3 md:w-56">
          <div className="flex-1">
            <label htmlFor={`${noun}-sort`} className="block text-xs font-bold text-brand-accent uppercase tracking-widest mb-2">
              Sort by
            </label>
            <select
              id={`${noun}-sort`}
              value={state.sort}
              onChange={(e) => set.setSort(e.target.value as VideoSortKey)}
              className={selectCls}
            >
              {sorts.map((o) => (
                <option key={o.value} value={o.value} className={optionCls}>{o.label}</option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls={`${noun}-filters`}
            className="md:hidden self-end h-[46px] px-4 rounded-lg border border-brand-accent text-brand-accent text-sm font-bold whitespace-nowrap"
          >
            Filters{filterCount ? ` (${filterCount})` : ''}
          </button>
        </div>
      </div>

      <div id={`${noun}-filters`} className={`${open ? 'grid' : 'hidden'} md:grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mt-4`}>
        <Select label="Topic" value={state.topic} onChange={set.setTopic} allLabel="All topics" options={options.topic} />
        <Select label="Builder" value={state.builder} onChange={set.setBuilder} allLabel="All builders" options={options.builder} />
        <Select label="Area" value={state.area} onChange={set.setArea} allLabel="All areas" options={options.area} />
        <Select label="Year" value={state.year} onChange={set.setYear} allLabel="Any year" options={options.year} />
      </div>

      {active.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 mt-4">
          {active.map((f) => (
            <button
              key={f.label}
              type="button"
              onClick={f.clear}
              className="inline-flex items-center gap-1.5 bg-brand-accent/15 border border-brand-accent/40 text-brand-pale text-xs font-semibold rounded-full px-3 py-1.5 hover:bg-brand-accent/25"
              aria-label={`Remove filter ${f.label}`}
            >
              {f.label}
              <span aria-hidden="true">×</span>
            </button>
          ))}
          <button type="button" onClick={filters.clearAll} className="text-xs font-bold text-brand-accent underline underline-offset-4 ml-1">
            Clear all
          </button>
        </div>
      )}

      <p className="text-brand-pale/70 text-xs mt-4" aria-live="polite">
        Showing {filters.matchedCount} of {filters.total} {noun}
      </p>
    </section>
  );
}
