/**
 * Read-only scan: lists every DB field that mentions a health condition.
 * Usage: node scripts/scan-health-terms.js
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { PrismaClient, Prisma } = require('@prisma/client');

const TERMS = /diabet\w*|sugar|glucose|gluco\w*|insulin|blood\s*sugar|ডায়াবেটি\S*|ডায়বেটি\S*|সুগার\S*|শর্করা\S*|ইনসুলিন\S*|গ্লুকো\S*/gi;
const SKIP_MODELS = /order|cart|payment|transaction|log|session|otp|token|audit|missing|courier|notification|customer|user|admin|address|review|wishlist/i;

const prisma = new PrismaClient();
const lc = (s) => s.charAt(0).toLowerCase() + s.slice(1);

function hits(value, out = []) {
  if (typeof value === 'string') { for (const m of value.matchAll(TERMS)) out.push(m[0]); }
  else if (Array.isArray(value)) value.forEach((v) => hits(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => hits(v, out));
  return out;
}

(async () => {
  const report = [];
  for (const model of Prisma.dmmf.datamodel.models) {
    if (SKIP_MODELS.test(model.name)) continue;
    const id = model.fields.find((f) => f.isId);
    const fields = model.fields.filter((f) => f.kind === 'scalar' && (f.type === 'String' || f.type === 'Json'));
    if (!id || !fields.length) continue;
    const select = { [id.name]: true };
    fields.forEach((f) => (select[f.name] = true));
    const rows = await prisma[lc(model.name)].findMany({ select });
    for (const row of rows) {
      for (const f of fields) {
        const h = hits(row[f.name]);
        if (h.length) report.push({ model: model.name, id: row[id.name], field: f.name, terms: [...new Set(h.map((t) => t.toLowerCase()))], count: h.length, value: row[f.name] });
      }
    }
  }
  const out = path.join(__dirname, 'output');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'health-terms-scan.json'), JSON.stringify(report, null, 2));
  const summary = {};
  report.forEach((r) => { const k = `${r.model}.${r.field}`; summary[k] = (summary[k] || 0) + 1; });
  console.log(summary);
  console.log('total fields:', report.length, '-> scripts/output/health-terms-scan.json');
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
