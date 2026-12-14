import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/brand";
import { SAMPLES } from "@/lib/samples";

/**
 * Only what anyone can open without a build step: the samples, and the canon page.
 * The 1,189 chapters are reachable from /bible and carry their own canonical links;
 * listing every one of them here would be a longer sitemap than most sites have.
 */

/** The pages anyone can open: imported texts live in each reader's browser, so only the samples are listed. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/library`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${SITE_URL}/extension`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/bible`, changeFrequency: "monthly", priority: 0.7 },
    ...SAMPLES.map((a) => ({ url: `${SITE_URL}/read/${a.id}`, changeFrequency: "yearly" as const, priority: 0.8 })),
  ];
}
