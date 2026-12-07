"use client";

import { useState, useMemo, useEffect } from 'react';
import Image from 'next/image';
import { decodeHtml } from '@/lib/decodeHtml';
import { sortByLaunchDate, launchLabel, rawLaunchDate } from '@/lib/launchDate';
import { partitionPreLaunch, expectedLaunchLine, projectStatus, STATUS_LABELS } from '@/lib/prelaunch';
import PropertyCard from '@/components/PropertyCard';
import { WPProperty, getFeaturedImage, getCardData } from '@/lib/wordpress';
import {
  AREAS,
  CONFIG_ORDER,
  KINDS,
  NOT_ANNOUNCED,
  READY,
  SORTS,
  STARTED,
  matchesQuery,
  projectFacts,
  sortFacts,
  type ProjectFacts,
  type SortKey,
} from '@/lib/projectFilters';
import Link from 'next/link';
import StaggerContainer from '@/components/animations/StaggerContainer';
import StaggerItem from '@/components/animations/StaggerItem';
import WhatsAppIcon from '@/components/icons/WhatsAppIcon';
import { waProjectLink, waTracking } from '@/lib/whatsapp';


interface Props {
  properties: WPProperty[];
}

// Cards carry exactly three flags: PRE-LAUNCH, UNDER CONSTRUCTION, READY TO
// MOVE. Pre-launch is not offered as a filter here because those projects are
// held out of this grid entirely and shown in their own band below, so a chip
// for them would filter an empty set. "New Launch" is gone: it matched any
// possession text containing a recent year, which overlapped Under Construction
// and no longer corresponds to any badge.
const STATUS_CHIPS = ['All', 'Under Construction', 'Ready to Move'] as const;

const selectCls =
  'w-full bg-brand-primary/20 border border-brand-light/30 text-white rounded-lg p-3 outline-none focus:border-brand-accent text-sm font-semibold transition-colors';
