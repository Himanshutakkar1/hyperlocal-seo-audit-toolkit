import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { audit, report } from "./engine.js";
const [master, listing, dir, ...flags] = process.argv.slice(2);
const read = (f) => readFileSync(f, "utf8");
try {
  if (!master)
    throw Error(
      "node cli.js stores.csv [listings.csv|-] [pages|-] [--json] [--fail-high]",
    );
  const pages = new Map();
  if (dir && dir !== "-")
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".html")))
      pages.set(f.slice(0, -5), read(join(dir, f)));
  const rows = audit(
    read(master),
    listing && listing !== "-" ? read(listing) : null,
    pages,
  );
  console.log(
    flags.includes("--json") ? JSON.stringify(rows, null, 2) : report(rows),
  );
  if (flags.includes("--fail-high") && rows.some((r) => r.status === "High"))
    process.exitCode = 1;
} catch (e) {
  console.error(e.message);
  process.exitCode = 2;
}
