// Fills every <span data-fund-count> in the HTML with the live number of fund
// profile pages published on DeepTechTracker, counted from its sitemap at
// build time, so the page states today's number instead of a remembered one.
//
// If the count cannot be fetched the sentence is rendered WITHOUT a number
// rather than with a stale one: "deep-tech fund profiles, each read from the
// fund's own pages" is true on any day, a remembered number is true on one.
// A failed fetch is logged loudly and never fails the deploy.

import { readdir, readFile, writeFile } from 'node:fs/promises';

const SITEMAP = 'https://deeptechtracker.com/sitemap.xml';
const FUND_PATH = /^https:\/\/deeptechtracker\.com\/funding-now\/([a-z0-9-]+)\/?$/i;
const MARKER = /(<span data-fund-count>)([^<]*)(<\/span>)/g;
const SANITY = { min: 50, max: 5000 };

async function liveFundCount() {
  const res = await fetch(SITEMAP, {
    headers: { 'user-agent': 'neovik-site build (fund count)' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`sitemap returned ${res.status}`);
  const xml = await res.text();
  const funds = new Set();
  for (const m of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)) {
    const hit = m[1].match(FUND_PATH);
    if (hit) funds.add(hit[1].toLowerCase());
  }
  const n = funds.size;
  if (n < SANITY.min || n > SANITY.max) throw new Error(`implausible count ${n}`);
  return n;
}

async function main() {
  let value;
  try {
    const count = await liveFundCount();
    value = `${count} `;
    console.log(`fund count: ${count} profile pages in the sitemap`);
  } catch (err) {
    value = '';
    console.error('!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!');
    console.error(`FUND COUNT UNAVAILABLE: ${err.message}`);
    console.error('Rendering the sentence without a number rather than with a stale one.');
    console.error('!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!');
  }

  const pages = (await readdir('.')).filter((f) => f.endsWith('.html'));
  for (const page of pages) {
    const html = await readFile(page, 'utf8');
    MARKER.lastIndex = 0;
    if (!MARKER.test(html)) continue;
    MARKER.lastIndex = 0;
    const next = html.replace(MARKER, `$1${value}$3`);
    if (next !== html) {
      await writeFile(page, next);
      console.log(`${page}: fund count ${value ? `set to ${value.trim()}` : 'left out'}`);
    }
  }
}

main().catch((err) => console.error(`FUND COUNT STEP FAILED: ${err.message}`));
