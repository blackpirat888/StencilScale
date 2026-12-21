'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const BASE = 'https://blackpirat888.github.io/StencilScale';
const LANGS = ['en', 'ru', 'de', 'es', 'zh', 'ja', 'ko'];
const HL = { en: 'en', ru: 'ru', de: 'de', es: 'es', zh: 'zh-Hans', ja: 'ja', ko: 'ko' };

const landingPages = LANGS.map(l => l === 'en' ? 'index.html' : `${l}/index.html`);
const calPages = LANGS.map(l => l === 'en' ? 'calibration/index.html' : `${l}/calibration/index.html`);
const subPages = ['get/index.html', 'test-square/index.html', 'print-actual-size/index.html', 'legal/index.html', 'privacy.html'];
const allHtml = [...landingPages, ...calPages, ...subPages];

for (const f of allHtml) {
  const s = read(f);
  assert.match(s, /^<!DOCTYPE html>/, `${f} starts with <!DOCTYPE html>`);
  assert.ok(!s.toLowerCase().includes('colibrilabs.app'), `${f} has no unpurchased domain`);
  assert.doesNotMatch(s, /\b(?:alert|confirm|prompt)\s*\(/, `${f} has no blocking dialogs`);
  const lds = [...s.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.ok(lds.length >= 1, `${f} has JSON-LD`);
  lds.forEach(m => JSON.parse(m[1]));

  for (const m of s.matchAll(/<script(?:\s+type="([^"]+)")?[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (m[1] !== 'application/ld+json') new vm.Script(m[2], { filename: f });
  }

  const htmlNoScript = s.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
  for (const [, link] of htmlNoScript.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    if (/^(?:https?:|mailto:|data:|#)/.test(link)) continue;
    const clean = link.split('#')[0].split('?')[0];
    if (!clean) continue;
    const target = path.resolve(path.dirname(path.join(root, f)), clean);
    assert.ok(fs.existsSync(target), `${f} -> broken relative path ${link}`);
  }
}

for (const l of LANGS) {
  const lf = l === 'en' ? 'index.html' : `${l}/index.html`;
  const lu = l === 'en' ? `${BASE}/` : `${BASE}/${l}/`;
  const ls = read(lf);
  assert.ok(ls.includes(`<html lang="${HL[l]}">`), `${lf} html lang`);
  assert.ok(ls.includes(`<link rel="canonical" href="${lu}">`), `${lf} canonical`);
  assert.ok(ls.includes('id6849062784'), `${lf} preserves live App Store ID`);
  assert.equal((ls.match(/rel="alternate" hreflang="/g) || []).length, 8, `${lf} 8 hreflang tags`);

  const cf = l === 'en' ? 'calibration/index.html' : `${l}/calibration/index.html`;
  const cu = l === 'en' ? `${BASE}/calibration/` : `${BASE}/${l}/calibration/`;
  const cs = read(cf);
  assert.ok(cs.includes(`<html lang="${HL[l]}">`), `${cf} html lang`);
  assert.ok(cs.includes(`<link rel="canonical" href="${cu}">`), `${cf} canonical`);
  assert.equal((cs.match(/rel="alternate" hreflang="/g) || []).length, 8, `${cf} 8 hreflang tags`);
}

// Verify calibration vector %PDF-1.4 generator produces valid A4 & Letter PDFs
const calHtml = read('calibration/index.html');
const pdfFnMatch = calHtml.match(/var K=72\/25\.4;[\s\S]*?function makePdf\(paper\)\{[\s\S]*?return out;\n\}/);
assert.ok(pdfFnMatch, 'makePdf extracted');
const ctx = {};
vm.runInNewContext(pdfFnMatch[0] + '; this.makePdf = makePdf;', ctx);
for (const p of ['a4', 'letter']) {
  const pdf = ctx.makePdf(p);
  assert.ok(pdf.startsWith('%PDF-1.4\n') && pdf.endsWith('%%EOF\n'), `makePdf(${p}) valid PDF 1.4`);
  assert.ok(pdf.includes('100 200 re S') && pdf.includes('50 50 re S'), `makePdf(${p}) contains 100x200 & 50x50 frames`);
}

const sm = read('sitemap.xml');
const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
assert.equal(locs.length, 18, '18 URLs in sitemap.xml');

console.log('PASS: 19 HTML pages, JS syntax, JSON-LD, live App Store ID, %PDF-1.4 vector generator & 18 sitemap URLs 100% verified.');
