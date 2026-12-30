// Fills every <span data-fund-count> in the HTML with the live number of fund
// profile pages published on DeepTechTracker, counted at build time so the
// page states today's number instead of a remembered one.
//
// Counting rule: every page under /funding-now/ is a fund profile EXCEPT the
// city and sector landing pages that share that path. Those are identified
// from the site itself, not from a hand-written list: a slug that also exists
// as /sectors/<slug>/ is a sector page, and a slug that appears as a
// data-fn-location value on the Funding Now page is a city page.
//
// If the count cannot be established the sentence is rendered WITHOUT a number
// rather than with a stale one: "deep-tech fund profiles, each read from the
// fund's own pages" is true on any day, a remembered number is true on one.
// Failure is logged loudly and never fails the deploy.

import { readdir, readFile, writeFile } from 'node:fs/promises';

const SITEMAP = 'https://deeptechtracker.com/sitemap.xml';
const FUNDING_PAGE = 'https://deeptechtracker.com/funding-now/';
const FUND_PAGE = /^https:\/\/deeptechtracker\.com\/funding-now\/([a-z0-9-]+)\/?$/i;
const SECTOR_PAGE = /^https:\/\/deeptechtracker\.com\/sectors\/([a-z0-9-]+)\/?$/i;
const MARKER = /(<span data-fund-count>)([^<]*)(<\/span>)/g;
const SANITY = { min: 50, max: 5000 };

async function get(url) {
  const res = await fetch(url, {
    headers: { 'user-agent': 'neovik-site build (fund count)' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return res.text();
}

async function liveFundCount() {
  const [sitemap, fundingPage] = await Promise.all([get(SITEMAP), get(FUNDING_PAGE)]);
  const locs = [...sitemap.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]);

  const sectorSlugs = new Set(
    locs.map((u) => u.match(SECTOR_PAGE)?.[1]?.toLowerCase()).filter(Boolean),
  );
  const citySlugs = new Set(
    [...fundingPage.matchAll(/data-fn-location="([a-z0-9-]+)"/gi)].map((m) => m[1].toLowerCase()),
  );

  const funds = new Set();
  const notFunds = [];
  for (const url of locs) {
    const slug = url.match(FUND_PAGE)?.[1]?.toLowerCase();
    if (!slug) continue;
    if (sectorSlugs.has(slug) || citySlugs.has(slug)) notFunds.push(slug);
    else funds.add(slug);
  }

  const n = funds.size;
  if (n < SANITY.min || n > SANITY.max) throw new Error(`implausible count ${n}`);
  console.log(
    `fund count: ${n} fund pages` +
      (notFunds.length ? ` (left out ${notFunds.length} city/sector pages: ${notFunds.sort().join(', ')})` : ''),
  );
  return n;
}

async function main() {
  let value;
  try {
    value = `${await liveFundCount()} `;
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
