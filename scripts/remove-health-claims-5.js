/**
 * Content cleanup round 5 (2026-12-05): rename "Power Booster" and remove energy/booster claims (Meta flags them).
 *
 *   node scripts/remove-health-claims-5.js           # dry run
 *   node scripts/remove-health-claims-5.js --apply   # write (backup saved first)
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
  'product:14:description': [
    ['Power Booster (পাওয়ার বুস্টার) - প্রিমিয়াম ন্যাচারাল হারবাল পণ্য', 'Herbal Honey Mix (হারবাল হানি মিক্স) - প্রিমিয়াম ন্যাচারাল হারবাল পণ্য'],
    ['আপনার প্রতিদিনের ক্লান্তি দূর করতে এবং শরীরে প্রাকৃতিক শক্তি ফিরিয়ে আনতে Power Booster একটি অনন্য কার্যকরী সমাধান। এটি সম্পূর্ণ প্রাকৃতিক উপাদানে তৈরি একটি শক্তিশালী ফর্মুলা যা দৈনন্দিন জীবনীশক্তি বজায় রাখতে সাহায্য করে।',
     'Herbal Honey Mix মধু, জাফরান, কালোজিরা ও অন্যান্য ঐতিহ্যবাহী ভেষজ উপাদানে তৈরি একটি প্রাকৃতিক মিশ্রণ, যা সহজেই আপনার দৈনন্দিন খাদ্যাভ্যাসে যোগ করা যায়।'],
    ['সম্পূর্ণ ভেষজ ও পুষ্টিকর উপাদানের এক জাদুকরী মিশ্রণ:', 'সম্পূর্ণ ভেষজ ও পুষ্টিকর উপাদানের মিশ্রণ:'],
    ['জাফরান: মানসিক প্রশান্তি ও অ্যান্টি-অক্সিডেন্ট হিসেবে কাজ করে।', 'জাফরান: ঐতিহ্যবাহী সুগন্ধি ভেষজ উপাদান।'],
    ['শিলাজিৎ: দৈনন্দিন এনার্জির জন্য ঐতিহ্যবাহী উপাদান।', 'শিলাজিৎ: ঐতিহ্যবাহী প্রাকৃতিক উপাদান।'],
    ['কার্যকারিতা ও উপকারিতা (Benefits):', 'বৈশিষ্ট্য (Highlights):'],
    ['তাৎক্ষণিক শক্তি: শরীরের ক্লান্তি ও অবসাদ দূর করে দীর্ঘক্ষণ সতেজ রাখে।', 'প্রাকৃতিক স্বাদ: মধু ও ভেষজের মিশ্রণে স্বাভাবিক স্বাদ।'],
    ['সতেজ অনুভূতি: সারাদিন সক্রিয় ও সতেজ থাকতে সহায়ক।', 'সহজ ব্যবহার: প্রতিদিনের রুটিনে সহজে যোগ করা যায়।'],
    ['প্রফুল্ল মন: মনকে প্রফুল্ল রাখতে সহায়ক।', 'প্রাকৃতিক উপাদান: মধু, জাফরান ও দেশীয় ভেষজের মিশ্রণ।'],
  ],
};

// Slug is used in product links; the frontend redirects the old slug (config/redirects.js)
const SET = {
  'product:14': { productName: 'Herbal Honey Mix', slug: 'herbal-honey-mix' },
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
