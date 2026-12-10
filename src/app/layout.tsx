import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Script from "next/script";
import { WhatsAppProvider } from "@/components/whatsapp/WhatsAppContext";
import WhatsAppFloatingButton from "@/components/whatsapp/WhatsAppFloatingButton";
import WhatsAppDeepLink from "@/components/whatsapp/WhatsAppDeepLink";
import AdsClickConversions from "@/components/AdsClickConversions";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://www.propertysaraansh.com";
const SITE_TITLE = "Property Saraansh | Real Estate Consultancy Noida";
const SITE_DESCRIPTION =
  "Trusted real estate consultancy in Noida. We provide expert property advisory, investment guidance, and YouTube-based project reviews.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  verification: {
    google: "_Xr2QUL1CTNah4TlCKAyFAwRQwVlS0lHxqA1gHz74VU",
  },
  openGraph: {
    type: "website",
    siteName: "Property Saraansh",
    locale: "en_IN",
    url: SITE_URL,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [{ url: "/logo.png", width: 1200, height: 630, alt: "Property Saraansh" }],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/logo.png"],
  },
};

const localBusinessSchema = {
  "@context": "https://schema.org",
  "@type": ["LocalBusiness", "RealEstateAgent"],
  "@id": "https://www.propertysaraansh.com/#organization",
  name: "Property Saraansh",
  alternateName: ["Property Saransh", "PropertySaraansh"],
  description:
    "Property Saraansh is a Noida real estate advisory and YouTube channel run by Saraansh Seth, a UP RERA registered real estate agent. It reviews residential and commercial projects in Noida, Greater Noida, Greater Noida West and along the Yamuna Expressway for home buyers, investors and NRIs.",
  url: "https://www.propertysaraansh.com",
  logo: "https://www.propertysaraansh.com/logo.png",
  telephone: "+91-80761-78189",
  email: "info@propertysaraansh.com",
  address: {
    "@type": "PostalAddress",
    streetAddress: "Office No. 1604, Tower-A, ATS Bouquet, Block B, Sector 132",
    addressLocality: "Noida",
    addressRegion: "Uttar Pradesh",
    postalCode: "201301",
    addressCountry: "IN",
  },
  geo: {
    "@type": "GeoCoordinates",
    latitude: 28.5022,
    longitude: 77.4053,
  },
  openingHoursSpecification: [
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      opens: "09:30",
      closes: "18:30",
    },
  ],
  sameAs: [
    "https://www.youtube.com/@PropertySaraansh",
    "https://www.facebook.com/PropertySaraansh",
    "https://instagram.com/propertysaraansh",
    "https://www.linkedin.com/company/propertysaraansh/",
    "https://x.com/propsaraansh",
  ],
  areaServed: [
    { "@type": "City", name: "Noida" },
    { "@type": "City", name: "Greater Noida" },
    { "@type": "City", name: "Noida Extension" },
    { "@type": "Place", name: "Greater Noida West" },
    { "@type": "Place", name: "Yamuna Expressway" },
  ],
  founder: {
    "@type": "Person",
    "@id": "https://www.propertysaraansh.com/about-us#saraansh-seth",
    name: "Saraansh Seth",
    jobTitle: "Real estate consultant and YouTube creator",
    url: "https://www.propertysaraansh.com/about-us",
    image: "https://www.propertysaraansh.com/saraansh_seth.webp",
    worksFor: { "@id": "https://www.propertysaraansh.com/#organization" },
    knowsAbout: [
      "Noida real estate",
      "Greater Noida real estate",
      "Yamuna Expressway real estate",
      "UP RERA",
      "Property project reviews",
    ],
    sameAs: [
      "https://www.youtube.com/@PropertySaraansh",
      "https://www.linkedin.com/in/saraansh-seth/",
      "https://www.instagram.com/saraansh.seth/",
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="alternate" type="application/rss+xml" title="Property Saraansh — Real Estate News" href="/feed.xml" />
        {/* Anti-FOUC (flash of unstyled content).
            This inline <style> is parsed before the external stylesheet, so it is
            guaranteed to apply on the very first paint. It hides the main content
            until the app's real CSS has loaded, preventing the brief flash of raw,
            unstyled HTML / Tailwind class text that could otherwise appear on slow
            connections. The <main> already carries `.animate-fade-in` (opacity 0 -> 1,
            `forwards`), so once globals.css loads that animation reveals the content.
            The @media (scripting: none) fallback ensures no-JS visitors and search
            engine crawlers always see the content (never left hidden). */}
        <style
          dangerouslySetInnerHTML={{
            __html:
              "main.animate-fade-in{opacity:0}" +
              "@media (scripting: none){main.animate-fade-in{opacity:1;animation:none}}",
          }}
        />
        {/* LocalBusiness JSON-LD Schema */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(localBusinessSchema),
          }}
        />
        {/* Google Tag Manager */}
        {/* Deferred to lazyOnload: the container pulls in Taboola and the Meta
            pixel, which attach delegated click listeners on <body>. On
            afterInteractive they competed with hydration and blocked the first
            interaction (~320ms INP). GA4 below stays afterInteractive so
            pageviews are still recorded for visitors who leave quickly. */}
        <Script
          id="gtm-script"
          strategy="lazyOnload"
          dangerouslySetInnerHTML={{
            __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
            new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
            j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
            'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
            })(window,document,'script','dataLayer','GTM-TWS3H2JB');`,
          }}
        />
        {/* End Google Tag Manager */}
        
        {/* Google Analytics */}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-8Q2JGP02QS"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-8Q2JGP02QS');
            gtag('config', 'AW-10828813008');
          `}
        </Script>
      </head>
      <body
        className={`${inter.variable} ${playfair.variable} font-sans antialiased min-h-screen flex flex-col`}
      >
        {/* Google Tag Manager (noscript) */}
        <noscript
          dangerouslySetInnerHTML={{
            __html: `<iframe src="https://www.googletagmanager.com/ns.html?id=GTM-TWS3H2JB"
            height="0" width="0" style="display:none;visibility:hidden"></iframe>`,
          }}
        />
        {/* End Google Tag Manager (noscript) */}
        <WhatsAppProvider>
          <Navbar />
          <main className="flex-grow animate-fade-in bg-brand-dark text-white">
            {children}
          </main>
          <Footer />
          {/* One button and one click handler for the whole site. */}
          <WhatsAppFloatingButton />
          <WhatsAppDeepLink />
          <AdsClickConversions />
        </WhatsAppProvider>

      </body>
    </html>
  );
}
