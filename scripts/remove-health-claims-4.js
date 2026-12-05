/**
 * Content cleanup round 4 (2026-12-05): replace the word "supplement" (Meta flags it) with neutral wording.
 *
 *   node scripts/remove-health-claims-4.js           # dry run
 *   node scripts/remove-health-claims-4.js --apply   # write (backup saved first)
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');

const APPLY = process.argv.includes('--apply');
const prisma = new PrismaClient();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// "~" in a pattern means "any whitespace / line break here"
// Bangla য় / ড় / ঢ় can be stored precomposed or as base + nukta; match either form.
const NUKTA = [['য়', 'য়'], ['ড়', 'ড়'], ['ঢ়', 'ঢ়']];
const flex = (s) => {
  let out = esc(s);
  for (const [one, two] of NUKTA) out = out.split(two).join(one).split(one).join(`(?:${one}|${two})`);
  return out.replace(/ /g, '(?: |\\u00A0|&nbsp;)');
};
const rx = (s) => new RegExp(s.split('~').map(flex).join('[\\s\\u200B]*'));

const TEXT = {
  'product:14:description': [['প্রিমিয়াম ন্যাচারাল এনার্জি সাপ্লিমেন্ট', 'প্রিমিয়াম ন্যাচারাল হারবাল পণ্য']],
  'product:15:description': [['ক্যালসিয়াম সাপ্লিমেন্ট', 'হারবাল ক্যালসিয়াম পণ্য']],
  'product:42:description': [
    ['DIA-3 একটি হারবাল সাপ্লিমেন্ট,', 'DIA-3 একটি হারবাল পণ্য,'],
    ['তৈরি এই সাপ্লিমেন্ট', 'তৈরি এই পণ্যটি'],
  ],
};

// Category name is also used in shop links; the frontend redirects the old name (config/redirects.js)
const SET = {
  'category:4': { name: 'Natural Wellness' },
  'subCategory:4': { name: 'Natural Wellness' },
  'mainCategory:1': { description: 'Natural herbal products and everyday wellness essentials' },
};

(async () => {
  console.log(APPLY ? '== APPLY ==' : '== DRY RUN ==');
  const updates = {}; // "model:id" -> data
  const backup = {};
  const problems = [];

  for (const [key, pairs] of Object.entries(TEXT)) {
    const [model, id, field] = key.split(':');
    const row = await prisma[model].findUnique({ where: { id: Number(id) }, select: { [field]: true } });
    let text = row?.[field];
    if (typeof text !== 'string') { problems.push(`${key}: not found`); continue; }
    (backup[`${model}:${id}`] ||= {})[field] = text;
    for (const [from, to] of pairs) {
      const re = rx(from);
      if (!re.test(text)) { problems.push(`${key}: no match for "${from.slice(0, 40)}"`); continue; }
      text = text.replace(re, to);
    }
    (updates[`${model}:${id}`] ||= {})[field] = text;
  }

  for (const [key, data] of Object.entries(SET)) {
    const [model, id] = key.split(':');
    const row = await prisma[model].findUnique({ where: { id: Number(id) }, select: Object.fromEntries(Object.keys(data).map((k) => [k, true])) });
    if (!row) { problems.push(`${key}: not found`); continue; }
    Object.assign((backup[key] ||= {}), row);
    Object.assign((updates[key] ||= {}), data);
  }

  for (const [key, data] of Object.entries(updates)) {
    console.log(`\n${key}:`);
    for (const [f, v] of Object.entries(data)) {
      const old = backup[key][f];
      console.log(`  ${f}: ${typeof v === 'string' && v.length > 80 ? `${old.length} -> ${v.length} chars` : `${JSON.stringify(old)} -> ${JSON.stringify(v)}`}`);
    }
  }
  if (problems.length) { console.log('\nPROBLEMS (nothing written):'); problems.forEach((p) => console.log('  ' + p)); process.exitCode = 1; return; }

  if (!APPLY) { console.log('\nDry run OK. Re-run with --apply.'); return; }

  const out = path.join(__dirname, 'output');
  fs.mkdirSync(out, { recursive: true });
  const file = path.join(out, `health-claims-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(file, JSON.stringify(backup, null, 2));
  await prisma.$transaction(Object.entries(updates).map(([key, data]) => {
    const [model, id] = key.split(':');
    return prisma[model].update({ where: { id: Number(id) }, data });
  }));
  console.log(`\nApplied ${Object.keys(updates).length} updates. Backup: ${path.relative(process.cwd(), file)}`);
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
