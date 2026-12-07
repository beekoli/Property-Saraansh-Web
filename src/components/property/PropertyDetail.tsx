"use client";

/**
 * Property Saraansh — property detail UI (approved v2 design, balanced gold)
 * Desktop: sticky lead form in right sidebar. Mobile: 2-button bottom bar.
 * Client component (renders to HTML on the server too — SEO-safe).
 */

import { useEffect, useMemo, useState, type ReactNode, type FormEvent } from "react";
import Image from "next/image";
import { createPortal } from "react-dom";
import type { Img, Property } from "@/lib/property";
import type { WPBuilderTerm } from "@/lib/wordpress";
import VideoReviewCard from './VideoReviewCard';
import type { PropertyVideoCta } from '@/lib/propertyVideoCta';
import WhatsAppIcon from "@/components/icons/WhatsAppIcon";
import { waLink, waProjectLink, waTracking } from "@/lib/whatsapp";
import { WhatsAppPageContext } from "@/components/whatsapp/WhatsAppContext";
import { LeadHoneypot, useLeadGuard } from "@/components/LeadGuard";
import { trackLeadSubmitted } from "@/lib/leadTracking";
import { trackAdsConversion } from "@/lib/googleAds";

const GOLD = "linear-gradient(115deg,#b8913c 0%,#d9b25e 55%,#c9a24b 100%)";
const BRAND_GREEN = "#0B3038"; // site header button + footer color
const PHONE = process.env.NEXT_PUBLIC_PHONE || "+918076178189"; // calls only — WhatsApp uses its own number

const CAT_LABELS: Record<string, string> = {
  metro: "🚇 Metro & Transit", airport: "✈️ Airport & Roads", school: "🏫 Schools",
  hospital: "🏥 Hospitals", retail: "🛍️ Retail & Leisure", employment: "🏭 Employment Hubs", other: "✨ Other",
};

const FACT_ICONS: Record<string, string> = {
  "Total Land": "📐", "Towers": "🏙️", "Total Units": "🏢", "Total Floors": "🏗️",
  "Units / Floor": "🚪", "Lifts / Floor": "🛗", "Configuration": "🛏️",
  "RERA Received": "🚀", "Possession": "🔑", "RERA No.": "✅", "Base Price": "💰",
};

const SECTIONS = [
  ["overview", "Overview"], ["video-review", "Video Review"], ["highlights", "Highlights"],
  ["layout", "Layout"], ["floor-plans", "Floor Plans"], ["amenities", "Amenities"],
  ["price", "Price"], ["payment", "Payment Plan"], ["location", "Location"],
  ["gallery", "Gallery"], ["status", "Possession & Construction"], ["builder", "Builder"],
] as const;

function SectionHead({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="mb-5">
      <div className="text-[11.5px] font-extrabold tracking-[2.5px] uppercase text-[#8a6a1e]">{eyebrow}</div>
      <h2 className="relative mt-1 pb-2.5 text-[23px] font-bold text-[#0f2137]">
        {title}
        <span className="absolute bottom-0 left-0 h-[3.5px] w-16 rounded" style={{ background: GOLD }} />
      </h2>
    </div>
  );
}

function GoldBtn({ href, children, onClick }: { href?: string; children: ReactNode; onClick?: () => void }) {
  const cls = "inline-block rounded-[10px] px-6 py-3 text-sm font-extrabold text-white shadow-[0_2px_10px_rgba(11,48,56,.35)] transition hover:brightness-125";
  return href
    ? <a href={href} className={cls} style={{ background: BRAND_GREEN }} target={href.startsWith("http") ? "_blank" : undefined} rel="noopener">{children}</a>
    : <button onClick={onClick} className={cls} style={{ background: BRAND_GREEN }}>{children}</button>;
}

const inputCls = "mb-2.5 w-full rounded-lg border border-[#e8ecf1] bg-[#fbfcfe] px-3 py-2.5 text-sm outline-none focus:border-[#c9a24b]";

/**
 * Project lead form. A submit saves the lead through /api/leads (Sheet, CRM,
 * email) and, once it has reached at least one of them, sends the
 * ps_lead_submitted dataLayer event and the page's Google Ads lead conversion.
 * It then opens WhatsApp pre-filled, as before, plus the brochure if there is one.
 * The save is not awaited: browsers only allow window.open inside the click,
 * and this tab stays open, so the request still completes.
 */
