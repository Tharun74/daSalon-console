#!/usr/bin/env node
/**
 * lint:design: enforces theme tokens and keeps the retired UI out of application code.
 * Usage: node tools/lint-design.mjs [srcDir=src]
 * Add to package.json:  "lint:design": "node tools/lint-design.mjs src"
 * Exits 1 on any violation. Skips tokens/, vendor/, tests and seed data.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const root = process.argv[2] || 'src';
const exts = new Set(['.ts', '.tsx', '.js', '.jsx', '.css', '.scss', '.html', '.mdx']);
const skip = /(^|\/)(node_modules|tokens|vendor|__tests__|tests?|seed|fixtures|\.next|dist)(\/|$)|\.(test|spec)\.[tj]sx?$/;

const allowedRadius = /^(0|none|inherit|var\(--ds-radius(?:-[a-z]+)?\))$/;
const rules = [
  { id: "retired-ui", re: /notionkit|\bnk-[a-z]/gi, msg: "Use the current shared UI components and tokens" },
  { id: 'no-colour-literal', re: /#[0-9a-fA-F]{3,8}\b(?![\w-])|\b(rgba?|hsla?|oklch|lab)\(/g,
    msg: 'Colour literal: use var(--ds-*) tokens' },
  { id: 'shadow-token', re: /box-shadow\s*:\s*([^;}{]+)/g,
    test: (m) => !/^\s*(none|var\(--ds-shadow-[a-z]+\))\s*$/.test(m[1]),
    msg: 'box-shadow must be none or var(--ds-shadow-*)' },
  { id: 'font-token', re: /font-family\s*:\s*([^;}{]+)/g,
    test: (m) => !/^\s*(inherit|var\(--(ds-font|ds-font-mono)\))\s*$/.test(m[1]),
    msg: 'font-family must be var(--ds-font) or var(--ds-font-mono)' },
  { id: 'radius-token', re: /border-radius\s*:\s*([^;}{]+)/g,
    test: (m) => !m[1].trim().split(/\s+/).every((v) => allowedRadius.test(v)),
    msg: 'border-radius must use --ds-radius tokens tokens' },
  { id: 'tw-arbitrary', re: /\b(?:bg|text|border|shadow|rounded|font|fill|stroke|ring|from|to|via)-\[[^\]]+\]/g,
    msg: 'Tailwind arbitrary value: use preset tokens' },
  { id: 'styled-kit', re: /from\s+['"](@mui\/|@chakra-ui\/|antd|@mantine\/|bootstrap|react-bootstrap|@shadcn\/ui|@nextui-org\/|daisyui)/g,
    msg: 'Styled component library import is not allowed' },
  { id: 'web-font', re: /@import\s+url\([^)]*fonts\.(googleapis|bunny)|next\/font\/google/g,
    msg: 'Web fonts are not allowed: system stack only' },
];

const files = [];
(function walk(d) {
  let entries; try { entries = readdirSync(d); } catch { return; }
  for (const f of entries) {
    const p = join(d, f);
    if (skip.test(p)) continue;
    const s = statSync(p);
    if (s.isDirectory()) walk(p); else if (exts.has(extname(p))) files.push(p);
  }
})(root);

let count = 0;
for (const f of files) {
  const lines = readFileSync(f, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (/lint-design-ignore/.test(line)) return;
    for (const r of rules) {
      for (const m of line.matchAll(r.re)) {
        if (r.test && !r.test(m)) continue;
        count++;
        console.log(`${f}:${i + 1}  [${r.id}]  ${r.msg}\n    ${line.trim().slice(0, 140)}`);
      }
    }
  });
}
console.log(count ? `\n✗ ${count} design violation(s) in ${files.length} files` : `✓ design lint passed (${files.length} files)`);
process.exit(count ? 1 : 0);
