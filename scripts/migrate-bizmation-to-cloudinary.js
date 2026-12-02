/**
 * Move every image hosted on *.bizmation.xyz into Cloudinary and rewrite the
 * URLs in the database.
 *
 * It scans every model and every String / Json field in the Prisma schema, so
 * product images, variants, categories, banners, landing pages and image URLs
 * inside HTML descriptions are all covered.
 *
 * Usage (from herbalhub-server/):
 *   node scripts/migrate-bizmation-to-cloudinary.js            # dry run: report only, changes nothing
 *   node scripts/migrate-bizmation-to-cloudinary.js --apply    # upload to Cloudinary + update DB
 *
 * Env (from .env or the shell):
 *   DATABASE_URL
 *   CLOUDINARY_CLOUD_NAME      (same cloud the admin panel uploads to)
 *   CLOUDINARY_UPLOAD_PRESET   (unsigned preset, e.g. "herbalhub")
 *   CLOUDINARY_FOLDER          (optional, default "herbalhub/migrated")
 *
 * Safety:
 *   - Before any row is changed, its original values are appended to
 *     scripts/output/bizmation-backup-<timestamp>.json
 *   - Uploaded URLs are cached in scripts/output/bizmation-url-map.json, so a
 *     re-run resumes without uploading the same image twice.
 *   - A URL that fails to upload is left unchanged and listed at the end.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { PrismaClient, Prisma } = require('@prisma/client');

const APPLY = process.argv.includes('--apply');
const URL_RE = /https?:\/\/[a-z0-9.-]*bizmation\.xyz\/[^\s"'<>()\\]+/gi;
const OUT_DIR = path.join(__dirname, 'output');
const MAP_FILE = path.join(OUT_DIR, 'bizmation-url-map.json');
const BACKUP_FILE = path.join(OUT_DIR, `bizmation-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);

const prisma = new PrismaClient();

const delegateName = (model) => model.charAt(0).toLowerCase() + model.slice(1);

function findUrls(value, found) {
  if (typeof value === 'string') {
    for (const m of value.matchAll(URL_RE)) found.add(m[0]);
  } else if (Array.isArray(value)) {
    value.forEach((v) => findUrls(v, found));
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach((v) => findUrls(v, found));
  }
  return found;
}

function replaceUrls(value, map) {
  if (typeof value === 'string') return value.replace(URL_RE, (u) => map[u] || u);
  if (Array.isArray(value)) return value.map((v) => replaceUrls(v, map));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = replaceUrls(v, map);
    return out;
  }
  return value;
}

async function uploadToCloudinary(url) {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  const preset = process.env.CLOUDINARY_UPLOAD_PRESET;
  const form = new FormData();
  form.append('file', url); // Cloudinary fetches the remote URL itself
  form.append('upload_preset', preset);
  form.append('folder', process.env.CLOUDINARY_FOLDER || 'herbalhub/migrated');
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: 'POST', body: form });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.secure_url) throw new Error(json?.error?.message || `HTTP ${res.status}`);
  return json.secure_url;
}

async function scan() {
  const hits = []; // { model, idField, id, fields: { name: value } }
  for (const model of Prisma.dmmf.datamodel.models) {
    const idField = model.fields.find((f) => f.isId);
    if (!idField) continue;
    const textFields = model.fields.filter((f) => f.kind === 'scalar' && (f.type === 'String' || f.type === 'Json'));
    if (textFields.length === 0) continue;

    const select = { [idField.name]: true };
    textFields.forEach((f) => (select[f.name] = true));
    const rows = await prisma[delegateName(model.name)].findMany({ select });

    for (const row of rows) {
      const fields = {};
      for (const f of textFields) {
        if (findUrls(row[f.name], new Set()).size > 0) fields[f.name] = row[f.name];
      }
      if (Object.keys(fields).length) hits.push({ model: model.name, idField: idField.name, id: row[idField.name], fields });
    }
  }
  return hits;
}

async function main() {
  if (APPLY && (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_UPLOAD_PRESET)) {
    throw new Error('Set CLOUDINARY_CLOUD_NAME and CLOUDINARY_UPLOAD_PRESET before running with --apply');
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });

  console.log(APPLY ? '== APPLY mode: uploading and updating the database ==' : '== DRY RUN: nothing will be changed ==');
  const hits = await scan();
  const allUrls = new Set();
  hits.forEach((h) => findUrls(h.fields, allUrls));

  const perModel = {};
  hits.forEach((h) => {
    const key = `${h.model}.${Object.keys(h.fields).join(',')}`;
    perModel[key] = (perModel[key] || 0) + 1;
  });
  console.log('\nRows to change (model.fields: rows):');
  Object.entries(perModel).sort().forEach(([k, n]) => console.log(`  ${k}: ${n}`));
  console.log(`\nTotal rows: ${hits.length}   Unique image URLs: ${allUrls.size}`);

  if (!APPLY) {
    fs.writeFileSync(path.join(OUT_DIR, 'bizmation-dry-run.json'), JSON.stringify({ urls: [...allUrls], rows: hits.map(({ model, id, fields }) => ({ model, id, fields: Object.keys(fields) })) }, null, 2));
    console.log(`\nDetails written to scripts/output/bizmation-dry-run.json`);
    console.log('Run again with --apply to upload and update.');
    return;
  }

  // 1. Upload (resumable)
  const map = fs.existsSync(MAP_FILE) ? JSON.parse(fs.readFileSync(MAP_FILE, 'utf8')) : {};
  const failed = [];
  let i = 0;
  for (const url of allUrls) {
    i++;
    if (map[url]) continue;
    try {
      map[url] = await uploadToCloudinary(url);
      fs.writeFileSync(MAP_FILE, JSON.stringify(map, null, 2));
      console.log(`[${i}/${allUrls.size}] uploaded`);
    } catch (e) {
      failed.push({ url, error: e.message });
      console.log(`[${i}/${allUrls.size}] FAILED ${url}: ${e.message}`);
    }
  }

  // 2. Backup originals, then update rows
  fs.writeFileSync(BACKUP_FILE, JSON.stringify(hits, null, 2));
  let updated = 0;
  for (const h of hits) {
    const data = {};
    for (const [name, value] of Object.entries(h.fields)) {
      const next = replaceUrls(value, map);
      if (JSON.stringify(next) !== JSON.stringify(value)) data[name] = next;
    }
    if (!Object.keys(data).length) continue;
    await prisma[delegateName(h.model)].update({ where: { [h.idField]: h.id }, data });
    updated++;
  }

  console.log(`\nUpdated rows: ${updated}/${hits.length}`);
  console.log(`Backup of original values: ${path.relative(process.cwd(), BACKUP_FILE)}`);
  if (failed.length) {
    fs.writeFileSync(path.join(OUT_DIR, 'bizmation-failed.json'), JSON.stringify(failed, null, 2));
    console.log(`${failed.length} URL(s) failed and were left unchanged: scripts/output/bizmation-failed.json`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
