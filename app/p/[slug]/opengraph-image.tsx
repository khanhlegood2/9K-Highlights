import { ImageResponse } from "next/og";
import type { ReactElement } from "react";
import { getPublication } from "@/lib/db";
import { cardDate, claimOf, replyOf, textLabel, type CardNote } from "@/lib/og-card";

/**
 * The card a shared note shows when its link is pasted into a chat or a post.
 *
 * It lives beside the page it belongs to, so its URL is the page's own plus
 * `opengraph-image`: every note gets its own picture, and a cache that keeps one
 * note's card keeps it under that note's URL.
 *
 * The words come from the publication — the same copy a stranger reads — and are
 * never invented: if the note cannot be read, the generic card is served instead
 * of a picture of a note that is not there.
 */
export const alt = "A note shared on Game9K";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * The site's two faces, instanced to the weights the card sets.
 *
 * They are read from the repository at request time rather than fetched from a
 * font CDN: a card goes out as a link someone pasted hours later, and a third party
 * being down should not turn every note's card back into the generic one.
 * `next.config.ts` traces these files into the function.
 */
const FACES = [
  { name: "Serif", file: "Newsreader-Regular.ttf", weight: 400 },
  { name: "Sans", file: "HankenGrotesk-Medium.ttf", weight: 500 },
  { name: "Sans", file: "HankenGrotesk-Bold.ttf", weight: 700 },
] as const;

async function faces() {
  const { readFile } = await import("node:fs/promises");
  const { join } = await import("node:path");
  return Promise.all(
    FACES.map(async (face) => ({
      name: face.name,
      weight: face.weight,
      style: "normal" as const,
      data: new Uint8Array(await readFile(join(process.cwd(), "assets", "fonts", face.file))).buffer,
    }))
  );
}

/**
 * One card, drawn as elements — the shape `next/og` renders to a PNG.
 *
 * Plain elements with inline styles, because that is all satori understands: every
 * box is a flex box, there are no class names, and the two faces arrive as the
 * fonts "Serif" and "Sans".
 *
 * The layout is the landing card's, narrowed: paper, one wordmark, the note large
 * in the serif, one line of the answer under it, and the byline at the foot. No
 * avatar, no URL wall — a note is read in a chat bubble, at a glance.
 */
function card(note: CardNote): ReactElement {
  const claim = claimOf(note);
  // A long claim is set smaller so it still fits above the answer: the card is
  // cropped, not scrolled, and a question cut mid-sentence reads as broken.
  const headline = claim.length > 110 ? 38 : claim.length > 78 ? 46 : claim.length > 46 ? 58 : 72;
  const reply = replyOf(note);
  const byline = [`Shared by ${note.author}`, cardDate(note.createdAt)].filter(Boolean).join("  ·  ");

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "1200px",
        height: "630px",
        padding: "50px 62px 44px 74px",
        background: "#f6f3ec",
        color: "#1d1b18",
        fontFamily: "Sans",
        position: "relative",
      }}
    >
      {/* The rubric down the left margin, as on the page. */}
      <div style={{ position: "absolute", display: "flex", left: 0, top: 0, width: 8, height: 630, background: "#c1401b" }} />

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", fontFamily: "Serif", fontSize: 34, letterSpacing: "-0.02em" }}>Game9K</div>
        <div
          style={{
            display: "flex",
            padding: "7px 15px",
            borderRadius: 999,
            border: "1px solid #e0d9ca",
            fontSize: 19,
            color: "#857e72",
          }}
        >
          {`on ${textLabel(note.title)}`}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          justifyContent: "center",
          paddingTop: 8,
          // The one hard rule of the layout: a long note is cut, never allowed to
          // push the byline off the picture.
          maxHeight: 420,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            fontFamily: "Serif",
            fontSize: headline,
            lineHeight: 1.1,
            letterSpacing: "-0.028em",
          }}
        >
          {claim}
        </div>
        {reply && (
          <div
            style={{
              display: "flex",
              marginTop: 24,
              paddingLeft: 20,
              borderLeft: "3px solid #ded5c3",
              fontSize: 24,
              lineHeight: 1.45,
              color: "#4b463f",
            }}
          >
            {reply}
          </div>
        )}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderTop: "1px solid #e0d9ca",
          paddingTop: 18,
          fontSize: 22,
          color: "#857e72",
        }}
      >
        <div style={{ display: "flex" }}>{byline}</div>
        <div style={{ display: "flex", color: "#aba394" }}>Highlight any line. Ask us anything.</div>
      </div>
    </div>
  );
}

export default async function OpengraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const note = await getPublication(slug, null).catch(() => null);

  // A taken-down or mistyped note has no words to draw, and no words are invented
  // for it: the card is the site's own, with the same reason the page gives when it
  // is opened — nothing is written here. A picture is still returned, because a
  // crawler that gets no image draws a broken thumbnail, and the page it links to
  // already answers 404 with a sentence.
  const subject: CardNote = note ?? {
    title: "Game9K",
    author: "Game9K",
    createdAt: new Date().toISOString(),
    snapshot: { question: "This note is not public any more." },
  };

  return new ImageResponse(card(subject), { ...size, fonts: await faces() });
}
