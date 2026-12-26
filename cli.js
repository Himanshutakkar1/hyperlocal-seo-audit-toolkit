import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { get } from "node:https";
import { resolve4 } from "node:dns/promises";
import { setTimeout as delay } from "node:timers/promises";
import { audit, report, read, schema } from "./engine.js";
const args = process.argv.slice(2),
  flags = args.filter((a) => a.startsWith("--"));
const [master, listing, dir] = args.filter((a) => !a.startsWith("--"));
const file = (f) => readFileSync(f, "utf8");
const live = flags.find((a) => a.startsWith("--live="))?.slice(7);
async function page(url, address) {
  return new Promise((resolve, reject) => {
    const req = get(
      url,
      {
        agent: false,
        family: 4,
        lookup: (_host, _opts, cb) => cb(null, address, 4),
        signal: AbortSignal.timeout(12000),
        headers: { Accept: "text/html", "User-Agent": "HyperlocalSEO/1.1" },
      },
      (res) => {
        res.on("error", reject);
        if (
          res.statusCode !== 200 ||
          !/^text\/html\b/i.test(res.headers["content-type"] || "")
        ) {
          res.destroy();
          reject(
            Error("HTTP " + res.statusCode + " or unexpected content type"),
          );
          return;
        }
        let html = "",
          size = 0;
        res.setEncoding("utf8");
        res.on("data", (s) => {
          size += Buffer.byteLength(s);
          if (size > 2_000_000) res.destroy(Error("Page larger than 2 MB"));
          else html += s;
        });
        res.on("end", () =>
          resolve({ html, robots: res.headers["x-robots-tag"] || "" }),
        );
      },
    );
    req.on("error", reject);
  });
}
try {
  if (
    !master ||
    flags.some(
      (f) =>
        !["--fail-high", "--json", "--schema"].includes(f) &&
        !f.startsWith("--live="),
    ) ||
    flags.includes("--live=")
  )
    throw Error(
      "node cli.js stores.csv [listings.csv|-] [pages|-] [--live=domain] [--json|--schema] [--fail-high]",
    );
  const csv = file(master),
    records = read(csv),
    refs = listing && listing !== "-" ? file(listing) : null;
  const pages = new Map(),
    failures = new Map(),
    blocked = new Set();
  if (dir && dir !== "-")
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".html")))
      pages.set(f.slice(0, -5), file(join(dir, f)));
  if (live) {
    if (pages.size || flags.includes("--schema"))
      throw Error("Use live mode separately from saved HTML or schema export");
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(live))
      throw Error("Specify an exact public host name");
    if (refs !== null) audit(csv, refs);
    const targets = Array.from(records.values(), (r) => {
      const url = new URL(r.url);
      if (
        url.origin !== "https://" + live.toLowerCase() ||
        url.username ||
        url.password ||
        url.search ||
        url.hash
      )
        throw Error(
          "Use clean HTTPS URLs on the selected host only. Check " + r.id,
        );
      return [r.id, url];
    });
    if (targets.length > 100) throw Error("Limit live batches to 100 pages");
    const [address] = await resolve4(live);
    if (
      !address ||
      /^(0|10|127|169\.254|192\.168|192\.0|198\.1[89]|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./.test(
        address,
      ) ||
      Number(address.split(".")[0]) >= 224
    )
      throw Error("Public IPv4 address required");
    for (const [id, url] of targets) {
      if (pages.size + failures.size) await delay(1000);
      try {
        const { html, robots } = await page(url, address);
        pages.set(id, html);
        if (/\b(noindex|none)\b/i.test(robots)) blocked.add(id);
      } catch (e) {
        failures.set(id, e.message);
      }
    }
  }
  const rows = audit(csv, refs, pages);
  for (const r of rows) {
    if (failures.has(r.id) || blocked.has(r.id)) {
      r.status = "High";
      if (failures.has(r.id)) r.page = "Unavailable";
      r.issues.unshift({
        priority: "High",
        check: blocked.has(r.id) ? "X-Robots-Tag" : "Page request",
        action: failures.get(r.id) || "Check the HTTP indexing restriction",
      });
    }
  }
  if (flags.includes("--schema")) {
    const graph = Array.from(records.values(), (r) => {
      const b = schema(r);
      if (!b) throw Error("Correct the master record for " + r.id);
      delete b["@context"];
      return b;
    });
    console.log(
      JSON.stringify(
        { "@context": "https://schema.org", "@graph": graph },
        null,
        2,
      ),
    );
  } else
    console.log(
      flags.includes("--json") ? JSON.stringify(rows, null, 2) : report(rows),
    );
  if (flags.includes("--fail-high") && rows.some((r) => r.status === "High"))
    process.exitCode = 1;
} catch (e) {
  console.error(e.message);
  process.exitCode = 2;
}
