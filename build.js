import { build } from "esbuild";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
const read = (f) => readFileSync(f, "utf8");
const data = {
  master: read("examples/stores.csv"),
  listings: read("examples/listings.csv"),
  pages: readdirSync("examples/pages")
    .sort()
    .map((f) => [f.slice(0, -5), read("examples/pages/" + f)]),
};
const js = (
  await build({
    entryPoints: ["ui.js"],
    define: { EXAMPLE: JSON.stringify(data) },
    bundle: true,
    minify: true,
    write: false,
  })
).outputFiles[0].text;
const notices = ["parse5", "entities", "papaparse"]
  .map((n) => n + "\n" + read("node_modules/" + n + "/LICENSE"))
  .join("\n");
writeFileSync(
  "Hyperlocal-SEO.html",
  read("shell.html").replace("/*BUNDLE*/", () =>
    js.replace(/<\/script/gi, "<\\/script"),
  ) +
    "\n<!--\n" +
    notices +
    "\n-->\n",
);
