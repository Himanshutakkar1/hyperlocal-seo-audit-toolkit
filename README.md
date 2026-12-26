# Hyperlocal SEO Audit Toolkit

Catch conflicting store information before publishing a branch directory. Compare a trusted store CSV with a listing export and saved store pages. Designed for Indian retailers and their web teams. Browser audits run locally without an account or API key. The optional live check runs from your terminal.

**[Open the interactive demo](https://himanshutakkar1.github.io/hyperlocal-seo-audit-toolkit/Hyperlocal-SEO.html)** · [Download the project ZIP](https://github.com/Himanshutakkar1/hyperlocal-seo-audit-toolkit/archive/refs/heads/main.zip)

## Try it in two minutes

Select **Single store → Use example → Check store → View JSON-LD**. Change the sample phone and repeat the check. Both the call link and the phone embedded in the page should now disagree with the store record.

### Offline and bulk audits

1. Download the repository ZIP from **Code → Download ZIP** and unzip it.
2. Open **Hyperlocal-SEO.html** in a desktop browser. The example data is fictional.
3. Expand Pune. A listing phone differs from the master and the page blocks indexing. Bengaluru has no flags. Two Mumbai IDs share a street address. The Hyderabad street number differs.
4. Choose **Bulk audit → CSV example**. Replace the rows with your own data in a separate folder. Export as UTF-8 CSV.
5. Choose the master, optionally add a listing CSV and saved HTML files, then select **Run audit**. Choose CSV or JSON for a full export, or Print / PDF to save a document using your browser’s print dialog. Filters only affect the on-screen list. Keep real data and reports outside the repository.

## Input contract

Both CSVs need these headers, in any order. Extra columns are ignored. Quote commas within addresses. Keep IDs and phones as text.

| Field | Meaning |
| --- | --- |
| id | Unique case-sensitive branch key, using letters A–Z, digits, underscores or hyphens |
| name | Public store name |
| address | Street and unit only |
| city | Locality used as the city |
| pin | Six-digit Indian postal code |
| phone | Indian ten-digit number with optional 0 or +91 prefix |
| url | Full store page URL |

Use matching IDs for both files. Save page source as ID.html (for example PN01.html). Unmatched extra IDs stop the audit. Missing listing matches are flagged when comparing exports. Absent pages are skipped.

## Interpret the report

Each branch takes its highest priority. High flags include missing master fields, incorrect PIN format, phone or PIN conflicts, invalid URLs and indexing blocks. Review flags include possible duplicates, metadata gaps and unsupported phone formats. Clear means no flags in supplied evidence. Always check coverage before sharing results.

- The comparison accepts nine Indian numeral ranges and a small dictionary of common city and street variants. For example, Bengaluru and ಬೆಂಗಳೂರು match, as do १६ Leaf रोड and 16 Leaf Road. Original records remain unchanged. There is no general transliteration or address verification.
- Duplicate candidates share a normalized name, street and city, an identical normalized page URL, or a matching phone, street and city. Only the first matching rule is shown. Shared pages and numbers can be intentional. Verify the unit and store ID before merging.
- Expand any complete record to download a LocalBusiness JSON-LD draft. Check it against the visible page, add only verified details and avoid duplicating an existing entity. Schema checks include structured address fields, country, URL and coordinate ranges when supplied. This is not a rich-result guarantee.
- Saved HTML checks cover title, city, H1 count, description, robots meta, canonical link and telephone links. JSON-LD checks inspect nested objects including @graph, supported LocalBusiness and Store types, address fields, contact details and hours presence. See engine.js for the type list.
- The browser tool reads the files or pasted source you supply. It cannot see HTTP headers. Neither interface accesses Google accounts, checks rankings or executes page scripts. It is a heuristic review tool, not a full schema validator. Shared call centres, tracking numbers, multilingual titles and intentional noindex settings may be legitimate.

## Developer quick start

Use Node.js 22 or 24 and npm. Run from the project root.

~~~sh
npm ci --ignore-scripts
npm run build
npm test
node cli.js examples/stores.csv examples/listings.csv examples/pages > audit.csv
node cli.js examples/stores.csv - - --json
~~~

The positional arguments are master, listing and page directory. Use a dash to skip an optional source before flags. Add --fail-high to exit with 1 if any high priority issue is found. Input errors exit with 2. Normal completion exits with 0. CSV output includes one row per finding and a row for each clear branch. JSON preserves the per-store structure.

## Optional live checks

Run these commands from a local checkout after setup. For live checks use only trusted CSVs and pages you manage or have permission to check. Replace the example hostname and filename with your own.

~~~sh
node cli.js stores.csv --live=stores.example.org --json > private-report.json
node cli.js examples/stores.csv --schema > stores.jsonld
~~~

Live mode fetches only HTTPS URLs in the master CSV on the named host. It makes one request at a time, waits a second between requests, and limits each run to 100 URLs, with a 12-second timeout and a 2 MB limit per page. It requires public IPv4 and UTF-8 HTML. Redirects, non-200 responses and request failures are flagged for review. Use final URLs without credentials, queries or fragments. The HTTP X-Robots-Tag header is checked for indexing blocks. No sitemap discovery, logins or automated Google listing retrieval are included.

Schema export produces a JSON-LD graph from valid master records. Correct any rejected row and rerun. To embed a single record, use the escaped script in the browser preview. Keep reports outside the checkout.

## Contribute

See [CONTRIBUTING.md](CONTRIBUTING.md). MIT licensed. Third-party parser notices are included in the generated HTML.
