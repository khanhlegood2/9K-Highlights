/**
 * The shapes the server hands the browser.
 *
 * `lib/db.ts` is server-only (it opens a Postgres connection), so a client
 * component takes the types from here instead. They are declared once, in db.ts,
 * and re-exported — two declarations of the same row would drift apart.
 */
export type { PubViewer, Publication, SharedItem, NoteSnapshot, Comment } from "./db";