function PropertyLeadForm({ p, wa, showContactLinks = false }: { p: Property; wa: string; showContactLinks?: boolean }) {
  const { guardFields, honeypotRef } = useLeadGuard();
  const [sent, setSent] = useState(false);

  function submitLead(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get("name") || "").trim();
    const phone = String(fd.get("phone") || "").trim();
    const buyerType = String(fd.get("buyer_type") || "");

    fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        source: "Property Page Form",
        name,
        phone,
        project: p.title,
        type: buyerType,
        message: `Asked for the brochure & price list on the ${p.title} page`,
        ...guardFields(),
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (trackLeadSubmitted(data, "property_form")) trackAdsConversion("lead", p.slug);
      })
      .catch(() => {});

    setSent(true);
    const msg = `Hi, I am ${name} (${phone})${buyerType ? ", " + buyerType : ""}. I am interested in ${p.title}. Please share the brochure & price list.`;
    window.open(waLink(msg), "_blank");
    if (p.brochurePdf) window.open(p.brochurePdf, "_blank");
  }

  return (
    <form onSubmit={submitLead} className="relative rounded-2xl border border-[#e8ecf1] bg-white p-5 shadow-sm">
      <LeadHoneypot inputRef={honeypotRef} />
      <h3 className="text-[16.5px] font-bold text-[#0f2137]">Interested in this project?</h3>
      <p className="mb-3.5 mt-1 text-xs text-[#66788c]">Get price list, payment plan & site visit — free, no spam.</p>
      <input name="name" required placeholder="Your Name" autoComplete="name" className={inputCls} />
      <input name="phone" required type="tel" pattern="[0-9+ ]{10,15}" placeholder="Phone Number" autoComplete="tel" className={inputCls} />
      <select name="buyer_type" defaultValue="" className={inputCls + " text-[#66788c]"}>
        <option value="" disabled>I am a…</option>
        <option>Home Buyer</option>
        <option>Investor</option>
        <option>NRI Buyer</option>
      </select>
      <button type="submit" disabled={sent} className="mt-1 w-full rounded-[10px] py-3 text-sm font-extrabold text-white shadow-[0_2px_10px_rgba(11,48,56,.35)] transition hover:brightness-125 disabled:opacity-80" style={{ background: BRAND_GREEN }}>
        {sent ? "✓ Request sent" : "Get Brochure & Price List"}
      </button>
      {showContactLinks && (
        <>
          <a href={wa} target="_blank" rel="noopener" {...waTracking("project_cta", p.title)} className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#25D366] py-3 text-center text-[13.5px] font-extrabold text-white transition hover:bg-[#1ebd59]"><WhatsAppIcon className="h-4 w-4" /> Get Details on WhatsApp</a>
          <a href={`tel:${PHONE}`} className="mt-2.5 block w-full rounded-[10px] border-[1.5px] border-[#0f2137] py-3 text-center text-[13.5px] font-extrabold text-[#0f2137]">📞 {PHONE.replace("+91", "+91 ")}</a>
        </>
      )}
      <p className="mt-2.5 text-center text-[11px] text-[#66788c]">{sent ? "Thank you. Our expert will call you back shortly." : "Our expert will call you back shortly"}</p>
      {showContactLinks && (
        <a href={wa} target="_blank" rel="noopener" {...waTracking("below_form", p.title)} className="mt-2 block text-center text-[11.5px] font-semibold text-[#128C7E] underline underline-offset-2 hover:text-[#0f6f63]">Or get the brochure instantly on WhatsApp</a>
      )}
    </form>
  );
}

