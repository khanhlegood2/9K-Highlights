/** Every outbound URL in one place. */
export const BRAND = {
  name: "Game9K",
  repo: "khanhlegood2/9K-Highlights",
  repoUrl: "https://github.com/khanhlegood2/9K-Highlights",
  /** The free host answers everything; Together still serves covers, voice and vision. */
  openRouterUrl: "https://openrouter.ai",
  togetherUrl: "https://togetherai.link/?utm_source=game9k&utm_medium=referral&utm_campaign=example-app",
  /** Where a reader gets a key of their own: free models, no card. */
  keysUrl: "https://openrouter.ai/keys",
  modelsUrl: "https://openrouter.ai/models?max_price=0",
} as const;


/** The social card. The version busts the caches of X, Slack and LinkedIn, which keep a card image by its URL. */
export const OG_IMAGE = { url: "/og.jpg?v=3", width: 1200, height: 630, alt: "Game9K: highlight any line, ask us anything. Answers on free models." };

/** The public origin, for canonical, sitemap and social card URLs. */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3100");
