# Hyperlocal SEO Audit Toolkit

Catch conflicting store information before publishing a branch directory. Compare a trusted store CSV with a listing export and saved store pages. Designed for Indian retailers and their web teams. Runs offline without an account, API key or network requests.

## Try it in two minutes

1. Download the repository ZIP from **Code → Download ZIP** and unzip it.
2. Open **Hyperlocal-SEO.html** in a desktop browser. The example data is fictional.
3. Expand Pune. A listing phone differs from the master and the page blocks indexing. Bengaluru has no flags. Two Mumbai IDs share a street address. The Hyderabad street number differs.
4. Choose **New audit → CSV example**. Replace the rows with your own data in a separate folder. Export as UTF-8 CSV.
5. Choose the master, optionally add a listing CSV and saved HTML files, then select **Run audit**. Export the CSV for review. Keep real data and reports outside the repository.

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

- Text comparisons ignore case, punctuation and spacing. Transliteration, aliases and spelling variants need human review. Duplicate candidates share a normalized name, street and city. Check the actual unit before merging.
- Saved HTML checks cover title, city, H1 count, description, robots meta, canonical link and telephone links. JSON-LD checks inspect nested objects including @graph, supported LocalBusiness and Store types, address fields, contact details and hours presence. See engine.js for the type list.
- The tool does not access Google accounts, check live ranking or crawl URLs. It cannot see HTTP headers or scripts added after page load. It is a heuristic review tool, not a full schema validator. Shared call centres, tracking numbers, multilingual titles and intentional noindex settings may be legitimate.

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

## Contribute

See [CONTRIBUTING.md](CONTRIBUTING.md). MIT licensed. Third-party parser notices are included in the generated HTML.
