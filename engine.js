import Papa from "papaparse";
import { parse } from "parse5";
export const fields = ["id", "name", "address", "city", "pin", "phone", "url"];
const norm = (v) =>
  String(v ?? "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]/gu, "");
const phone = (v) =>
  String(v ?? "")
    .replace(/\D/g, "")
    .replace(/^(91|0)(?=\d{10}$)/, "");
function link(v) {
  try {
    const u = new URL(v);
    if (/^https?:$/.test(u.protocol))
      return u.origin + u.pathname.replace(/\/$/, "") + u.search;
  } catch {}
  return "";
}
const clean = (k, v) =>
  k === "phone" ? phone(v) : k === "url" ? link(v) : norm(v);
function read(csv, label) {
  const { data, errors } = Papa.parse(csv.trim(), {
    delimiter: ",",
    skipEmptyLines: "greedy",
  });
  const head = data.shift()?.map((x) => x.trim().toLowerCase()) || [];
  if (
    errors.length ||
    !data.length ||
    new Set(head).size !== head.length ||
    fields.some((k) => !head.includes(k))
  )
    throw Error(
      label +
        " needs data rows and unique headers including " +
        fields.join(", "),
    );
  const rows = new Map();
  data.forEach((row, i) => {
    const r = Object.fromEntries(
      fields.map((k) => [k, row[head.indexOf(k)]?.trim() || ""]),
    );
    if (
      row.length !== head.length ||
      !/^[a-z0-9_-]+$/i.test(r.id) ||
      rows.has(r.id)
    )
      throw Error(
        label +
          " record " +
          (i + 2) +
          " has uneven columns, an invalid ID or a repeated ID",
      );
    rows.set(r.id, r);
  });
  return rows;
}
function pageAudit(html, r, flag) {
  const nodes = [],
    queue = [parse(html)];
  while (queue.length) {
    const n = queue.pop();
    if (n.tagName) nodes.push(n);
    for (const child of n.childNodes || []) queue.push(child);
  }
  const tags = (t) => nodes.filter((n) => n.tagName === t);
  const attr = (n, k) => n.attrs.find((a) => a.name === k)?.value.trim() || "";
  const body = (n) =>
    (n?.childNodes || [])
      .map((c) => c.value || "")
      .join("")
      .trim();
  const title = body(tags("title")[0]);
  if (!title) flag("High", "Title", "Add a descriptive store title");
  else if (r.city && !norm(title).includes(norm(r.city)))
    flag(
      "Review",
      "Title",
      "Consider adding " + r.city + " to “" + title + "”",
    );
  if (tags("h1").length !== 1)
    flag(
      "Review",
      "Heading",
      "Review the main heading count of " + tags("h1").length,
    );
  if (
    !tags("meta").some(
      (n) =>
        attr(n, "name").toLowerCase() === "description" && attr(n, "content"),
    )
  )
    flag("Review", "Description", "Write a location-specific meta description");
  if (
    tags("meta").some(
      (n) =>
        /^(robots|googlebot)$/i.test(attr(n, "name")) &&
        /\b(noindex|none)\b/i.test(attr(n, "content")),
    )
  )
    flag(
      "High",
      "Indexing",
      "Check whether blocking search indexing is intentional",
    );
  const canon = tags("link").filter((n) =>
    attr(n, "rel").toLowerCase().split(/\s+/).includes("canonical"),
  );
  if (canon.length !== 1 || !attr(canon[0], "href"))
    flag("Review", "Canonical", "Check for one canonical URL");
  else if (link(r.url)) {
    try {
      if (link(new URL(attr(canon[0], "href"), r.url)) !== link(r.url))
        flag(
          "Review",
          "Canonical",
          "Verify canonical target " + attr(canon[0], "href"),
        );
    } catch {
      flag("Review", "Canonical", "Correct invalid URL");
    }
  }
  const calls = tags("a")
    .map((n) => attr(n, "href"))
    .filter((h) => /^tel:/i.test(h));
  if (!calls.length) flag("Review", "Call link", "Add a click-to-call link");
  else if (r.phone && !calls.some((h) => phone(h) === phone(r.phone)))
    flag(
      "High",
      "Call link",
      "Verify " + calls.join(", ") + " against " + r.phone,
    );
  const businesses = [];
  for (const n of tags("script").filter((n) =>
    /^application\/ld\+json\b/i.test(attr(n, "type")),
  )) {
    let root;
    try {
      root = JSON.parse(body(n));
    } catch {
      flag("Review", "JSON-LD", "Fix malformed JSON");
      continue;
    }
    const stack = [root];
    while (stack.length) {
      const o = stack.pop();
      if (!o || typeof o !== "object") continue;
      if (
        [o["@type"]]
          .flat()
          .some((t) =>
            /(LocalBusiness|Store|Restaurant|CafeOrCoffeeShop|BankOrCreditUnion|Hotel|Pharmacy|Dentist|MedicalClinic|BeautySalon|AutoDealer|FoodEstablishment)$/i.test(
              t,
            ),
          )
      )
        businesses.push(o);
      for (const val of Object.values(o))
        if (typeof val === "object") stack.push(val);
    }
  }
  if (!businesses.length)
    return flag(
      "Review",
      "Schema",
      "Check for a supported LocalBusiness type in JSON-LD",
    );
  const b =
    businesses.length === 1
      ? businesses[0]
      : businesses.find((o) => link(r.url) && link(o.url) === link(r.url));
  if (!b)
    return flag(
      "Review",
      "Schema",
      "Multiple businesses found. Match the store URL before comparing fields",
    );
  const a = b.address || {};
  compare(
    r,
    {
      name: b.name,
      address: typeof a === "string" ? a : a.streetAddress,
      city: a.addressLocality,
      pin: a.postalCode,
      phone: b.telephone,
    },
    "Schema",
    flag,
  );
  if (!b.openingHours && !b.openingHoursSpecification)
    flag(
      "Review",
      "Hours",
      "Check whether published opening hours belong in schema",
    );
}
function compare(r, other, source, flag) {
  for (const [k, v] of Object.entries(other))
    if (k !== "id" && r[k] && clean(k, v) !== clean(k, r[k]))
      flag(
        ["phone", "pin"].includes(k) ? "High" : "Review",
        source + " · " + k,
        "Found " + (v || "a blank value") + ". Verify against " + r[k],
      );
}
export function audit(master, listings = null, pages = new Map()) {
  const rows = read(master, "Store CSV"),
    refs = listings === null ? null : read(listings, "Listing CSV");
  const groups = new Map();
  for (const r of rows.values()) {
    const key = [r.name, r.address, r.city].map(norm);
    if (key.every(Boolean)) {
      const k = key.join("|");
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r.id);
    }
  }
  const results = [];
  for (const r of rows.values()) {
    const issues = [],
      flag = (priority, check, action) =>
        issues.push({ priority, check, action });
    for (const k of fields.slice(1))
      if (!r[k]) flag("High", "Missing " + k, "Complete the store record");
    if (r.pin && !/^[1-9]\d{5}$/.test(r.pin))
      flag("High", "PIN", "Verify the six-digit Indian PIN");
    if (r.phone && (!/^\d{10}$/.test(phone(r.phone)) || /[a-z]/i.test(r.phone)))
      flag(
        "Review",
        "Phone",
        "Check the Indian contact number or special service line",
      );
    if (r.url && !link(r.url))
      flag("High", "URL", "Provide an absolute HTTP or HTTPS store URL");
    const ids = groups.get([r.name, r.address, r.city].map(norm).join("|"));
    if (ids?.length > 1)
      flag(
        "Review",
        "Duplicate",
        "Check shared location IDs " + ids.join(", ") + " before merging",
      );
    if (refs) {
      if (refs.has(r.id)) compare(r, refs.get(r.id), "Listing", flag);
      else flag("Review", "Listing", "Match this ID to a listing");
    }
    if (pages.has(r.id)) pageAudit(pages.get(r.id), r, flag);
    issues.sort((a, b) => a.priority.localeCompare(b.priority));
    results.push({
      id: r.id,
      name: r.name,
      city: r.city,
      listing: refs ? (refs.has(r.id) ? "Matched" : "Missing") : "Skipped",
      page: pages.has(r.id) ? "Checked" : "Skipped",
      status: issues[0]?.priority || "Clear",
      issues,
    });
  }
  for (const id of new Set([...(refs?.keys() || []), ...pages.keys()]))
    if (!rows.has(id))
      throw Error(
        "Unmatched listing or page ID " + id + ". Check the store CSV.",
      );
  return results;
}
export function report(rows) {
  return Papa.unparse(
    rows.flatMap(({ issues, ...row }) =>
      (issues.length ? issues : [{ priority: "", check: "", action: "" }]).map(
        (i) => ({ ...row, ...i }),
      ),
    ),
    { escapeFormulae: /^[\s]*[=+\-@\t\r]/ },
  );
}
