import type { Metadata, Viewport } from "next";
import Script from "next/script";
import {
  Archivo,
  Bitter,
  Grenze_Gotisch,
  Hanken_Grotesk,
  IBM_Plex_Mono,
  Literata,
  Manrope,
  Newsreader,
  Noto_Sans,
  Oswald,
  Prata,
  Vollkorn,
} from "next/font/google";
import { BOOT_SCRIPT } from "@/lib/settings";
import "./globals.css";
import "./mobile.css";
import { ClientRuntime } from "@/components/ui/ClientRuntime";
import { ClerkProvider } from "@clerk/nextjs";
import { SettingsEffect } from "@/components/ui/SettingsEffect";
import { OG_IMAGE, SITE_URL } from "@/lib/brand";

const serif = Newsreader({
  // Vietnamese has its own subset, and the Bible is read in it: without this the
  // body serif falls back to Times for every word that has a diacritic.
  subsets: ["latin", "latin-ext", "vietnamese"],
  axes: ["opsz"],
  style: ["normal", "italic"],
  variable: "--nf-serif",
  display: "swap",
});

// The display face, and the UI's own: the heads of the page are set in it, and so
// are the labels, captions and table heads, a step smaller and in sentence case.
// It is Almanac's head face, which is also the one preset of the fifty whose pair
// can be used whole — Hanken Grotesk sets structure, the serif never sets a head.
const sans = Hanken_Grotesk({
  // Unlike Schibsted Grotesk before it, this face carries Vietnamese, so there is
  // no second sans behind it for words with a diacritic.
  subsets: ["latin", "latin-ext", "vietnamese"],
  variable: "--nf-sans",
  display: "swap",
});

// Optional reading faces: declared here, fetched only when a reader picks them.
const book = Literata({
  subsets: ["latin", "latin-ext", "vietnamese"],
  axes: ["opsz"],
  style: ["normal", "italic"],
  variable: "--nf-book",
  display: "swap",
  preload: false,
});

// Atkinson Hyperlegible has no Vietnamese subset, so a Vietnamese reader who picked
// "Legible" got Times for most words. Noto Sans carries the same idea (designed for
// legibility) and has the subset.
const legible = Noto_Sans({
  subsets: ["latin", "latin-ext", "vietnamese"],
  style: ["normal", "italic"],
  variable: "--nf-legible",
  display: "swap",
  preload: false,
});

/**
 * The faces a Game9K preset may set its heads in.
 *
 * A preset names its own heads, but 33 of the catalog's 72 faces ship no
 * Vietnamese subset and the Bible is read in Vietnamese here, so each preset's
 * display *class* is mapped onto one of these instead (scripts/build-themes.mjs,
 * lib/theme-display.ts). All nine carry latin-ext and vietnamese.
 *
 * None is preloaded: most readers never open a preset that asks for one, and a
 * display face that is never on screen should not be on the first paint. Each
 * lands in the custom property the generated stylesheet points at.
 */
const vollkornFace = Vollkorn({ subsets: ["latin", "latin-ext", "vietnamese"], style: ["normal", "italic"], variable: "--nf-vollkorn", display: "swap", preload: false });
// Prata is the one face here without a latin-ext subset; Vietnamese is its own.
const prataFace = Prata({ subsets: ["latin", "vietnamese"], weight: "400", variable: "--nf-prata", display: "swap", preload: false });
const bitterFace = Bitter({ subsets: ["latin", "latin-ext", "vietnamese"], style: ["normal", "italic"], variable: "--nf-bitter", display: "swap", preload: false });
const archivoFace = Archivo({ subsets: ["latin", "latin-ext", "vietnamese"], style: ["normal", "italic"], variable: "--nf-archivo", display: "swap", preload: false });
const manropeFace = Manrope({ subsets: ["latin", "latin-ext", "vietnamese"], variable: "--nf-manrope", display: "swap", preload: false });
// The catalog's condensed themes run from Six Caps to Anton; Oswald is the one
// condensed face of that family that carries Vietnamese.
const oswaldFace = Oswald({ subsets: ["latin", "latin-ext", "vietnamese"], variable: "--nf-oswald", display: "swap", preload: false });
// The figures face: a mono preset's heads, and nothing else.
const plexMonoFace = IBM_Plex_Mono({ subsets: ["latin", "latin-ext", "vietnamese"], weight: ["400", "500"], variable: "--nf-plexmono", display: "swap", preload: false });
const grenzeFace = Grenze_Gotisch({ subsets: ["latin", "latin-ext", "vietnamese"], variable: "--nf-grenze", display: "swap", preload: false });

/** Every variable the document carries, in one place. */
const DISPLAY_FACES = [vollkornFace, prataFace, bitterFace, archivoFace, manropeFace, oswaldFace, plexMonoFace, grenzeFace];

const DESCRIPTION = "Highlight any line and ask us anything. An open model writes the answer in the margin, beside the words, citing the paragraphs it used.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Game9K", template: "%s" },
  description: DESCRIPTION,
  applicationName: "Game9K",
  openGraph: { type: "website", siteName: "Game9K", title: "Game9K", description: DESCRIPTION, url: "/", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", title: "Game9K", description: DESCRIPTION, images: [OG_IMAGE.url] },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f3ec" },
    { media: "(prefers-color-scheme: dark)", color: "#151412" },
  ],
};

/** Clerk's sign-in and account screens, in the page's own ink and paper, in every theme. */
const CLERK_APPEARANCE = {
  variables: {
    colorPrimary: "var(--ink)",
    colorBackground: "var(--bg-raised)",
    colorForeground: "var(--ink)",
    colorMutedForeground: "var(--ink-3)",
    colorInput: "var(--bg)",
    colorInputForeground: "var(--ink)",
    colorBorder: "var(--rule-strong)",
    colorNeutral: "var(--ink)",
    fontFamily: "var(--font-sans)",
    borderRadius: "12px",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${[serif, sans, book, legible, ...DISPLAY_FACES].map((f) => f.variable).join(" ")}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      <body>
        <a href="#main-content" className="skip-link">Skip to content / Đến nội dung</a>
        <ClerkProvider appearance={CLERK_APPEARANCE}>
          {children}
          <ClientRuntime />
          <SettingsEffect />
        </ClerkProvider>
        {/* Plausible: cookieless page views, from the production site only, so previews and local runs never count. */}
        {process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN && (
          <Script defer data-domain={process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN} src="https://plausible.io/js/script.js" strategy="afterInteractive" />
        )}
      </body>
    </html>
  );
}
