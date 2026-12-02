/**
 * One-off content cleanup (2026-12-02): remove disease/blood-sugar claims from product copy,
 * rename the DIABETES category, rename product #42, and unpublish glucose meter/strip listings.
 *
 *   node scripts/remove-health-claims.js           # dry run
 *   node scripts/remove-health-claims.js --apply   # write (backup saved first)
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
  'product:6:description': [
    ['সুগার কেয়ার ও হাড়ের যত্ন', 'দৈনন্দিন পুষ্টি ও হাড়ের যত্ন'],
    ['🩸 <strong>DIA-3', '🌿 <strong>DIA-3'],
    ['nutrition ও sugar-care routine-এর', 'nutrition ও wellness routine-এর'],
  ],
  'product:5:description': [
    ['ডায়াবেটিসের পাশাপাশি অনেকেরই', 'অনেকেরই'],
    ['দৈনন্দিন sugar-care routine-এর অংশ', 'দৈনন্দিন wellness routine-এর অংশ'],
    ['sugar-care ও digestive wellness routine', 'daily ও digestive wellness routine'],
  ],
  'product:7:description': [
    ['1. *ডায়াবেটিস নিয়ন্ত্রণে সাহায্য করে*<br />~লাল চালের গ্লাইসেমিক ইনডেক্স কম, তাই রক্তে শর্করার মাত্রা ধীরে বাড়ে।',
     '1. *ধীরে ধীরে শক্তি দেয়*<br />\nলাল চালের গ্লাইসেমিক ইনডেক্স কম, তাই খাওয়ার পর শক্তি ধীরে ধীরে পাওয়া যায়।'],
  ],
  'product:20:description': [
    ['২ মাসের সুগার কেয়ার সাপোর্ট', '২ মাসের ওয়েলনেস সাপোর্ট'],
    ['ডায়াবেটিস কেয়ার ও শরীরের সার্বিক সুস্থতা', 'শরীরের সার্বিক সুস্থতা'],
    ['❤️ সুগার কেয়ারে সহায়ক', '❤️ দৈনন্দিন সুস্থতায় সহায়ক'],
    ['✔️ রক্তের সুগার স্বাভাবিক রাখতে সাহায্য করে', '✔️ দৈনন্দিন পুষ্টির যত্নে সহায়ক'],
  ],
  'product:18:description': [
    ['<strong>Sugar Control Support</strong>', '<strong>Healthy Sweetness</strong>'],
    ['✔️ রক্তে সুগার না বাড়িয়ে মিষ্টির স্বাদ উপভোগ', '✔️ চিনি ছাড়াই মিষ্টির স্বাদ উপভোগ'],
    ['<br />~✔️ ডায়াবেটিস ফ্রেন্ডলি', ''],
  ],
  'product:21:description': [
    ['দৈনন্দিন সুগার কেয়ার ও সার্বিক সুস্থতা', 'দৈনন্দিন পুষ্টি ও সার্বিক সুস্থতা'],
    ['❤️ সুগার কেয়ার সাপোর্ট', '❤️ দৈনন্দিন সুস্থতা সাপোর্ট'],
    ['✔️ রক্তের সুগার স্বাভাবিক রাখতে সহায়ক', '✔️ দৈনন্দিন পুষ্টির যত্নে সহায়ক'],
  ],
  'product:42:description': [
    ['২টি ফুল প্যাকের সঙ্গে ডায়াবেটিস মিটার ফ্রি!', '২টি ফুল প্যাকের সঙ্গে PCL Care মিটার ফ্রি!'],
    ['ডায়াবেটিস ব্যবস্থাপনায় সচেতনতা ও নিয়মিত রক্তে শর্করা পরীক্ষা অত্যন্ত গুরুত্বপূর্ণ। ', ''],
    ['১টি PCL Care Glucose Meter সম্পূর্ণ ফ্রি', '১টি PCL Care মিটার সম্পূর্ণ ফ্রি'],
    ['যা রক্তে শর্করা নিয়ন্ত্রণে সহায়ক ভূমিকা রাখার উদ্দেশ্যে তৈরি।', 'যা দৈনন্দিন সুস্থতার যত্নে তৈরি।'],
    ['সঙ্গে একটি Glucose Meter ফ্রি', 'সঙ্গে একটি PCL Care মিটার ফ্রি'],
    ['<br>- নিয়মিত রক্তে শর্করা পরীক্ষা করার সুবিধা', ''],
  ],
  'product:19:description': [
    ['সুগার কেয়ার সাপোর্ট', 'দৈনন্দিন সুস্থতা সাপোর্ট'],
    ['✔️ রক্তের সুগার ব্যালান্স রাখতে সহায়ক', '✔️ দৈনন্দিন পুষ্টির যত্নে সহায়ক'],
  ],
  'product:3:description': [
    ['সুগার কন্ট্রোল ও হাড়ের যত্ন', 'দৈনন্দিন পুষ্টি ও হাড়ের যত্ন'],
    ['🩸 DIA-3', '🌿 DIA-3'],
    ['যা রক্তে শর্করা নিয়ন্ত্রণে সহায়ক এবং ডায়াবেটিস ব্যবস্থাপনায় দৈনন্দিন সাপোর্ট দিতে পারে।', 'যা দৈনন্দিন পুষ্টির যত্নে সাপোর্ট দিতে পারে।'],
    ['✔️ রক্তে শর্করা নিয়ন্ত্রণে সাপোর্ট', '✔️ দৈনন্দিন পুষ্টির সাপোর্ট'],
    ['✔️ একই সাথে সুগার ও হাড়ের যত্ন', '✔️ একই সাথে পুষ্টি ও হাড়ের যত্ন'],
    ['সুগার কেয়ারের সাথে হাড়ের যত্নও', 'দৈনন্দিন পুষ্টির সাথে হাড়ের যত্নও'],
  ],
  'landingPage:1:subTitle': [
    ['দৈনন্দিন সুগার কেয়ার ও সার্বিক সুস্থতা', 'দৈনন্দিন পুষ্টি ও সার্বিক সুস্থতা'],
  ],
};

const SET = {
  'category:3': { name: 'HERBAL CARE', code: 'HERBAL_CARE' },
  'subCategory:3': { name: 'HERBAL CARE', code: 'SUB_HERBAL_CARE' },
  'product:42': { productName: 'DIA-3 2 Pack Combo with Free PCL Care Meter', slug: 'dia-3-2-pack-combo-free-pcl-care-meter' },
  'product:10': { visibility: 'unpublish' },
  'product:11': { visibility: 'unpublish' },
  'product:12': { visibility: 'unpublish' },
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
