#!/usr/bin/env node
/**
 * Generates the optimized WebP derivatives the homepage parallax layers use.
 *
 * The source PNGs under site/public/assets/neo-kinpaku/ are 2-4MB brand
 * masters. The scroll choreography stacks several of them per viewport, so it
 * reads these once and emits right-sized WebP versions into
 * site/public/assets/neo-kinpaku/web/. Re-run after swapping any master:
 *
 *   node scripts/gen-parallax-assets.mjs
 *
 * Masters stay untouched (the OG-image script and /design-system still read
 * them directly).
 */

import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'site/public/assets/neo-kinpaku');
const OUT = path.join(SRC, 'web');

const JOBS = [
  { in: 'candidates/finalists/m-01-v2-01.png', out: 'hero-art.webp', width: 1920, quality: 76 },
  { in: 'candidates/finalists/m-01-v2-01-light.png', out: 'hero-art-light.webp', width: 1920, quality: 76 },
  { in: 'hero-seam-field-v2.png', out: 'seam-field.webp', width: 1600, quality: 70 },
  { in: 'gold-dust-rule.png', out: 'gold-dust.webp', width: 1600, quality: 70 },
  { in: 'oxidation-edge-accent.png', out: 'oxidation-edge.webp', width: 900, quality: 74 },
  { in: 'verdigris-patina.png', out: 'verdigris.webp', width: 1200, quality: 70 },
  { in: 'kinpaku-gold-leaf.png', out: 'gold-leaf.webp', width: 1200, quality: 70 },
  { in: 'lacquer-grain.png', out: 'lacquer-grain.webp', width: 1200, quality: 68 },
];

await mkdir(OUT, { recursive: true });

for (const job of JOBS) {
  const src = path.join(SRC, job.in);
  const dest = path.join(OUT, job.out);
  await sharp(src)
    .resize({ width: job.width, withoutEnlargement: true })
    .webp({ quality: job.quality })
    .toFile(dest);
  const before = (await stat(src)).size;
  const after = (await stat(dest)).size;
  console.log(
    `${job.out.padEnd(22)} ${(before / 1024 / 1024).toFixed(2)}MB -> ${(after / 1024).toFixed(0)}KB`,
  );
}
