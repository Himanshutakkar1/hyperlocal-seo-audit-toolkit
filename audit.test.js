import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { JSDOM } from "jsdom";
import { audit, report } from "./engine.js";
const read = (f) => readFileSync(f, "utf8");
const master = read("examples/stores.csv"),
  listing = read("examples/listings.csv"),
  good = read("examples/pages/BL02.html");
const run = (html) => audit(master, listing, new Map([["BL02", html]]))[1];
test("No page or listing implies skipped", () => {
  const r = audit(master)[0];
  assert.equal(r.page, "Skipped");
  assert.equal(r.listing, "Skipped");
});
test("Country prefix and relative canonical", () =>
  assert.deepEqual(run(good).issues, []));
test("City mismatch, noindex and missing schema", () =>
  assert.deepEqual(
    run(read("examples/pages/PN01.html")).issues.map((i) => i.check),
    ["Indexing", "Title", "Description", "Canonical", "Call link", "Schema"],
  ));
test("Inline graph", () =>
  assert.equal(
    run(
      good
        .replace('{"@context"', '{"@graph":[{"@context"')
        .replace("}</script>", "}]}</script>"),
    ).status,
    "Clear",
  ));
test("Schema conflict", () =>
  assert.equal(
    run(good.replace("560001", "560002")).issues[0].check,
    "Schema · pin",
  ));
test("Malformed JSON-LD", () =>
  assert.ok(
    run(good.replace('{"@', "{!@")).issues.some((i) => i.check === "JSON-LD"),
  ));
test("Quoting, PIN, phone and duplicated branches", () => {
  const r = audit(master.replace("411014", "41101"), listing);
  assert.equal(
    r.filter((x) => x.issues.some((i) => i.check === "Duplicate")).length,
    2,
  );
  assert.deepEqual(
    r[0].issues.map((i) => i.check),
    ["PIN", "Listing · pin", "Listing · phone"],
  );
});
test("Reject repeated IDs", () =>
  assert.throws(() => audit(master.replace("MU04", "MU03")), /repeated/));
test("Reject orphan pages", () =>
  assert.throws(() => audit(master, null, new Map([["X", ""]])), /Unmatched/));
test("CSV formula escaping", () =>
  assert.ok(
    report(audit(master.replace("Juniper Market", "=1+1"))).includes("'=1+1"),
  ));
test("CLI exit codes", () => {
  for (const [file, status] of [
    ["examples/stores.csv", 1],
    ["missing.csv", 2],
  ])
    assert.equal(
      spawnSync(process.execPath, [
        "cli.js",
        file,
        "examples/listings.csv",
        "-",
        "--fail-high",
      ]).status,
      status,
    );
});
test("Standalone interface filters and opens records", () => {
  const dom = new JSDOM(read("Hyperlocal-SEO.html"), {
      runScripts: "dangerously",
    }),
    d = dom.window.document;
  assert.equal(d.querySelectorAll("details").length, 5);
  const q = d.querySelector("#query");
  q.value = "Pune";
  q.oninput();
  assert.equal(d.querySelectorAll("details").length, 1);
  d.querySelector("summary").click();
  assert.equal(d.querySelector("details").open, true);
  d.querySelector("#demo").click();
  assert.equal(d.querySelectorAll("details").length, 5);
  dom.window.close();
});
test("Correct city page flags indexing", () => {
  const r = audit(
    master,
    null,
    new Map([["PN01", read("examples/pages/PN01.html")]]),
  )[0];
  assert.equal(r.issues[0].check, "Indexing");
  assert.ok(!r.issues.some((i) => i.check === "Title"));
});
test("Offline upload handles literal markup and bad rows", async () => {
  const dom = new JSDOM(read("Hyperlocal-SEO.html"), {
      runScripts: "dangerously",
    }),
    d = dom.window.document;
  const files = [
    { text: async () => master.replace("Juniper Market", "<img src=x>") },
  ];
  Object.defineProperty(d.querySelector("#master"), "files", { value: files });
  await d.querySelector("#go").onclick();
  assert.equal(d.querySelectorAll("img").length, 0);
  assert.match(d.querySelector("#results").textContent, /<img src=x>/);
  files[0].text = async () => "oops";
  await d.querySelector("#go").onclick();
  assert.match(d.querySelector("#error").textContent, /headers/);
  dom.window.close();
});
