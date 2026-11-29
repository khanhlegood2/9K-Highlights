import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Signing in is optional: nothing here is protected. Routes that need an account
 * call `auth()` and refuse in their own JSON.
 *
 * Clerk is skipped entirely when it has no secret key. Otherwise a request it
 * cannot vouch for — most often a development instance's session token arriving
 * at a production deployment, which can never verify — turns into a 401 or a
 * handshake redirect on requests that need no account at all. `/api/sync` and
 * `/api/brief` are exactly those requests, and the browser sees an HTML body it
 * then fails to read. Without Clerk in the way they are served as guests, and a
 * route that does need a reader says so itself.
 */
const clerk = clerkMiddleware();

export default function proxy(req: NextRequest, event: Parameters<typeof clerk>[1]) {
  if (!process.env.CLERK_SECRET_KEY) return NextResponse.next();
  return clerk(req, event);
}
