/**
 * Round 2 cleanup (2026-12-02): remove remaining disease/cure claims, rename Pain Relief,
 * Gasto Detox and Dexton, fix "Suppliment" spelling, unpublish Dexton + Skinobin.
 *
 *   node scripts/remove-health-claims-2.js           # dry run
 *   node scripts/remove-health-claims-2.js --apply   # write (backup saved first)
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
  'product:13:description': [
    ['Pain Relief (ব্যথা নিরাময় তেল) - ১০০%', 'Herbal Massage Oil (হারবাল ম্যাসাজ অয়েল) - ১০০%'],
    ['দীর্ঘদিনের পুরনো জয়েন্ট পেইন, হাড়ের ব্যথা কিংবা মাংসপেশির টান থেকে মুক্তি পেতে Pain Relief তেল একটি অত্যন্ত কার্যকরী সমাধান।', 'দৈনন্দিন ক্লান্তির পর আরামদায়ক মালিশের জন্য Herbal Massage Oil একটি প্রাকৃতিক ভেষজ তেল।'],
    ['যা শরীরের গভীরে পৌঁছে দ্রুত ব্যথা উপশম করে।', 'যা মালিশের পর শরীরে আরাম ও স্বস্তির অনুভূতি দেয়।'],
    ['Fast Action: ব্যথার স্থানে মালিশ করার সাথে সাথেই কাজ শুরু করে।', 'Easy Massage: সহজে ত্বকে মিশে যায়, মালিশ করতে আরামদায়ক।'],
    ['Deep Relief: এটি ত্বকের গভীরে গিয়ে হাড় ও জয়েন্টের ব্যথা নিরাময় করে।', 'Warm Comfort: ভেষজ উপাদানের উষ্ণতা শরীরে আরামের অনুভূতি দেয়।'],
    ['শরীরের ব্যথার স্থানে আলতো করে মালিশ করুন', 'প্রয়োজনীয় স্থানে আলতো করে মালিশ করুন'],
  ],
  'product:17:description': [
    ['প্রাকৃতিক উপায়ে গ্যাস্ট্রিকের স্থায়ী সমাধান', 'হজমের যত্নে প্রাকৃতিক ভেষজ মিশ্রণ'],
    ['গ্যাস্ট্রিক, বদহজম এবং পেটের যাবতীয় অস্বস্তি দূর করতে Gastro Detox একটি অত্যন্ত কার্যকরী এবং ১০০% প্রাকৃতিক ভেষজ মিশ্রণ।', 'দৈনন্দিন হজমের যত্নে Gastro Detox একটি ১০০% প্রাকৃতিক ভেষজ মিশ্রণ।'],
    ['যা কোনো পার্শ্বপ্রতিক্রিয়া ছাড়াই আপনার হজম প্রক্রিয়াকে উন্নত করে।', 'যা আপনার দৈনন্দিন হজমের রুটিনে সহায়ক।'],
    ['প্রাকৃতিক নিরাময়: গ্যাস্ট্রিকের সমস্যাকে প্রাকৃতিকভাবে নির্মূল করতে সাহায্য করে (Cure Gastric Naturally)।', 'প্রাকৃতিক উপাদান: বাছাইকৃত ভেষজ দিয়ে তৈরি দৈনন্দিন হজমের সাপোর্ট।'],
    ['হজম শক্তি বৃদ্ধি: বদহজম দূর করে খাবার দ্রুত হজম হতে সহায়তা করে।', 'হজমে সহায়ক: খাবার হজমের স্বাভাবিক প্রক্রিয়ায় সহায়তা করে।'],
    ['পেট পরিষ্কার রাখা: শরীর থেকে টক্সিন বের করে দিয়ে পেট হালকা ও সতেজ রাখে।', 'হালকা অনুভূতি: পেট হালকা ও সতেজ রাখতে সহায়ক।'],
    ['অস্বস্তি দূর: পেটে গ্যাস জমা, বুক জ্বালাপোড়া এবং পেট ফাঁপা কমিয়ে আনে।', 'আরামদায়ক: খাবারের পর পেটের আরামে সহায়ক।'],
  ],
  'product:14:description': [
    ['শরীরের রোগ প্রতিরোধ ক্ষমতা বৃদ্ধিতে এবং জীবনীশক্তি বজায় রাখতে সাহায্য করে।', 'দৈনন্দিন জীবনীশক্তি বজায় রাখতে সাহায্য করে।'],
    ['কালোজিরা: সব রোগের মহৌষধ হিসেবে পরিচিত।', 'কালোজিরা: ঐতিহ্যবাহী পুষ্টিকর ভেষজ উপাদান।'],
    ['শিলাজিৎ: শারীরিক সক্ষমতা ও স্ট্যামিনা বাড়াতে সাহায্য করে।', 'শিলাজিৎ: দৈনন্দিন এনার্জির জন্য ঐতিহ্যবাহী উপাদান।'],
    ['রতন, সাদা তিল ও অশ্বগন্ধা: পেশী ও স্নায়ুর শক্তি বৃদ্ধিতে অত্যন্ত কার্যকর।', 'রতন, সাদা তিল ও অশ্বগন্ধা: পুষ্টিকর ভেষজ উপাদান।'],
    ['রোগ প্রতিরোধ ক্ষমতা: শরীরের ইমিউন সিস্টেমকে শক্তিশালী করতে সাহায্য করে।', 'দৈনন্দিন পুষ্টি: প্রাকৃতিক উপাদানে দৈনন্দিন পুষ্টির যোগান দেয়।'],
    ['স্ট্যামিনা বৃদ্ধি: শারীরিক দুর্বলতা কাটিয়ে স্ট্যামিনা ও ভাইটালিটি বাড়ায়।', 'সতেজ অনুভূতি: সারাদিন সক্রিয় ও সতেজ থাকতে সহায়ক।'],
    ['মানসিক স্বাস্থ্য: দুশ্চিন্তা কমিয়ে মনকে প্রফুল্ল রাখতে সহায়তা করে।', 'প্রফুল্ল মন: মনকে প্রফুল্ল রাখতে সহায়ক।'],
  ],
  'product:15:description': [
    ['শরীরে ক্যালসিয়ামের ঘাটতি দূর করে হাড়ের ঘনত্ব বাড়াতে সাহায্য করে।', 'শরীরে ক্যালসিয়ামের যোগান দিয়ে হাড় মজবুত রাখতে সাহায্য করে।'],
    ['অস্টিওপোরোসিস প্রতিরোধ: বয়সজনিত কারণে হাড় ক্ষয় হওয়া বা অস্টিওপোরোসিস ঝুঁকি কমায়।', 'হাড়ের যত্ন: বয়স বাড়ার সাথে হাড়ের স্বাভাবিক যত্নে সহায়ক।'],
    ['হাড় ভাঙা প্রতিরোধ (Bone Fracture Prevention): হাড়কে অধিকতর শক্তিশালী করে তোলে, ফলে হাড় ভাঙার ঝুঁকি হ্রাস পায়।', 'মজবুত হাড় (Strong Bones): হাড় ও দাঁত মজবুত রাখতে সহায়তা করে।'],
    ['জয়েন্টের সুস্থতা: হাড়ের সন্ধিস্থল বা জয়েন্টের ব্যথা উপশমে সহায়ক।', 'সক্রিয় জীবন: দৈনন্দিন চলাফেরায় সক্রিয় থাকতে সহায়ক।'],
  ],
  'product:16:description': [
    ['প্রিমিয়াম ইউনানি মেডিসিন, যা মূলত মস্তিষ্কের কার্যক্ষমতা বৃদ্ধি এবং মানসিক প্রশান্তি প্রদানের জন্য তৈরি।', 'প্রিমিয়াম ইউনানি ফর্মুলা, যা মনোযোগ ও মানসিক প্রশান্তির জন্য তৈরি।'],
    ['যা রক্ত সঞ্চালন উন্নত করতে এবং মানসিক ক্লান্তি দূর করতে বিশ্বজুড়ে স্বীকৃত।', 'যা বিশ্বজুড়ে পরিচিত একটি ভেষজ উপাদান।'],
    ['রক্ত প্রবাহ নিয়ন্ত্রক: শরীরের রক্ত সঞ্চালন স্বাভাবিক ও নিয়ন্ত্রিত রাখতে সাহায্য করে।', 'সতেজ মন: দৈনন্দিন মানসিক সতেজতায় সহায়ক।'],
    ['স্মৃতিশক্তি ও বুদ্ধিমত্তা: অকাল বুদ্ধি হ্রাস রোধ করে এবং মস্তিষ্কের কার্যকারিতা সচল রাখে।', 'মনোযোগ: কাজে মনোযোগ ধরে রাখতে সহায়ক।'],
    ['<br />~শ্রবণ ও দৃষ্টিশক্তি: শ্রবণশক্তি ও দৃষ্টিশক্তির দুর্বলতা দূর করতে সহায়ক ভূমিকা পালন করে।<br />~রক্তনালীর সমস্যা: মস্তিষ্ক ও প্রান্তীয় রক্তনালীর বিভিন্ন সমস্যা সমাধানে কার্যকরী।', ''],
  ],
  'product:7:description': [
    ['2. *ওজন কমাতে সহায়ক*', '2. *দীর্ঘক্ষণ পেট ভরা রাখে*'],
    ['3. *হৃদরোগের ঝুঁকি কমায়*<br />~লাল চালের অ্যান্টিঅক্সিডেন্ট ও ম্যাগনেশিয়াম হার্টের জন্য উপকারী।', '3. *অ্যান্টিঅক্সিডেন্ট সমৃদ্ধ*<br />\nলাল চালে প্রাকৃতিক অ্যান্টিঅক্সিডেন্ট ও ম্যাগনেশিয়াম রয়েছে।'],
    ['4. *রক্তস্বল্পতা দূর করে*<br />~এতে থাকা আয়রন রক্তে হিমোগ্লোবিন বৃদ্ধি করতে সাহায্য করে।', '4. *আয়রনের উৎস*<br />\nএতে প্রাকৃতিকভাবে আয়রন রয়েছে।'],
    ['উচ্চমাত্রার ফাইবার কোষ্ঠকাঠিন্য কমায় ও হজম প্রক্রিয়া ঠিক রাখে।', 'উচ্চমাত্রার ফাইবার স্বাভাবিক হজম প্রক্রিয়ায় সহায়ক।'],
    ['6. *ইমিউন সিস্টেম শক্তিশালী করে*', '6. *ভিটামিন ও মিনারেল সমৃদ্ধ*'],
    ['ভিটামিন বি, জিঙ্ক, আয়রন দেহের রোগ প্রতিরোধ ক্ষমতা বাড়ায়।', 'ভিটামিন বি, জিঙ্ক ও আয়রনের প্রাকৃতিক উৎস।'],
    ['9. *রক্তচাপ নিয়ন্ত্রণে সহায়ক*<br />~পটাশিয়াম সমৃদ্ধ হওয়ায় শরীরের সোডিয়াম ব্যালেন্স নিয়ন্ত্রণ করে রক্তচাপ কমায়।', '9. *পটাশিয়াম সমৃদ্ধ*<br />\nএতে প্রাকৃতিকভাবে পটাশিয়াম রয়েছে।'],
  ],
  'product:20:description': [
    ['✔️ ওজন ও কোলেস্টেরল কেয়ারে সহায়ক', '✔️ স্বাস্থ্যকর জীবনযাপনে সহায়ক'],
    ['✔️ হার্টের স্বাভাবিক কার্যকারিতা বজায় রাখতে সাহায্য করে', '✔️ দৈনন্দিন সতেজতা বজায় রাখতে সহায়ক'],
  ],
  'product:21:description': [
    ['✔️ ওজন ও কোলেস্টেরল কেয়ারে সহায়ক', '✔️ স্বাস্থ্যকর জীবনযাপনে সহায়ক'],
    ['✔️ হার্টের স্বাভাবিক কার্যকারিতা বজায় রাখতে সহায়তা করে', '✔️ দৈনন্দিন সতেজতা বজায় রাখতে সহায়ক'],
  ],
  'product:5:description': [
    ['অনেকেরই গ্যাস্ট্রিক, অম্বল, পেট ফাঁপা বা হজমের অস্বস্তি নিয়ে দৈনন্দিন জীবনে ভোগান্তি হয়। তাই Herbal Hub', 'হজমের যত্ন আর দৈনন্দিন পুষ্টি একসাথে রাখতে Herbal Hub'],
    ['যা গ্যাস্ট্রিক ও হজমের যত্নের জন্য তৈরি', 'যা দৈনন্দিন হজমের যত্নের জন্য তৈরি'],
  ],
};

const SET = {
  'product:13': { productName: 'Herbal Massage Oil 200gm', slug: 'herbal-massage-oil-200gm' },
  'product:17': { productName: 'Gastro Detox 100gm', slug: 'gastro-detox-100gm' },
  'product:8': { productName: 'Dexton Herbal Syrup', slug: 'dexton-herbal-syrup', visibility: 'unpublish' },
  'product:9': { visibility: 'unpublish' },
  'category:4': { name: 'Natural Supplement' },
  'subCategory:4': { name: 'Natural Supplement' },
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