export default function PropertyDetail({
  p,
  builder,
  videoCta = null,
}: {
  p: Property;
  builder?: WPBuilderTerm | null;
  videoCta?: PropertyVideoCta | null;
}) {
  const [fpTab, setFpTab] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [lightbox, setLightbox] = useState<Img | null>(null);

  // Esc closes the expanded image, and the page behind it stops scrolling while it is open.
  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setLightbox(null); };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prevOverflow; };
  }, [lightbox]);
  const [galleryCount, setGalleryCount] = useState(6);

  // The video and the Saraansh Verdict now live on the watch page at
  // /our-videos/<slug>, so a project's review is not split across two indexed
  // URLs. p.youtubeId is still read elsewhere to pair the two pages up.

  // The jump nav must only advertise sections that actually render. Every
  // section below is conditional on its data, but SECTIONS was a fixed list of
  // twelve, so a project with no gallery still showed a Gallery link that
  // scrolled nowhere. These conditions mirror the section guards exactly.
  const sections = useMemo(() => {
    const shown: Record<string, boolean> = {
      overview: true,
      // Same guard as <VideoReviewCard>: it renders nothing without a cta.
      "video-review": Boolean(videoCta),
      highlights: p.highlights.length > 0,
      layout: Boolean(p.masterPlan),
      "floor-plans": p.floorPlans.length > 0,
      amenities: p.amenities.length > 0,
      price: p.priceList.length > 0,
      payment:
        p.paymentSteps.length > 0 || p.paymentMilestones.length > 0 || Boolean(p.eoiNote),
      location: p.locationAdv.length > 0 || Boolean(p.mapEmbedSrc),
      gallery: p.gallery.length > 0,
      status: p.timeline.length > 0 || Boolean(p.constructionUpdatesUrl),
      builder: Boolean(builder),
    };
    return SECTIONS.filter(([id]) => shown[id]);
  }, [p, builder, videoCta]);

  const wa = waProjectLink(p.title);
  const doneCount = p.timeline.filter((t) => t.done).length;
  const progressPct = p.timeline.length > 1 ? ((doneCount - 0.5) / p.timeline.length) * 100 : 10;

  const advByCat: Record<string, Property["locationAdv"]> = {};
  for (const a of p.locationAdv) (advByCat[a.category] = advByCat[a.category] || []).push(a);

  const citySlug = p.city ? p.city.toLowerCase().replace(/\s+/g, "-") : "";
  const typeHref = p.type
    ? (p.type.toLowerCase().includes("commercial") ? "/commercial-properties" : "/residential-properties")
    : "";

  return (
    <div className="bg-[#fafbfc] text-[#1c2733]">
      <WhatsAppPageContext kind="project" title={p.title} />

      {/* ================= HERO ================= */}
      <div className="relative flex h-[420px] items-end overflow-hidden bg-[#1d3550]">
        {p.hero && (
          <Image src={p.hero.url} alt={p.hero.alt} fill priority className="object-cover" sizes="100vw" />
        )}
        {/* dark top scrim — keeps the transparent site header menu readable over bright images */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-44 bg-gradient-to-b from-[rgba(8,18,30,.88)] via-[rgba(8,18,30,.45)] to-transparent" />
        <div className="relative z-10 w-full bg-gradient-to-t from-[rgba(8,18,30,.94)] to-transparent pb-6 pt-24">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-4">
            <div className="min-w-0 flex-1">
              <h1 className="text-[26px] font-bold leading-tight text-white sm:text-[34px]">{p.title}</h1>
              {p.builder && (
                builder?.slug
                  ? <a href={`/builders/${builder.slug}`} className="mt-1 inline-block text-[15px] font-semibold text-[#f0d894] underline decoration-[#f0d894]/40 underline-offset-2 hover:decoration-[#f0d894]">by {p.builder}</a>
                  : <div className="mt-1 text-[15px] font-semibold text-[#f0d894]">by {p.builder}</div>
              )}
              {(p.status || p.rera) && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {p.status && <span className="rounded-2xl px-3.5 py-1 text-xs font-extrabold text-white" style={{ background: GOLD }}>🚀 {p.status}</span>}
                  {p.rera && <span className="rounded-2xl border border-white/20 bg-white/15 px-3.5 py-1 text-xs text-white backdrop-blur">RERA: {p.rera}</span>}
                </div>
              )}
              <div className="mt-2 text-[13px] text-[#b9c8d9] sm:text-sm">📍 {p.address || `${p.sector}, ${p.city}`}</div>
            </div>
            {p.basePrice && (
              <div className="shrink-0 text-left sm:text-right">
                <div
                  className="text-[18px] font-extrabold leading-tight text-white sm:text-[26px]"
                  style={{ textShadow: "0 1px 16px rgba(240,216,148,.55), 0 1px 3px rgba(0,0,0,.5)" }}
                >{p.basePrice}</div>
                {p.priceDisplay && <div className="mt-0.5 text-[11px] text-[#b9c8d9] sm:text-xs">{p.priceDisplay} · {p.configuration}</div>}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ================= JUMP NAV (brand green — marquee on desktop, swipe on mobile) ================= */}
      <div className="ps-marquee sticky top-0 z-40 border-b border-white/10" style={{ background: BRAND_GREEN }}>
        <div className="ps-marquee-viewport mx-auto max-w-6xl px-5">
          <div className="ps-marquee-track flex h-[50px] w-max items-center gap-7">
            {[...sections, ...sections].map(([id, label], i) => {
              const isDup = i >= sections.length;
              return (
                <a
                  key={`${id}-${i}`}
                  href={`#${id}`}
                  aria-hidden={isDup}
                  tabIndex={isDup ? -1 : undefined}
                  className={`whitespace-nowrap text-[13.5px] font-semibold tracking-wide text-white/85 transition hover:text-[#f0d894]${isDup ? " hidden lg:block" : ""}`}
                >
                  {label}
                </a>
              );
            })}
          </div>
        </div>
        <style>{`
          @keyframes ps-marquee { from { transform: translateX(-50%); } to { transform: translateX(0); } }
          /* Mobile / tablet: plain horizontally-swipeable nav (no animation) */
          .ps-marquee-viewport { overflow-x: auto; -ms-overflow-style: none; scrollbar-width: none; }
          .ps-marquee-viewport::-webkit-scrollbar { display: none; }
          .ps-marquee-track { animation: none; }
          /* Desktop only: attention marquee */
          @media (min-width: 1024px) {
            .ps-marquee-viewport {
              overflow-x: hidden;
              -webkit-mask-image: linear-gradient(to right, transparent, #000 6%, #000 94%, transparent);
              mask-image: linear-gradient(to right, transparent, #000 6%, #000 94%, transparent);
            }
            .ps-marquee-track { animation: ps-marquee 28s linear infinite; will-change: transform; }
            .ps-marquee:hover .ps-marquee-track { animation-play-state: paused; }
          }
          @media (prefers-reduced-motion: reduce) {
            .ps-marquee-track { animation: none; }
            .ps-marquee-viewport { overflow-x: auto; }
          }
        `}</style>
      </div>

      {/* ================= CONTENT + DESKTOP SIDEBAR ================= */}
      <div className="mx-auto max-w-6xl px-5 pb-24 lg:grid lg:grid-cols-[minmax(0,1fr)_330px] lg:gap-8 lg:pb-16">
        <div className="min-w-0">

        {/* ================= OVERVIEW ================= */}
        <section id="overview" className="scroll-mt-24 pt-9">
          <SectionHead eyebrow="Project Overview" title={p.title} />
          <div className="rounded-2xl border border-[#e8ecf1] bg-white p-6 shadow-sm">
            <div className="prose prose-sm max-w-none text-[14.5px] leading-relaxed" dangerouslySetInnerHTML={{ __html: p.overviewHtml }} />
            {p.quickFacts.length > 0 && (
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {p.quickFacts.map((f) => (
                  <div key={f.label} className="flex items-start gap-3 rounded-xl border border-white/10 p-3.5 transition hover:shadow-md" style={{ background: BRAND_GREEN }}>
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-[16px]">{FACT_ICONS[f.label] ?? "✦"}</span>
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-bold uppercase tracking-wide text-white/60">{f.label}</div>
                      <div className={`mt-0.5 break-words text-[13.5px] font-bold leading-snug ${/RERA|Price/.test(f.label) ? "text-[#f0d894]" : "text-white"}`}>{f.value}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* ================= WATCH THE REVIEW =================
            Sits straight after the Overview: the visitor has just read what
            the project is and seen the quick facts, which is the moment an
            honest review is most worth offering. Renders nothing when we have
            not reviewed this project. */}
        <VideoReviewCard cta={videoCta} />

        {/* ================= MOBILE LEAD FORM =================
            Desktop has the sticky sidebar form; on phones the sidebar is
            hidden, so the same form sits here, after the overview. The
            bottom bar already carries WhatsApp and Call. */}
        <section className="pt-9 lg:hidden">
          <PropertyLeadForm p={p} wa={wa} />
        </section>

        {/* ================= HIGHLIGHTS ================= */}
        {p.highlights.length > 0 && (
          <section id="highlights" className="scroll-mt-24 pt-9">
            <SectionHead eyebrow="Why This Project" title="Project Highlights" />
            <ul className="grid gap-2.5 sm:grid-cols-2">
              {p.highlights.map((h) => (
                <li key={h} className="flex items-start gap-2.5 rounded-xl border border-[#e8ecf1] bg-white px-4 py-3 text-sm">
                  <span className="text-[#c9a24b]">✦</span>{h}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* ================= PROJECT LAYOUT ================= */}
        {p.masterPlan && (
          <section id="layout" className="scroll-mt-24 pt-9">
            <SectionHead eyebrow="Project Layout" title="Master Plan & Site Map" />
            {/* One plan image per project (user, 29 Nov 2026): where both a master
                layout and a site plan existed, the site plan was kept. */}
            <figure>
              <button onClick={() => setLightbox(p.masterPlan)} className="group relative block w-full overflow-hidden rounded-xl border border-[#e8ecf1] bg-white" aria-label="Expand Master / Site Plan">
                <Image src={p.masterPlan.url} alt={p.masterPlan.alt} width={p.masterPlan.width ?? 1200} height={p.masterPlan.height ?? 800} sizes="(min-width: 1024px) 760px, 100vw" className="h-80 w-full object-contain transition group-hover:scale-[1.02] md:h-[28rem]" />
                <span className="absolute bottom-3 right-3 rounded-2xl bg-[rgba(15,33,55,.85)] px-3 py-1.5 text-[11.5px] text-white">🔍 Click to Expand</span>
              </button>
              <figcaption className="mt-2 text-center text-[13px] text-[#66788c]">Master / Site Plan</figcaption>
            </figure>
          </section>
        )}

        {/* ================= FLOOR PLANS ================= */}
        {p.floorPlans.length > 0 && (
          <section id="floor-plans" className="scroll-mt-24 pt-9">
            <SectionHead eyebrow="Configurations" title="Floor Plans" />
            <div className="mb-4 flex flex-wrap gap-2">
              {p.floorPlans.map((f, i) => (
                <button key={f.title} onClick={() => setFpTab(i)}
                  className={`rounded-full px-5 py-2.5 text-[13px] transition ${i === fpTab
                    ? "font-extrabold text-white shadow-[0_3px_12px_rgba(11,48,56,.4)]"
                    : "border-[1.5px] border-[#0B3038]/20 bg-white font-semibold text-[#0B3038] hover:border-[#0B3038] hover:bg-[#0B3038]/[.06]"}`}
                  style={i === fpTab ? { background: BRAND_GREEN } : undefined}>
                  {f.title}
                </button>
              ))}
            </div>
            {p.floorPlans[fpTab] && (
              <div>
                {p.floorPlans[fpTab].description && <p className="mb-3 text-sm text-[#66788c]">{p.floorPlans[fpTab].description}</p>}
                {p.floorPlans[fpTab].image && (
                  <button onClick={() => setLightbox(p.floorPlans[fpTab].image!)} className="relative block w-full overflow-hidden rounded-xl border border-[#e8ecf1]">
                    <Image src={p.floorPlans[fpTab].image!.url} alt={p.floorPlans[fpTab].image!.alt} width={1100} height={700} sizes="(min-width: 1024px) 750px, 100vw" className="max-h-[420px] w-full bg-white object-contain" />
                    <span className="absolute bottom-3 right-3 rounded-2xl bg-[rgba(15,33,55,.85)] px-3 py-1.5 text-[11.5px] text-white">🔍 Click to Expand</span>
                  </button>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {p.floorPlans[fpTab].pdf && <GoldBtn href={p.floorPlans[fpTab].pdf}>📄 Download Floor Plan</GoldBtn>}
                  {p.floorPlanNote && <span className="text-xs text-[#66788c]">{p.floorPlanNote}</span>}
                </div>
              </div>
            )}
          </section>
        )}

        {/* ================= AMENITIES ================= */}
        {p.amenities.length > 0 && (
          <section id="amenities" className="scroll-mt-24 pt-9">
            <SectionHead eyebrow="Lifestyle" title="Premium Amenities" />
            {p.amenities.some((m) => m.image) && (
              <div className="mb-3 grid grid-cols-2 gap-2.5 lg:grid-cols-3">
                {p.amenities
                  .filter((m) => m.image)
                  .map((m) => (
                    <button
                      key={m.name}
                      onClick={() => setLightbox(m.image!)}
                      className="group relative block overflow-hidden rounded-xl border border-[#e8ecf1] text-left"
                    >
                      <Image
                        src={m.image!.url}
                        alt={m.image!.alt}
                        width={800}
                        height={560}
                        sizes="(min-width: 1024px) 245px, 50vw"
                        className="h-40 w-full object-cover transition-transform duration-300 group-hover:scale-105 sm:h-48"
                      />
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[rgba(15,33,55,.88)] to-transparent px-3 pb-2.5 pt-8 text-[13px] font-medium text-white">
                        {m.name}
                      </span>
                    </button>
                  ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {p.amenities
                .filter((m) => !m.image)
                .map((m) => (
                  <div key={m.name} className="rounded-xl border border-[#e8ecf1] bg-white px-3 py-4 text-center text-[12.5px]">
                    <span className="mb-1.5 block text-[22px]">{m.icon}</span>{m.name}
                  </div>
                ))}
            </div>
          </section>
        )}

        {/* ================= PRICE LIST ================= */}
        {p.priceList.length > 0 && (
          <section id="price" className="scroll-mt-24 pt-9">
            <SectionHead eyebrow="Pricing" title="Price List" />
            <div className="overflow-x-auto rounded-xl shadow-sm">
              <table className="w-full border-collapse bg-white text-sm">
                <thead>
                  <tr className="bg-[#0f2137] text-left text-xs tracking-wide text-white">
                    <th className="px-4 py-3">TYPE</th><th className="px-4 py-3">SIZE</th>
                    <th className="px-4 py-3">BASE PRICE</th><th className="px-4 py-3">ALL-IN PRICE</th>
                  </tr>
                </thead>
                <tbody>
                  {p.priceList.map((r) => (
                    <tr key={r.type + r.size} className="border-b border-[#e8ecf1] last:border-0 even:bg-[#fbfcfe]">
                      <td className="px-4 py-3">{r.type}</td><td className="px-4 py-3">{r.size}</td>
                      <td className="px-4 py-3">{r.base}</td><td className="px-4 py-3 font-extrabold text-[#0f2137]">{r.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {p.priceListPdf && <GoldBtn href={p.priceListPdf}>📄 Download Price List</GoldBtn>}
            </div>
            {p.priceNote && <p className="mt-3 text-xs text-[#66788c]">{p.priceNote}</p>}
          </section>
        )}

        {/* ================= PAYMENT PLAN ================= */}
        {(p.paymentSteps.length > 0 || p.paymentMilestones.length > 0 || p.eoiNote) && (
          <section id="payment" className="scroll-mt-24 pt-9">
            <SectionHead eyebrow="How You Pay" title="Payment Plan" />
            {p.paymentSteps.length > 0 && (
              <div className="mb-5 grid gap-3.5 sm:grid-cols-3">
                {p.paymentSteps.map((s) => (
                  <div key={s.title} className="rounded-xl border border-[#e8ecf1] border-t-4 border-t-[#c9a24b] bg-white p-4 text-center shadow-sm">
                    <div className="bg-clip-text text-3xl font-black text-transparent" style={{ backgroundImage: GOLD }}>{s.percentage}</div>
                    <div className="mt-1 text-sm font-bold text-[#0f2137]">{s.title}</div>
                    {s.description && <div className="mt-1 text-xs text-[#66788c]">{s.description}</div>}
                  </div>
                ))}
              </div>
            )}
            {p.paymentMilestones.length > 0 && (
              <div className="overflow-x-auto rounded-xl shadow-sm">
                <table className="w-full border-collapse bg-white text-[13.5px]">
                  <thead>
                    <tr className="bg-[#0f2137] text-left text-xs tracking-wide text-white">
                      <th className="px-4 py-3">MILESTONE</th><th className="px-4 py-3">DEMAND</th><th className="px-4 py-3">CUMULATIVE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.paymentMilestones.map((m) => (
                      <tr key={m.milestone} className="border-b border-[#e8ecf1] last:border-0">
                        <td className="px-4 py-2.5">{m.milestone}</td>
                        <td className="px-4 py-2.5 font-extrabold text-[#8a6a1e]">{m.demand}</td>
                        <td className="px-4 py-2.5">{m.cumulative}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {p.eoiNote && (
              <div className="mt-4 rounded-xl border border-dashed border-[#c9a24b] bg-[#fff7e0] p-3.5 text-[13.5px]">
                <b className="text-[#8a6a1e]">EOI Benefit: </b>{p.eoiNote}
              </div>
            )}
          </section>
        )}

        {/* ================= LOCATION ================= */}
        {(p.locationAdv.length > 0 || p.mapEmbedSrc) && (
          <section id="location" className="scroll-mt-24 pt-9">
            <SectionHead eyebrow="Connectivity" title="Location Advantages" />
            {p.locationAdv.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {Object.entries(advByCat).map(([cat, items]) => (
                  <div key={cat} className="rounded-xl border border-[#e8ecf1] bg-white p-4">
                    <div className="mb-2 text-xs font-extrabold uppercase tracking-wide text-[#c9a24b]">{CAT_LABELS[cat] ?? cat}</div>
                    <ul className="divide-y divide-[#f1f4f8]">
                      {items.map((a) => {
                        // The ACF "distance" field is used two ways across projects: a
                        // measurement on some ("3.5 km"), a sentence of commentary on
                        // others. A measurement sits on the same line as a pill; a
                        // sentence gets its own line, or it squeezes the place name
                        // down to one word per row.
                        const note = (a.distance || "").trim();
                        const isMeasure = note.length > 0 && note.length <= 24;
                        return (
                          <li key={a.name} className="py-2 first:pt-0 last:pb-0">
                            {isMeasure ? (
                              <div className="flex items-baseline justify-between gap-3">
                                <span className="min-w-0 text-[13.5px] font-semibold text-[#1c2733]">{a.name}</span>
                                <span className="shrink-0 rounded-full bg-[#f3f6fa] px-2.5 py-1 text-[11.5px] font-bold text-[#46586c]">{note}</span>
                              </div>
                            ) : (
                              <>
                                <div className="text-[13.5px] font-semibold text-[#1c2733]">{a.name}</div>
                                {note && (
                                  <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#66788c]">{note}</p>
                                )}
                              </>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
            {p.mapEmbedSrc && (
              <div className="mt-4 overflow-hidden rounded-xl border border-[#e8ecf1]">
                <iframe src={p.mapEmbedSrc} title={`${p.title} location map`} className="h-72 w-full" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />
              </div>
            )}
          </section>
        )}

        {/* ================= GALLERY ================= */}
        {p.gallery.length > 0 && (
          <section id="gallery" className="scroll-mt-24 pt-9">
            <SectionHead eyebrow="Visuals" title="Project Gallery" />
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {p.gallery.slice(0, galleryCount).map((g) => (
                <button key={g.url} onClick={() => setLightbox(g)} className="overflow-hidden rounded-xl border border-[#e8ecf1]">
                  <Image src={g.url} alt={g.alt} width={480} height={320} sizes="(min-width: 1024px) 245px, (min-width: 768px) 33vw, 50vw" className="h-44 w-full object-cover transition hover:scale-[1.03]" />
                </button>
              ))}
            </div>
            {p.gallery.length > galleryCount && (
              <div className="mt-4 text-center">
                <GoldBtn onClick={() => setGalleryCount(p.gallery.length)}>+{p.gallery.length - galleryCount} View More</GoldBtn>
              </div>
            )}
          </section>
        )}

        {/* ================= POSSESSION & CONSTRUCTION STATUS ================= */}
        {(p.timeline.length > 0 || p.constructionUpdatesUrl) && (
          <section id="status" className="scroll-mt-24 pt-9">
            <SectionHead eyebrow="Track The Progress" title="Possession & Construction Status" />
            {p.timeline.length > 0 && (
            <div className="rounded-2xl border border-[#e8ecf1] bg-white p-5 sm:p-7 shadow-sm">
              {/* Mobile: vertical timeline — avoids the label overlap of a horizontal row */}
              <ol className="relative ml-1.5 border-l-2 border-[#e8ecf1] sm:hidden">
                {p.timeline.map((t) => (
                  <li key={t.stage} className="relative mb-5 pl-5 last:mb-0">
                    <span className={`absolute -left-[9px] top-0.5 h-4 w-4 rounded-full border-[3px] ${t.done ? "border-[#a97e22]" : "border-[#cfd8e2] bg-white"}`}
                      style={t.done ? { background: GOLD } : undefined} />
                    <b className="block text-[13.5px] leading-snug text-[#0f2137]">{t.stage}</b>
                    {t.date && <span className="text-xs text-[#66788c]">{t.date}</span>}
                  </li>
                ))}
              </ol>
              {/* Tablet / desktop: horizontal progress bar */}
              <div className="hidden sm:block">
                <div className="relative mx-2 mt-6 h-2 rounded bg-[#e8ecf1]">
                  <div className="absolute inset-y-0 left-0 rounded" style={{ width: `${Math.max(8, Math.min(progressPct, 100))}%`, background: GOLD }} />
                </div>
                <div className="mx-2 flex justify-between">
                  {p.timeline.map((t) => (
                    <div key={t.stage} className="relative px-1 pt-4 text-center text-xs text-[#66788c]" style={{ width: `${100 / p.timeline.length}%` }}>
                      <span className={`absolute -top-[15px] left-1/2 h-4 w-4 -translate-x-1/2 rounded-full border-[3px] ${t.done ? "border-[#a97e22]" : "border-[#cfd8e2] bg-white"}`}
                        style={t.done ? { background: GOLD } : undefined} />
                      <b className="block text-[12.5px] leading-snug text-[#0f2137]">{t.stage}</b>{t.date}
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-5 text-center">
                <span className="rounded-2xl bg-[#e7f4ee] px-4 py-1.5 text-[12.5px] font-extrabold text-[#1e8e5a]">
                  ✓ Current Phase: {p.timeline.filter((t) => t.done).at(-1)?.stage ?? p.currentPhase}
                </span>
              </div>
            </div>
            )}
            {p.constructionUpdatesUrl && (
              <ConstructionUpdatesCard url={p.constructionUpdatesUrl} builder={p.builder} spaced={p.timeline.length > 0} />
            )}
          </section>
        )}

        {/* ================= BUILDER / DEVELOPER (moved above FAQs) ================= */}
        {builder && (
          <section id="builder" className="scroll-mt-24 pt-9">
            <SectionHead eyebrow="About the Developer" title={`Meet the Builder — ${builder.name}`} />
            <div className="rounded-2xl border border-[#e8ecf1] bg-white p-6 shadow-sm">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#f8f3e6]">
                  {builder.acf?.builder_logo ? (
                    <Image src={builder.acf.builder_logo} alt={builder.name} fill sizes="80px" className="object-contain p-2" />
                  ) : (
                    <span className="text-xl font-bold text-[#8a6a1e] heading-playfair">{builder.name.slice(0, 3).toUpperCase()}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[19px] font-bold text-[#0f2137]">{builder.name}</div>
                  {builder.acf?.builder_description && (
                    <p className="mt-1 text-[13.5px] leading-relaxed text-[#66788c]">{builder.acf.builder_description}</p>
                  )}
                </div>
              </div>

              {(builder.acf?.builder_experience || builder.acf?.builder_delivered_projects || builder.acf?.builder_ongoing_projects) && (
                <div className="mt-5 grid grid-cols-3 gap-3">
                  {builder.acf?.builder_experience && (
                    <div className="rounded-xl border border-[#eadfc4] bg-gradient-to-br from-[#fffdf7] to-[#f8f3e6] p-3.5 text-center">
                      <div className="text-lg font-black text-[#8a6a1e]">{builder.acf.builder_experience}</div>
                      <div className="mt-0.5 text-[10.5px] font-bold uppercase tracking-wide text-[#9b8a5c]">Experience</div>
                    </div>
                  )}
                  {builder.acf?.builder_delivered_projects && (
                    <div className="rounded-xl border border-[#eadfc4] bg-gradient-to-br from-[#fffdf7] to-[#f8f3e6] p-3.5 text-center">
                      <div className="text-lg font-black text-[#8a6a1e]">{builder.acf.builder_delivered_projects}</div>
                      <div className="mt-0.5 text-[10.5px] font-bold uppercase tracking-wide text-[#9b8a5c]">Delivered</div>
                    </div>
                  )}
                  {builder.acf?.builder_ongoing_projects && (
                    <div className="rounded-xl border border-[#eadfc4] bg-gradient-to-br from-[#fffdf7] to-[#f8f3e6] p-3.5 text-center">
                      <div className="text-lg font-black text-[#8a6a1e]">{builder.acf.builder_ongoing_projects}</div>
                      <div className="mt-0.5 text-[10.5px] font-bold uppercase tracking-wide text-[#9b8a5c]">Ongoing</div>
                    </div>
                  )}
                </div>
              )}

              <div className="mt-5">
                <GoldBtn href={`/builders/${builder.slug}`}>View all {builder.name} projects →</GoldBtn>
              </div>
            </div>
          </section>
        )}

        {/* ================= FAQs ================= */}
        {p.faqs.length > 0 && (
          <section id="faqs" className="scroll-mt-24 pt-9">
            <SectionHead eyebrow="Common Questions" title="Frequently Asked Questions" />
            <div className="rounded-2xl border border-[#e8ecf1] bg-white px-6 py-2 shadow-sm">
              {p.faqs.map((f, i) => (
                <div key={f.question} className="border-b border-[#e8ecf1] py-3.5 last:border-0">
                  <button onClick={() => setOpenFaq(openFaq === i ? null : i)} className="flex w-full items-center justify-between text-left text-[14.5px] font-bold text-[#0f2137]" aria-expanded={openFaq === i}>
                    {f.question}
                    <span className="ml-3 font-black text-[#c9a24b]">{openFaq === i ? "−" : "+"}</span>
                  </button>
                  {/* answer stays in the HTML (hidden) so crawlers always see it */}
                  <p className={`mt-1.5 text-[13.5px] text-[#66788c] ${openFaq === i ? "" : "hidden"}`}>{f.answer}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ================= KEEP EXPLORING (tag interlinks) ================= */}
        {(p.city || p.type || builder?.slug) && (
          <section className="scroll-mt-24 pt-9">
            <SectionHead eyebrow="Keep Exploring" title="Similar Projects" />
            <div className="flex flex-wrap gap-2.5">
              {p.city && (
                <a href={`/property-in/${citySlug}`} className="rounded-full border-[1.5px] border-[#e8ecf1] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#0f2137] transition hover:border-[#c9a24b] hover:text-[#8a6a1e]">
                  📍 All projects in {p.city}
                </a>
              )}
              {typeHref && (
                <a href={typeHref} className="rounded-full border-[1.5px] border-[#e8ecf1] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#0f2137] transition hover:border-[#c9a24b] hover:text-[#8a6a1e]">
                  🏢 All {p.type} projects
                </a>
              )}
              {builder?.slug && (
                <a href={`/builders/${builder.slug}`} className="rounded-full border-[1.5px] border-[#e8ecf1] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#0f2137] transition hover:border-[#c9a24b] hover:text-[#8a6a1e]">
                  🏗️ More by {p.builder}
                </a>
              )}
            </div>
          </section>
        )}

        </div>{/* /main column */}

        {/* ================= DESKTOP STICKY LEAD FORM ================= */}
        <aside className="hidden lg:block">
          <div className="sticky top-[66px] pt-9">
            <PropertyLeadForm p={p} wa={wa} showContactLinks />
            {p.builder && (
              <div className="mt-4 rounded-2xl border border-[#e8ecf1] bg-white p-5 text-[13px] shadow-sm">
                <div className="text-[15px] font-extrabold text-[#0f2137]">{p.builder}</div>
                <div className="mt-0.5 text-[#66788c]">{p.status} · {p.city}</div>
                {p.possessionDate && <div className="mt-1 text-[#66788c]">Possession: <b className="text-[#0f2137]">{p.possessionDate}</b></div>}
                {builder?.slug && <a href={`/builders/${builder.slug}`} className="mt-2 inline-block text-[12px] font-bold text-[#8a6a1e] hover:underline">View all {p.builder} projects →</a>}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* ================= MOBILE BOTTOM BAR — WhatsApp + phone number ================= */}
      <div className="fixed inset-x-0 bottom-0 z-50 border-t border-[#e8ecf1] bg-white/95 backdrop-blur lg:hidden">
        <div className="flex">
          <a href={wa} target="_blank" rel="noopener" {...waTracking("project_cta", p.title)} className="flex flex-1 items-center justify-center gap-2 bg-[#25D366] py-4 text-center text-sm font-extrabold text-white"><WhatsAppIcon className="h-4 w-4" /> WhatsApp</a>
          <a href={`tel:${PHONE}`} className="flex-1 py-4 text-center text-sm font-extrabold text-white" style={{ background: GOLD }}>📞 {PHONE.replace("+91", "+91 ")}</a>
        </div>
      </div>

      {/* ================= LIGHTBOX ================= */}
      {/* Portalled to <body>: inside <main> (a stacking context from its fade-in
          animation) no z-index could lift it above the fixed navbar and the
          WhatsApp bubble, which hid the Close button whenever the navbar showed. */}
      {lightbox && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[rgba(8,18,30,.92)] p-6" onClick={() => setLightbox(null)} role="dialog" aria-label="Image preview">
          <div className="relative h-full w-full">
            <Image src={lightbox.url} alt={lightbox.alt} fill sizes="100vw" className="rounded-lg bg-transparent object-contain" />
          </div>
          <button
            onClick={(e) => { e.stopPropagation(); setLightbox(null); }}
            className="absolute right-4 top-4 z-10 flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-extrabold text-[#0f2137] shadow-lg hover:bg-[#f3e7d3]"
            aria-label="Close image"
          >
            <span className="text-lg leading-none">✕</span> Close
          </button>
        </div>,
        document.body
      )}
    </div>
  );
}

/* ---------------- Construction updates (builder's official link) ---------------- */

function ConstructionUpdatesCard({ url, builder, spaced }: { url: string; builder: string; spaced: boolean }) {
  const isYouTube = /(^|\.)(youtube\.com|youtu\.be)$/i.test(hostOf(url));
  const who = builder || "the builder";
  const label = isYouTube ? `${who} official YouTube channel` : `${who} official construction updates`;
  return (
    <div className={`${spaced ? "mt-4 " : ""}flex flex-col gap-3 rounded-2xl border border-[#e8ecf1] bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6`}>
      <div className="flex items-start gap-3">
        <span aria-hidden className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg ${isYouTube ? "bg-[#fdecec] text-[#d93025]" : "bg-[#f6efe0] text-[#a97e22]"}`}>
          {isYouTube ? "▶" : "🏗"}
        </span>
        <div>
          <b className="block text-[15px] text-[#0f2137]">Latest construction updates</b>
          <p className="mt-0.5 text-[13px] leading-relaxed text-[#66788c]">
            See the site progress videos and photos {who} publishes for this project on its {isYouTube ? "official YouTube channel" : "official website"}.
          </p>
        </div>
      </div>
      <a
        href={url}
        target="_blank"
        rel="nofollow noopener noreferrer"
        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-[13.5px] font-bold text-white"
        style={{ background: isYouTube ? "#d93025" : GOLD }}
        aria-label={`${label} (opens in a new tab)`}
      >
        {isYouTube ? "Watch on YouTube" : "View updates"} <span aria-hidden>↗</span>
      </a>
    </div>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}