const optionCls = 'bg-brand-dark text-white';
function FilterSelect({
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
          <option key={o} value={o} className={optionCls}>
            {/^\d{4}$/.test(o) ? `By ${o}` : o}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function PropertiesClient({ properties }: Props) {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Newest launch first. Sorted once, ahead of filtering, so every filter and
  // status chip keeps this order rather than each needing to re-sort.
  const orderedProperties = useMemo(
    () => sortByLaunchDate(properties, rawLaunchDate),
    [properties]
  );

  // Pre-launch projects are held out of the main listing entirely — they have
  // no registration, no launch date and no quotable price, so they would only
  // dilute an order built on exactly those things.
  const { registered, preLaunch } = useMemo(
    () => partitionPreLaunch(orderedProperties),
    [orderedProperties]
  );

  // ---- Search, filters and sort ------------------------------------------
  // All derived from WordPress data (see lib/projectFilters). State is mirrored
  // into the address bar with replaceState so a filtered view can be shared;
  // the page's canonical stays /properties, so no new URLs reach Google.
  const [query, setQuery] = useState('');
  const [area, setArea] = useState('All');
  const [sector, setSector] = useState('All');
  const [builder, setBuilder] = useState('All');
  const [kind, setKind] = useState('All');
  const [config, setConfig] = useState('All');
  const [possession, setPossession] = useState('All');
  const [status, setStatus] = useState('All');
  const [sort, setSort] = useState<SortKey>('launch');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [urlReady, setUrlReady] = useState(false);

  // Read ?q=…&area=… once on load. Done in an effect (not useSearchParams) so
  // the page stays statically rendered for crawlers and first paint.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const get = (k: string) => sp.get(k) || '';
    if (get('q')) setQuery(get('q'));
    if (get('area')) setArea(get('area'));
    if (get('sector')) setSector(get('sector'));
    if (get('builder')) setBuilder(get('builder'));
    if (get('type')) setKind(get('type'));
    if (get('bhk')) setConfig(get('bhk'));
    if (get('possession')) setPossession(get('possession'));
    if (get('status')) setStatus(get('status'));
    const s = get('sort');
    if (SORTS.some((o) => o.value === s)) setSort(s as SortKey);
    setUrlReady(true);
  }, []);

  useEffect(() => {
    if (!urlReady) return;
    const sp = new URLSearchParams();
    if (query.trim()) sp.set('q', query.trim());
    if (area !== 'All') sp.set('area', area);
    if (sector !== 'All') sp.set('sector', sector);
    if (builder !== 'All') sp.set('builder', builder);
    if (kind !== 'All') sp.set('type', kind);
    if (config !== 'All') sp.set('bhk', config);
    if (possession !== 'All') sp.set('possession', possession);
    if (status !== 'All') sp.set('status', status);
    if (sort !== 'launch') sp.set('sort', sort);
    const qs = sp.toString();
    const next = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.history.replaceState(window.history.state, '', next);
    }
  }, [urlReady, query, area, sector, builder, kind, config, possession, status, sort]);

  const registeredFacts = useMemo(() => registered.map(projectFacts), [registered]);
  const preLaunchFacts = useMemo(() => preLaunch.map(projectFacts), [preLaunch]);
  const allFacts = useMemo(() => [...registeredFacts, ...preLaunchFacts], [registeredFacts, preLaunchFacts]);

  // Options come from the projects actually listed, so a new builder or sector
  // appears here the moment it is published.
  const uniqueSorted = (values: string[]) =>
    [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const areaOptions = AREAS.filter((a) => allFacts.some((f) => f.area === a));
  const sectorOptions = uniqueSorted(
    allFacts.filter((f) => area === 'All' || f.area === area).map((f) => f.sector)
  );
  const builderOptions = uniqueSorted(allFacts.map((f) => f.builder));
  const kindOptions = KINDS.filter((k) => allFacts.some((f) => f.kinds.includes(k)));
  const configOptions = CONFIG_ORDER.filter((c) => allFacts.some((f) => f.configs.includes(c)));
  const possessionOptions = [
    ...(allFacts.some((f) => f.possession === READY) ? [READY] : []),
    ...(allFacts.some((f) => f.possession === STARTED) ? [STARTED] : []),
    ...uniqueSorted(allFacts.map((f) => f.possession).filter((p) => /^\d{4}$/.test(p))),
    ...(allFacts.some((f) => f.possession === NOT_ANNOUNCED) ? [NOT_ANNOUNCED] : []),
  ];

  // Everything except the status chips, which are counted separately.
  const matchesBase = (f: ProjectFacts) => {
    if (!matchesQuery(f, query)) return false;
    if (area !== 'All' && f.area !== area) return false;
    if (sector !== 'All' && f.sector !== sector) return false;
    if (builder !== 'All' && f.builder !== builder) return false;
    if (kind !== 'All' && !f.kinds.includes(kind)) return false;
    if (config !== 'All' && !f.configs.includes(config)) return false;
    if (possession !== 'All' && f.possession !== possession) return false;
    return true;
  };

  // Mirrors the card badge exactly: pre-launch is already excluded from this
  // grid, so a project is either delivered or still being built.
  const matchesStatus = (project: WPProperty, statusKey: string) => {
    const s = projectStatus(project);
    if (statusKey === 'ready to move') return s === 'ready-to-move';
    if (statusKey === 'under construction') return s === 'under-construction';
    return true;
  };

  const baseFacts = registeredFacts.filter(matchesBase);
  const filteredProjects = sortFacts(
    baseFacts.filter((f) => status === 'All' || matchesStatus(f.project, status.toLowerCase())),
    sort
  ).map((f) => f.project);

  // Pre-launch obeys search and filters, but not the status chips — "Ready to
  // Move" and "Under Construction" describe registered construction stages, so
  // an unregistered project cannot honestly answer them.
  const filteredPreLaunch =
    status === 'All' ? sortFacts(preLaunchFacts.filter(matchesBase), sort).map((f) => f.project) : [];

  const chipCount = (chip: string) => {
    if (chip === 'All') return baseFacts.length;
    return baseFacts.filter((f) => matchesStatus(f.project, chip.toLowerCase())).length;
  };

  const activeFilters: Array<{ label: string; clear: () => void }> = [
    ...(query.trim() ? [{ label: `“${query.trim()}”`, clear: () => setQuery('') }] : []),
    ...(area !== 'All' ? [{ label: area, clear: () => { setArea('All'); setSector('All'); } }] : []),
    ...(sector !== 'All' ? [{ label: sector, clear: () => setSector('All') }] : []),
    ...(builder !== 'All' ? [{ label: builder, clear: () => setBuilder('All') }] : []),
    ...(kind !== 'All' ? [{ label: kind, clear: () => setKind('All') }] : []),
    ...(config !== 'All' ? [{ label: config, clear: () => setConfig('All') }] : []),
    ...(possession !== 'All'
      ? [{ label: /^\d{4}$/.test(possession) ? `Possession ${possession}` : possession, clear: () => setPossession('All') }]
      : []),
  ];
  const filterCount = activeFilters.filter((f) => !f.label.startsWith('“')).length;

  const clearAll = () => {
    setQuery('');
    setArea('All');
    setSector('All');
    setBuilder('All');
    setKind('All');
    setConfig('All');
    setPossession('All');
    setStatus('All');
  };

  const listKey = [query, area, sector, builder, kind, config, possession, status, sort].join('|');

  return (
    <div className="min-h-screen bg-brand-pale flex flex-col">
      {/* Page Header */}
      <section className="bg-brand-dark pt-28 pb-16 px-4 sm:px-6 lg:px-8 text-center relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: `
              linear-gradient(rgba(212, 169, 106, 0.15) 1px, transparent 1px),
              linear-gradient(90deg, rgba(212, 169, 106, 0.15) 1px, transparent 1px)
            `,
            backgroundSize: '40px 40px'
          }}
        ></div>
        <StaggerContainer className="relative z-10 max-w-4xl mx-auto" delayChildren={0.1} staggerChildren={0.15}>
          <StaggerItem>
            <h1 className="heading-playfair text-4xl md:text-5xl text-brand-accent mb-4 font-bold">
              Discover Premium Projects
            </h1>
          </StaggerItem>
          <StaggerItem>
            <p className="text-brand-pale/80 text-base md:text-lg max-w-2xl mx-auto font-light leading-relaxed">
              Handpicked residential and commercial properties in Noida with high ROI potential, verified reviews, and premium layouts.
            </p>
          </StaggerItem>
        </StaggerContainer>
      </section>

      {/* Search + filters — shown on every screen size. On phones the
          filter selects fold away behind a "Filters" button; search and sort
          stay visible. */}
      <section className="bg-brand-dark border-y border-brand-light/20 py-5 md:py-8 px-4 sm:px-6 lg:px-8 shadow-lg z-10 relative -mt-6 mx-4 md:mx-8 rounded-2xl max-w-7xl lg:mx-auto lg:w-[calc(100%-4rem)] w-auto">
        <div className="flex flex-col md:flex-row gap-3 md:items-end">
          <div className="flex-1">
            <label htmlFor="project-search" className="block text-xs font-bold text-brand-accent uppercase tracking-widest mb-2">
              Search projects
            </label>
            <div className="relative">
              <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-brand-pale/60 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z" />
              </svg>
              <input
                id="project-search"
                type="search"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Project, builder, sector or BHK — e.g. Godrej, Sector 150, 3 BHK"
                className="w-full bg-brand-primary/20 border border-brand-light/30 text-white placeholder:text-brand-pale/50 rounded-lg py-3 pl-10 pr-10 outline-none focus:border-brand-accent text-sm font-semibold transition-colors [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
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

          <div className="flex gap-3 md:w-64">
            <div className="flex-1">
              <label htmlFor="project-sort" className="block text-xs font-bold text-brand-accent uppercase tracking-widest mb-2">
                Sort by
              </label>
              <select
                id="project-sort"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                className={selectCls}
              >
                {SORTS.map((o) => (
                  <option key={o.value} value={o.value} className={optionCls}>{o.label}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              aria-expanded={filtersOpen}
              aria-controls="project-filters"
              className="md:hidden self-end h-[46px] px-4 rounded-lg border border-brand-accent text-brand-accent text-sm font-bold whitespace-nowrap"
            >
              Filters{filterCount ? ` (${filterCount})` : ''}
            </button>
          </div>
        </div>

        <div
          id="project-filters"
          className={`${filtersOpen ? 'grid' : 'hidden'} md:grid grid-cols-2 lg:grid-cols-6 gap-3 md:gap-4 mt-4`}
        >
          <FilterSelect
            label="Area"
            value={area}
            onChange={(v) => { setArea(v); setSector('All'); }}
            allLabel="All areas"
            options={areaOptions}
          />
          <FilterSelect label="Sector" value={sector} onChange={setSector} allLabel="All sectors" options={sectorOptions} />
          <FilterSelect label="Builder" value={builder} onChange={setBuilder} allLabel="All builders" options={builderOptions} />
          <FilterSelect label="Type" value={kind} onChange={setKind} allLabel="All types" options={kindOptions} />
          <FilterSelect label="BHK" value={config} onChange={setConfig} allLabel="Any BHK" options={configOptions} />
          <FilterSelect label="Possession" value={possession} onChange={setPossession} allLabel="Any time" options={possessionOptions} />
        </div>

        {activeFilters.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mt-4">
            {activeFilters.map((f) => (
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
            <button type="button" onClick={clearAll} className="text-xs font-bold text-brand-accent underline underline-offset-4 ml-1">
              Clear all
            </button>
          </div>
        )}
      </section>

      {/* Results & Grid Toggle */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex-grow w-full text-brand-ink">
        {/* Status quick-filter chips */}
        <div className="flex flex-wrap gap-2 mb-6">
          {STATUS_CHIPS.map((chip) => (
            <button
              key={chip}
              onClick={() => setStatus(chip)}
              className={`px-4 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                status === chip
                  ? 'bg-brand-dark text-white border-brand-dark'
                  : 'bg-white text-brand-ink border-brand-light/20 hover:border-brand-primary'
              }`}
            >
              {chip} ({chipCount(chip)})
            </button>
          ))}
        </div>

        <div className="flex justify-between items-center mb-8 border-b border-brand-light/20 pb-4">
          <div className="font-semibold text-sm">
            Showing {filteredProjects.length} of {registered.length} projects
          </div>
          <div className="flex bg-white rounded-lg border border-brand-light/10 p-1 shadow-sm">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-2 rounded transition-colors ${viewMode === 'grid' ? 'bg-brand-pale text-brand-primary shadow-sm' : 'text-brand-light hover:text-brand-primary'}`}
              aria-label="Grid View"
            >
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M4 4h6v6H4V4zm10 0h6v6h-6V4zM4 14h6v6H4v-6zm10 0h6v6h-6v-6z"/></svg>
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-2 rounded transition-colors ${viewMode === 'list' ? 'bg-brand-pale text-brand-primary shadow-sm' : 'text-brand-light hover:text-brand-primary'}`}
              aria-label="List View"
            >
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M4 6h16v2H4V6zm0 5h16v2H4v-2zm0 5h16v2H4v-2z"/></svg>
            </button>
          </div>
        </div>

        {/* Projects Render */}
        {filteredProjects.length > 0 ? (
          <StaggerContainer
            key={`${listKey}-${viewMode}-${filteredProjects.length}`}
            className={`grid gap-8 ${viewMode === 'grid' ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1'}`}
          >
            {filteredProjects.map((project, cardIndex) => {
              const card = getCardData(project);
              const imgUrl = getFeaturedImage(project);

              if (viewMode === 'list') {
                return (
                  <StaggerItem key={project.id} yOffset={20}>
                    <div className="flex flex-col md:flex-row bg-white rounded-xl overflow-hidden shadow-sm border border-brand-pale hover:shadow-xl transition-all">
                      {/* Left: Image (16:9 equivalent) */}
                      <div className="md:w-1/3 relative h-56 md:h-auto overflow-hidden bg-brand-pale">
                        <Image
                          src={imgUrl}
                          alt={decodeHtml(project.title.rendered)}
                          fill
                          sizes="(max-width: 768px) 100vw, 33vw"
                          className="object-cover transition-transform duration-700 hover:scale-105"
                        />
                        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 max-w-[85%]">
                          <span className="bg-[#0B3038] text-white px-2.5 py-1 rounded text-[10px] font-bold tracking-wide shadow-md uppercase">
                            {card.type}
                          </span>
                          {card.reraNumber && (
                            <span className="bg-[#0B3038] text-white px-2.5 py-1 rounded text-[10px] font-bold tracking-wide shadow-md uppercase">
                              RERA ✓
                            </span>
                          )}
                        </div>
                        {card.videoId && (
                          <a
                            href={`https://www.youtube.com/watch?v=${card.videoId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="absolute bottom-3 right-3 bg-red-600/90 hover:bg-red-600 text-white px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wide shadow-md flex items-center gap-1 transition-colors"
                          >
                            ▶ {String(project.acf?.video_review_text || "").trim() ? "Video Review" : "Walkthrough"}
                          </a>
                        )}
                      </div>
                      {/* Right: Info */}
                      <div className="md:w-2/3 p-6 flex flex-col justify-between">
                        <div>
                          <div className="flex justify-between items-start mb-2 gap-4">
                            <div>
                              <p className="text-[11px] text-brand-primary font-bold uppercase tracking-wider mb-1 leading-none">{card.developer}</p>
                              <h3 className="text-xl font-bold heading-playfair text-brand-ink">{decodeHtml(project.title.rendered)}</h3>
                            </div>
                            <div className="text-lg font-bold text-brand-accent text-right whitespace-nowrap">{card.price}</div>
                          </div>

                          <div className="flex items-center text-brand-dark/70 mb-4 text-xs font-light">
                            <svg className="w-4 h-4 mr-1 text-brand-light flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                            </svg>
                            {card.location}
                          </div>

                          {launchLabel(rawLaunchDate(project)) && (
                            <div className="flex items-center text-brand-dark/60 mb-4 text-[11px]">
                              <svg className="w-3.5 h-3.5 mr-1 text-brand-light flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                              </svg>
                              {launchLabel(rawLaunchDate(project))}
                            </div>
                          )}

                          <div className="flex flex-wrap gap-1.5 mb-6">
                            {card.bhk.map((item, index) => (
                              <span key={index} className="bg-brand-pale text-brand-primary text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">
                                {item}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex gap-3 border-t border-brand-pale pt-4">
                          <Link
                            href={`/properties/${project.slug}`}
                            className="flex-[1.4] bg-brand-dark text-white text-center text-xs py-2.5 flex items-center justify-center hover:bg-brand-primary transition-colors rounded font-bold shadow-sm"
                          >
                            View Details
                          </Link>
                          <a
                            href={waProjectLink(decodeHtml(project.title.rendered))}
                            {...waTracking("project_cta", decodeHtml(project.title.rendered))}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 bg-[#25D366] hover:bg-[#1ebd59] text-white text-center text-xs py-2.5 flex items-center justify-center gap-1.5 hover:!text-white transition-colors rounded font-bold shadow-sm"
                          >
                            <WhatsAppIcon className="w-4 h-4" />
                            WhatsApp
                          </a>
                          <a
                            href="tel:+918076178189"
                            className="flex-1 bg-brand-pale text-brand-primary text-center text-xs py-2.5 flex items-center justify-center hover:bg-brand-light/10 transition-colors rounded font-bold shadow-sm border border-brand-light/20"
                          >
                            Call
                          </a>
                        </div>
                      </div>
                    </div>
                  </StaggerItem>
                );
              }

              return (
                <StaggerItem key={project.id} yOffset={20}>
                  <PropertyCard
                    id={project.slug}
                    title={decodeHtml(project.title.rendered)}
                    developer={card.developer}
                  isWalkthrough={card.isWalkthrough}
                    location={card.location}
                    price={card.price}
                    type={card.type}
                    imageUrl={imgUrl}
                    priority={cardIndex < 3}
                    bhk={card.bhk}
                    videoId={card.videoId}
                    reraNumber={card.reraNumber}
                    possessionDate={card.possessionDate}
                    launchLine={launchLabel(rawLaunchDate(project))}
                    statusLabel={STATUS_LABELS[projectStatus(project)]}
                  />
                </StaggerItem>
              );
            })}
          </StaggerContainer>
        ) : (
          <div className="text-center py-20 text-brand-ink/60">
            <p className="text-lg mb-4">No projects match your search. Try fewer words or remove a filter.</p>
            {(activeFilters.length > 0 || status !== 'All') && (
              <button type="button" onClick={clearAll} className="btn-primary px-6 py-2.5 rounded text-sm">
                Clear all filters
              </button>
            )}
          </div>
        )}

        {/* Pre-Launch — projects an editor has flagged that carry no RERA
            registration yet. Kept below the main listing deliberately: the
            registered inventory is the primary offer. A project leaves this
            section automatically the moment a RERA number is entered. */}
        {filteredPreLaunch.length > 0 && (
          <section className="mt-20 pt-12 border-t border-brand-light/20">
            <div className="mb-8">
              <div className="flex flex-wrap items-center gap-3 mb-2">
                <h2 className="heading-playfair text-2xl md:text-3xl font-bold text-brand-ink">
                  Pre-Launch Projects
                </h2>
                <span className="bg-[#0B3038] text-white px-2.5 py-1 rounded text-[10px] font-bold tracking-wide shadow-md uppercase">
                  {filteredPreLaunch.length} Tracking
                </span>
              </div>
              <p className="text-sm text-brand-dark/70 max-w-3xl leading-relaxed">
                Projects we are tracking ahead of their formal launch. These are not yet
                registered with UP RERA, so pricing, layouts and timelines are indicative
                and subject to change. Register your interest and we will share verified
                details the moment registration comes through.
              </p>
            </div>

            <StaggerContainer
              key={`prelaunch-${listKey}-${filteredPreLaunch.length}`}
              className="grid gap-8 grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
            >
              {filteredPreLaunch.map((project) => {
                const card = getCardData(project);
                return (
                  <StaggerItem key={project.id} yOffset={20}>
                    <PropertyCard
                      id={project.slug}
                      title={decodeHtml(project.title.rendered)}
                      developer={card.developer}
                      isWalkthrough={card.isWalkthrough}
                      location={card.location}
                      price={card.price}
                      type={card.type}
                      imageUrl={getFeaturedImage(project)}
                      bhk={card.bhk}
                      videoId={card.videoId}
                      launchLine={expectedLaunchLine(project)}
                      statusLabel={STATUS_LABELS['pre-launch']}
                      preLaunch
                    />
                  </StaggerItem>
                );
              })}
            </StaggerContainer>
          </section>
        )}
      </div>
    </div>
  );
}
