import { audit, report, read, schema, markup, singleCSV } from "./engine.js";
const $ = (id) => document.getElementById(id);
let rows, records;
const sample = EXAMPLE;
function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(name.endsWith(".csv") ? ["\ufeff", text] : [text], {
      type: name.endsWith(".csv")
        ? "text/csv;charset=utf-8"
        : "application/json",
    }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function add(root, tag, text, cls = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = cls;
  root.append(el);
  return el;
}
function render() {
  const area = $("results");
  area.replaceChildren();
  const q = $("query").value.trim().toLowerCase();
  for (const r of rows) {
    if ($("filter").selectedIndex && $("filter").value !== r.status) continue;
    if (![r.id, r.name, r.city].join(" ").toLowerCase().includes(q)) continue;
    const row = add(area, "details", ""),
      head = add(row, "summary", "");
    add(head, "b", (r.name || "Unnamed") + " · " + r.city);
    add(
      head,
      "small",
      r.id +
        "   /   Listing " +
        r.listing.toLowerCase() +
        "   /   Page " +
        r.page.toLowerCase(),
    );
    add(head, "span", r.status + " · " + r.issues.length, "push " + r.status);
    const body = add(row, "div", "");
    if (!r.issues.length) add(body, "p", "No flags on completed checks.");
    for (const i of r.issues) {
      const line = add(body, "p", "");
      add(line, "b", i.check, i.priority);
      add(line, "span", i.action);
    }
    const rec = records.get(r.id);
    if (schema(rec)) {
      add(body, "button", "View JSON-LD").onclick = () => {
        $("snippet").value = markup(rec);
        $("saveCode").onclick = () =>
          download(r.id + ".jsonld", JSON.stringify(schema(rec), null, 2));
        $("code").showModal();
      };
    } else add(body, "p", "Correct the store record to generate JSON-LD.");
  }
  if (!area.children.length)
    add(area, "p", "No stores match these filters.", "pad");
}
function load(master, listings, pages, demo = false) {
  rows = audit(master, listings, pages);
  records = read(master);
  $("source").textContent = demo
    ? "Sample audit · Fictional stores"
    : "Imported audit";
  $("coverage").textContent =
    rows.filter((r) => r.listing === "Matched").length +
    " listings matched · " +
    pages.size +
    " pages checked";
  $("stats").replaceChildren();
  for (const [key, label] of [
    ["", "Stores"],
    ["High", "High priority"],
    ["Review", "For review"],
    ["Clear", "Clear"],
  ]) {
    const card = add($("stats"), "article", label);
    add(card, "strong", rows.filter((r) => !key || r.status === key).length);
  }
  $("query").value = "";
  $("filter").selectedIndex = 0;
  render();
  if ($("box").open) $("box").close();
  for (const id of ["master", "listing", "pages"]) $(id).value = "";
}
$("query").oninput = $("filter").onchange = render;
$("export").onclick = () => download("audit.csv", report(rows));
$("template").onclick = () => download("stores.csv", sample.master);
$("start").onclick = () => {
  $("error").textContent = "";
  $("box").showModal();
};
$("close").onclick = () => $("box").close();
$("go").onclick = async () => {
  try {
    $("go").disabled = true;
    const file = $("master").files[0],
      listing = $("listing").files[0],
      pages = new Map();
    if (!file) throw Error("Choose a store CSV first.");
    for (const f of $("pages").files) {
      if (!f.name.endsWith(".html") || pages.has(f.name.slice(0, -5)))
        throw Error("Use distinct ID.html filenames");
      pages.set(f.name.slice(0, -5), await f.text());
    }
    load(await file.text(), listing ? await listing.text() : null, pages);
  } catch (e) {
    $("error").textContent = e.message;
  } finally {
    $("go").disabled = false;
  }
};
$("demo").onclick = () =>
  load(sample.master, sample.listings, new Map(sample.pages), true);
$("demo").click();

$("single").onclick = () => {
  $("singleError").textContent = "";
  $("quick").showModal();
};
$("dismiss").onclick = () => $("quick").close();
$("done").onclick = () => $("code").close();
$("fill").onclick = () => {
  const record = read(sample.master).get("BL02");
  for (const [k, v] of Object.entries(record))
    if (k !== "id") $("one").elements.namedItem(k).value = v;
  $("one").elements.namedItem("html").value = new Map(sample.pages).get("BL02");
};
$("one").onsubmit = (e) => {
  e.preventDefault();
  try {
    const { html, ...r } = Object.fromEntries(new FormData($("one")));
    load(singleCSV(r), null, new Map(html.trim() ? [["STORE", html]] : []));
    $("quick").close();
    $("results").querySelector("details").open = true;
  } catch (error) {
    $("singleError").textContent = error.message;
  }
};
$("json").onclick = () => download("audit.json", JSON.stringify(rows, null, 2));
$("print").onclick = () => {
  const q = $("query").value,
    filter = $("filter").selectedIndex;
  const open = Array.from(document.querySelectorAll("details"), (d) => d.open);
  $("query").value = "";
  $("filter").selectedIndex = 0;
  render();
  document.querySelectorAll("details").forEach((d) => (d.open = true));
  window.addEventListener(
    "afterprint",
    () => {
      $("query").value = q;
      $("filter").selectedIndex = filter;
      render();
      document
        .querySelectorAll("details")
        .forEach((d, i) => (d.open = open[i]));
    },
    { once: true },
  );
  window.print();
};
