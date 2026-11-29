<a href="https://usegloss.io">
  <img alt="Game9K" src="./public/og.png">
  <h1 align="center">Game9K</h1>
</a>

<p align="center">
  An open source AI reader for articles and PDFs. Select any line, ask a question, and get a cited answer in the margin. Answers on free open models.
</p>

## Tech stack

- Free open models on [OpenRouter](https://openrouter.ai) for the LLMs
- [Together AI](https://togetherai.link/?utm_source=game9k&utm_medium=referral&utm_campaign=example-app) for covers, voice and vision (optional)
- [Exa](https://exa.ai) for web search
- [LiteParse](https://github.com/run-llama/liteparse) for in-browser PDF parsing, with Qwen on Together for scanned pages
- [Clerk](https://clerk.com) for optional auth and [Neon](https://neon.tech) for syncing your library
- Next.js app router with Tailwind

## Cloning & running

1. Clone the repo: `git clone https://github.com/Nutlope/gloss`
2. Create a `.env.local` file (use `.env.example` for reference) and add your API keys:
   - **OpenRouter key** (free models): `OPENROUTER_API_KEY=` from [openrouter.ai/keys](https://openrouter.ai/keys)
   - **Database URL** from [Neon](https://neon.tech): `DATABASE_URL=`
   - **Clerk keys** from [Clerk](https://clerk.com): `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=` and `CLERK_SECRET_KEY=`
   - **Exa API key** (optional, for web search): `EXA_API_KEY=`
3. Run `npm install` and `npm run db:migrate` to install dependencies and create the tables
4. Run `npm run dev` and open http://localhost:3100

## Notes

- Answers default to OpenRouter's free models; `TOGETHER_API_KEY` is optional and only enables painted covers, read-aloud and scanned-PDF vision.

## Future Tasks

- [ ] Ship it as a browser extension that opens the same margin on any page
- [ ] Let a gloss compare two passages you pick at once
- [ ] Move the shared-key rate limit to a store like Upstash so it holds across instances
