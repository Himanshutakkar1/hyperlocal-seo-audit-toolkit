import Papa from "papaparse";
import { parse } from "parse5";
export const fields = ["id", "name", "address", "city", "pin", "phone", "url"];
// Preserve street and unit numbers. Fold common Indian script variants only.
const digits = (v) =>
  String(v ?? "").replace(/[०-९০-৯૦-૯೦-೯௦-௯౦-౯൦-൯੦-੯୦-୯]/gu, (c) =>
    String((c.charCodeAt(0) & 15) - 6),
  );
const cities = new Map(
  Object.entries({
    पुणे: "pune",
    मुंबई: "mumbai",
    बम्बई: "mumbai",
    दिल्ली: "delhi",
    नईदिल्ली: "newdelhi",
    ಬೆಂಗಳೂರು: "bengaluru",
    bangalore: "bengaluru",
    சென்னை: "chennai",
    কলকাতা: "kolkata",
    హైదరాబాద్: "hyderabad",
    અમદાવાદ: "ahmedabad",
  }),
);
export function street(v) {
  const terms = {
    rd: "road",
    मार्ग: "road",
    रोड: "road",
    रस्ता: "road",
    ರಸ್ತೆ: "road",
    சாலை: "road",
    দোকান: "shop",
    दुकान: "shop",
    शॉप: "shop",
    गली: "lane",
    गल्ली: "lane",
    ln: "lane",
    flr: "floor",
    मंजिल: "floor",
    मजला: "floor",
  };
  return digits(v)
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\p{L}\p{M}]+/gu, (w) => (Object.hasOwn(terms, w) ? terms[w] : w))
    .replace(/[^\p{L}\p{M}\p{N}/-]+/gu, " ")
    .trim();
}
const norm = (v) =>
  digits(v)
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]/gu, "");
const phone = (v) =>
  digits(v)
    .replace(/\D/g, "")
    .replace(/^(91|0)(?=\d{10}$)/, "");
function link(v) {
  try {
    const u = new URL(v);
    if (!u.username && !u.password && /^https?:$/.test(u.protocol))
      return u.origin + u.pathname.replace(/\/$/, "") + u.search;
  } catch {}
  return "";
}
const clean = (k, v) =>
  k === "city"
    ? cities.get(norm(v)) || norm(v)
    : k === "address"
      ? street(v)
      : k === "phone"
        ? phone(v)
        : k === "url"
          ? link(v)
          : norm(v);
export function read(csv, label = "Store CSV") {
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
  const rows = new Map(),
    problems = [];
  data.forEach((row, i) => {
    const r = Object.fromEntries(
      fields.map((k) => [k, row[head.indexOf(k)]?.trim() || ""]),
    );
    if (
      row.length !== head.length ||
      !/^[a-z0-9_-]+$/i.test(r.id) ||
      rows.has(r.id)
    )
      problems.push(
        label +
          " record " +
          (i + 2) +
          " has uneven columns, an invalid ID or a repeated ID",
      );
    rows.set(r.id, r);
  });
  if (problems.length) throw Error(problems.join("\n"));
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
  if (
    typeof a !== "object" ||
    Array.isArray(a) ||
    !a.streetAddress ||
    !a.addressLocality ||
    !a.postalCode
  )
    flag(
      "Review",
      "Postal address",
      "Use a structured address with street, city and postal code",
    );
  if (
    a.addressCountry &&
    !/^(IN|India)$/i.test(a.addressCountry?.name || a.addressCountry)
  )
    flag("Review", "Country", "Confirm the Indian store country");
  if (b.url && link(b.url) !== link(r.url))
    flag("Review", "Schema URL", "Check the store link in JSON-LD");
  if (
    b.geo &&
    ["latitude", "longitude"].some((key, i) => {
      const v = b.geo[key];
      return (
        !String(v ?? "").trim() ||
        !Number.isFinite(Number(v)) ||
        Math.abs(Number(v)) > [90, 180][i]
      );
    })
  )
    flag("Review", "Coordinates", "Check latitude and longitude ranges");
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
  function keys(r) {
    const site = link(r.url),
      addr = street(r.address),
      city = clean("city", r.city);
    const keys = [];
    if (addr && city && norm(r.name))
      keys.push("store|" + [norm(r.name), addr, city].join("|"));
    if (site) keys.push("URL|" + site);
    if (addr && city && phone(r.phone).length === 10)
      keys.push("address and phone|" + [addr, city, phone(r.phone)].join("|"));
    return keys;
  }
  for (const r of rows.values())
    for (const k of keys(r)) {
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r.id);
    }
  const results = [];
  for (const r of rows.values()) {
    const issues = [],
      flag = (priority, check, action) =>
        issues.push({ priority, check, action });
    for (const k of fields.slice(1))
      if (!r[k]) flag("High", "Missing " + k, "Complete the store record");
    if (r.pin && !/^[1-9]\d{5}$/.test(digits(r.pin)))
      flag("High", "PIN", "Verify the six-digit Indian PIN");
    if (r.phone && (!/^\d{10}$/.test(phone(r.phone)) || /[a-z]/i.test(r.phone)))
      flag(
        "Review",
        "Phone",
        "Check the Indian contact number or special service line",
      );
    if (r.url && !link(r.url))
      flag("High", "URL", "Provide an absolute HTTP or HTTPS store URL");
    for (const k of keys(r)) {
      const ids = groups.get(k);
      if (ids.length > 1) {
        flag(
          "Review",
          "Duplicate",
          "Shared " +
            k.split("|")[0] +
            " across " +
            ids.length +
            " records (" +
            ids.slice(0, 8).join(", ") +
            (ids.length > 8 ? "…" : "") +
            "). Verify before merging.",
        );
        break;
      }
    }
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

export function schema(r) {
  if (
    !r.name ||
    !r.city ||
    !r.address ||
    !/^[1-9]\d{5}$/.test(digits(r.pin)) ||
    !/^\d{10}$/.test(phone(r.phone)) ||
    /[a-z]/i.test(r.phone) ||
    !link(r.url)
  )
    return null;
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: r.name,
    url: r.url,
    telephone: "+91" + phone(r.phone),
    address: {
      "@type": "PostalAddress",
      streetAddress: r.address,
      addressLocality: r.city,
      postalCode: digits(r.pin),
      addressCountry: "IN",
    },
  };
}
export function markup(r) {
  const data = schema(r);
  return data
    ? '<script type="application/ld+json">' +
        JSON.stringify(data, null, 2).replaceAll("<", "\\u003c") +
        "</script>"
    : "";
}
export function singleCSV(record) {
  return Papa.unparse([{ ...record, id: "STORE" }], { columns: fields });
}
