// One-shot production-browser test runner; always closes its own server.
// Use a dedicated port so an existing dev server cannot masquerade as the build.
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
const port = process.env.UI_TEST_PORT || "4173";
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", port], { stdio: ["ignore", "pipe", "pipe"] });
let announcedReady = false;
server.stdout.on("data", chunk => { process.stdout.write(chunk); if (/Ready in/.test(chunk.toString())) announcedReady = true; });
server.stderr.on("data", chunk => process.stderr.write(chunk));
let serverExited = false;
server.on("exit", () => { serverExited = true; });
const run = (script, args = []) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [script, ...args], { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, TEST_BASE_URL: base } });
  let tail = "";
  for (const [stream, output] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) stream.on("data", chunk => {
    output.write(chunk);
    tail = (tail + chunk.toString()).slice(-6000);
  });
  child.on("error", reject);
  child.on("close", code => {
    if (code === 0) return resolve();
    // Guest-only regressions use fixtures, not account credentials. Surface a
    // bounded failure excerpt through the Checks API when log downloads fail.
    if (process.env.GITHUB_ACTIONS === "true") {
      const message = tail.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
      console.error(`::error file=${script},title=Browser regression failed::${message}`);
    }
    reject(new Error(`${script} failed (${code})`));
  });
});
try {
  const deadline = Date.now() + 30_000;
  while (true) {
    if (serverExited) throw new Error("Production test server exited before readiness");
    let ready = false;
    try { if (announcedReady) ready = (await fetch(base, { signal: AbortSignal.timeout(1000) })).ok; } catch {}
    // Only the child's own Ready message can unlock probing this port.
    if (ready) break;
    if (Date.now() >= deadline) throw new Error("Production test server did not become ready");
    await delay(200);
  }
  await run("scripts/test-progressive.mjs");
  await run("scripts/test-dialogs.mjs");
  await run("scripts/test-mobile-input.mjs");
  await run("scripts/test-reader-layout.mjs");
  await run("scripts/test-scripture-flow.mjs");
  await run("scripts/test-scripture-bookmark.mjs");
  await run("scripts/test-reader-recovery.mjs");
  await run("scripts/audit-contrast.mjs");
  await run("scripts/audit-mobile.mjs", [`--url=${base}`]);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  if (!serverExited) {
    const exited = new Promise(resolve => server.once("exit", resolve));
    server.kill("SIGTERM");
    const timer = setTimeout(() => server.kill("SIGKILL"), 3000);
    await exited;
    clearTimeout(timer);
  }
}
