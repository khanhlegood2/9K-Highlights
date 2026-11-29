/**
 * Reading a response body, once, in a way that cannot fail on the caller.
 *
 * Kept apart from the code that streams answers because both halves of the app
 * need it: the browser for anything it reads, and a route handler that wants to
 * report a failure as JSON rather than let the platform send an HTML page.
 */

/**
 * A response body as JSON, whatever the server actually sent.
 *
 * A route that throws returns the platform's HTML error page, and `res.json()`
 * then fails with `SyntaxError: Unexpected token '<'` — a message about parsing
 * shown to a reader whose real problem is on the server. This reads the text and
 * says what the server said, or what status it gave when it said nothing.
 */
export async function readJson<T>(res: Response): Promise<T & { error?: string }> {
  const text = await res.text();
  try {
    return JSON.parse(text) as T & { error?: string };
  } catch {
    const first = text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    return {
      error: res.ok
        ? "The server sent something that is not JSON."
        : `The server answered ${res.status}${first ? `: ${first.slice(0, 140)}` : " with an empty body"}.`,
    } as T & { error?: string };
  }
}
