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

import {
  read as records,
  street,
  schema,
  markup,
  singleCSV,
} from "./engine.js";
const branch = records(master).get("BL02");
test("Nine Indic digit ranges preserve shop numbers", () => {
  for (const number of ["८", "৮", "૮", "೮", "௮", "౮", "൮", "੮", "୮"])
    assert.equal(street("शॉप " + number + " रोड"), "shop 8 road");
  assert.notEqual(street("12/3 Rd."), street("123 Road"));
});
test("City aliases and local numerals match across exports", () => {
  const row = {
    ...branch,
    city: "ಬೆಂಗಳೂರು",
    pin: "೫೬೦೦೦೧",
    address: "೧೬ Leaf ರಸ್ತೆ",
  };
  assert.deepEqual(audit(singleCSV(branch), singleCSV(row))[0].issues, []);
  assert.equal(schema(row).address.postalCode, "560001");
});
test("Shared URL with distinct addresses warrants review", () => {
  const result = audit(
    master
      .replace("/seed2", "/leaf")
      .replace("24 Seed Street", "65 Branch Road"),
  );
  assert.ok(result[1].issues.some((i) => i.check === "Duplicate"));
});
test("Different store names can share an address and phone", () => {
  const result = audit(
    master
      .replace("MU04,Juniper Market", "MU04,Juniper")
      .replace("02200000004", "02200000003"),
  );
  assert.ok(
    result[3].issues.some((i) => i.action.includes("address and phone")),
  );
});
test("Bad rows are reported together", () => {
  assert.throws(
    () => audit(master.replace("MU04", "MU03").replace("HY05", "!")),
    /record 5.*\n.*record 6/,
  );
});
test("JSON-LD script injection is escaped, preserving the name", () => {
  const r = { ...branch, name: "Test </script><img src=x>" };
  const code = markup(r);
  assert.equal(code.match(/<\/script>/g).length, 1);
  assert.equal(JSON.parse(code.slice(code.indexOf(">") + 1, -9)).name, r.name);
  assert.equal(
    schema({ ...r, url: "https://user:password@example.org" }),
    null,
  );
});
test("Coordinates and country are checked", () => {
  const flags = run(
    good
      .replace(
        '"@type":"Store"',
        '"@type":"Store","geo":{"latitude":123,"longitude":73}',
      )
      .replace('"postalCode"', '"addressCountry":"GB","postalCode"'),
  ).issues;
  assert.deepEqual(
    flags.map((x) => x.check),
    ["Country", "Coordinates"],
  );
});
test("Export creates five graph entries without invented hours", () => {
  const r = spawnSync(process.execPath, [
    "cli.js",
    "examples/stores.csv",
    "--schema",
  ]);
  assert.equal(r.status, 0);
  const graph = JSON.parse(r.stdout)["@graph"];
  assert.equal(graph.length, 5);
  assert.equal(graph[1].openingHours, undefined);
});
test("Live mode rejects a mismatched host before sending requests", () => {
  const r = spawnSync(process.execPath, [
    "cli.js",
    "examples/stores.csv",
    "--live=other.example",
  ]);
  assert.equal(r.status, 2);
  assert.match(String(r.stderr), /selected host/);
});
test("Single-store example opens a working schema preview", () => {
  const dom = new JSDOM(read("Hyperlocal-SEO.html"), {
    runScripts: "dangerously",
  });
  const w = dom.window,
    d = w.document;
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const click = (id) => d.getElementById(id).click();
  click("single");
  click("fill");
  d.getElementById("one").requestSubmit();
  assert.equal(d.querySelectorAll("details").length, 1);
  assert.equal(d.querySelector(".Clear").textContent, "Clear · 0");
  d.querySelector("details button").click();
  assert.match(d.getElementById("snippet").value, /LocalBusiness/);
  assert.equal(d.getElementById("code").open, true);
  w.close();
});

test("Live CLI passes only the chosen host, reads indexing headers and reports unavailable pages", () => {
  // Replace DNS and HTTPS before the CLI loads. The test stays offline.
  const setup = [
    "import {syncBuiltinESMExports} from 'node:module'",
    "import dns from 'node:dns/promises'",
    "import https from 'node:https'",
    "import {Readable} from 'node:stream'",
    "import timers from 'node:timers/promises'",
    "import {readFileSync} from 'node:fs'",
    "dns.resolve4=async()=>['93.184.216.34']",
    "timers.setTimeout=async()=>{}",
    "https.get=(url,options,callback)=>{if(url.hostname!=='example.org')throw Error('Unexpected host');const res=Readable.from([readFileSync('examples/pages/BL02.html')]);res.headers={'content-type':'text/html','x-robots-tag':'noindex'};res.statusCode=url.pathname==='/leaf'?200:404;callback(res);return res}",
    "syncBuiltinESMExports()",
  ].join(";");
  const result = spawnSync(process.execPath, [
    "--import",
    "data:text/javascript," + encodeURIComponent(setup),
    "cli.js",
    "examples/stores.csv",
    "--live=example.org",
    "--json",
    "--fail-high",
  ]);
  assert.equal(result.status, 1, String(result.stderr));
  const rows = JSON.parse(result.stdout);
  assert.equal(rows[0].page, "Unavailable");
  assert.equal(rows[1].page, "Checked");
  assert.equal(rows[1].issues[0].check, "X-Robots-Tag");
});
