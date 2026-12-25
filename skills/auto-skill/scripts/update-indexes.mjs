import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const KB_MAX_BYTES = 30 * 1024;
const EXP_MAX_BYTES = 10 * 1024;
const VALID_SKILL_WHITELIST = new Set([
  'grilling', 'impeccable', 'diagnosing-bugs', 'ponytail', 'auto-skill',
  'tdd', 'code-review', 'domain-modeling', 'research', 'prototype',
]);

function getArgValue(flag) {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : null;
}

function stripBom(s) {
  return s.charCodeAt(0) === 0xFEFF ? s.slice(1) : s;
}

function unquote(s) {
  const t = s.trim();
  return ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'")))
    ? t.slice(1, -1).trim()
    : t;
}

function parseList(val) {
  const t = val.trim();
  const inner = t.startsWith('[') && t.endsWith(']') ? t.slice(1, -1) : t;
  return inner.split(/[,，]/).map(unquote).filter(Boolean);
}

function parseFrontmatter(raw) {
  const text = stripBom(raw);
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { meta: null, body: text };

  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    const [, key, val] = kv;
    meta[key] = (key === 'keywords' || key === 'aliases' || val.trim().startsWith('['))
      ? parseList(val)
      : unquote(val);
  }
  return { meta, body: m[2] };
}

function cleanHeading(s) {
  return s.replace(/^[\p{Extended_Pictographic}\p{Emoji_Presentation}\uFE0F\u200D\s🔧🔍🏗️📐🎨💡🗑️🧭]+/u, '').trim();
}

function extractSections(body) {
  const out = [];
  for (const line of body.split(/\r?\n/)) {
    const m = line.match(/^##\s+(.+)$/);
    if (m) {
      const cleaned = cleanHeading(m[1]);
      if (cleaned) out.push(cleaned);
      if (out.length >= 12) break;
    }
  }
  return out;
}

function fallbackMeta(body, file) {
  const h = body.match(/^#{1,2}\s+(.+)$/m);
  const d = body.match(/\*\*日期[：:]\*\*\s*([0-9-]+)/) || body.match(/日期[：:]\s*([0-9-]+)/);
  const c = body.match(/\*\*情境[：:]\*\*\s*([^\r\n]+)/) || body.match(/情境[：:]\s*([^\r\n]+)/);
  const k = body.match(/\*\*keywords[：:]\*\*\s*([^\r\n]+)/i) || body.match(/keywords[：:]\s*([^\r\n]+)/i);
  return {
    title: h ? cleanHeading(h[1]) : file.replace(/\.md$/, ''),
    updated: d ? d[1].trim() : '',
    summary: c ? c[1].trim().slice(0, 140) : '',
    keywords: k ? parseList(k[1]) : [],
    status: 'active',
  };
}

function addSkillDirs(dir, targetSet) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) targetSet.add(e.name);
  }
}

function loadValidSkills(rootDir) {
  const valid = new Set(VALID_SKILL_WHITELIST);
  addSkillDirs(path.join(rootDir, '.agents', 'skills'), valid);
  addSkillDirs(path.join(os.homedir(), '.agents', 'skills'), valid);

  const skillsJson = path.join(rootDir, '.agents', 'skills.json');
  if (fs.existsSync(skillsJson)) {
    try {
      const cfg = JSON.parse(stripBom(fs.readFileSync(skillsJson, 'utf-8')));
      for (const entry of cfg.entries || []) {
        for (const id of entry.include_only || []) valid.add(id);
      }
    } catch { /* ignore malformed skills.json */ }
  }
  return valid;
}

function processDir(rootDir, dirName, validSkills, checkMode) {
  const dir = path.join(rootDir, dirName);
  if (!fs.existsSync(dir)) return { count: 0, warnings: [] };

  const isKb = dirName === 'knowledge-base';
  const maxBytes = isKb ? KB_MAX_BYTES : EXP_MAX_BYTES;
  const files = fs.readdirSync(dir, { withFileTypes: true })
    .filter(e => e.isFile() && e.name.endsWith('.md'))
    .map(e => e.name)
    .sort();

  const entries = [];
  const warnings = [];

  for (const file of files) {
    const raw = fs.readFileSync(path.join(dir, file), 'utf-8');
    const bytes = Buffer.byteLength(raw.replace(/\r\n/g, '\n'), 'utf-8');
    const { meta, body } = parseFrontmatter(raw);

    if (meta && (meta.status === 'archived' || meta.status === 'superseded')) {
      continue;
    }

    if (!meta) warnings.push(`[missing-frontmatter] ${dirName}/${file}`);
    const info = meta || fallbackMeta(body, file);

    for (const req of isKb ? ['title', 'domain', 'summary', 'keywords'] : ['title', 'summary', 'keywords']) {
      const val = info[req];
      if (!val || (Array.isArray(val) && val.length === 0)) {
        warnings.push(`[missing-${req}] ${dirName}/${file}`);
      }
    }

    if (bytes > maxBytes) {
      warnings.push(`[size-exceeded] ${dirName}/${file} (${(bytes / 1024).toFixed(1)} KB > ${maxBytes / 1024} KB)`);
    }

    const entry = {
      file,
      title: info.title || file.replace(/\.md$/, ''),
    };

    if (isKb) {
      entry.domain = info.domain || '';
    } else {
      const m = file.match(/^skill-(.+)\.md$/);
      const skillId = info.skillId || (m ? m[1] : '');
      if (!m || !validSkills.has(skillId)) {
        warnings.push(`[invalid-skill-name] ${dirName}/${file} (skillId="${skillId || 'none'}")`);
      }
      entry.skillId = skillId;
      if (Array.isArray(info.aliases) && info.aliases.length > 0) {
        entry.aliases = info.aliases;
      }
    }

    entry.updated = info.updated || '';
    entry.summary = info.summary || '';
    entry.keywords = Array.isArray(info.keywords) ? info.keywords : [];
    entry.sections = extractSections(body);
    entry.kb = Number((bytes / 1024).toFixed(1));
    entries.push(entry);
  }

  const idxPath = path.join(dir, '_index.json');
  let existing = null;
  if (fs.existsSync(idxPath)) {
    try {
      existing = JSON.parse(stripBom(fs.readFileSync(idxPath, 'utf-8')));
    } catch { /* treat as stale */ }
  }
  const isSameEntries = Boolean(
    existing &&
    existing.version === 2 &&
    existing.count === entries.length &&
    JSON.stringify(existing.entries) === JSON.stringify(entries)
  );

  if (checkMode) {
    if (!isSameEntries) {
      warnings.push(`[stale-index] ${dirName}/_index.json 與現行 .md 不一致，請執行 update-indexes.mjs 重建`);
    }
    console.log(`Checked ${dirName}/_index.json: ${entries.length} entries (read-only).`);
    return { count: entries.length, warnings };
  }

  if (isSameEntries) {
    console.log(`Unchanged ${dirName}/_index.json: ${entries.length} entries (skipped write).`);
    return { count: entries.length, warnings };
  }

  const out = {
    version: 2,
    generatedAt: new Date().toLocaleDateString('en-CA'),
    count: entries.length,
    entries,
  };
  const jsonText = JSON.stringify(out, null, 2).replace(
    /"(keywords|aliases)": \[\n([\s\S]*?)\n\s*\]/g,
    (_, k, body) => `"${k}": [${body.split('\n').map(s => s.trim()).join(' ')}]`
  ) + '\n';
  fs.writeFileSync(idxPath, jsonText, 'utf-8');
  console.log(`Updated ${dirName}/_index.json: ${entries.length} entries (${(Buffer.byteLength(jsonText) / 1024).toFixed(1)} KB).`);
  return { count: entries.length, warnings };
}

const rootDir = path.resolve(getArgValue('--root') || process.cwd());
const checkMode = process.argv.includes('--check');
const validSkills = loadValidSkills(rootDir);
const kbRes = processDir(rootDir, 'knowledge-base', validSkills, checkMode);
const expRes = processDir(rootDir, 'experience', validSkills, checkMode);
const allWarnings = [...kbRes.warnings, ...expRes.warnings];

if (allWarnings.length > 0) {
  console.warn(`\n⚠ Index warnings (${allWarnings.length}):`);
  for (const w of allWarnings) console.warn(`  - ${w}`);
  if (checkMode) process.exit(1);
} else {
  console.log('\n✅ Knowledge & experience index check passed with 0 warnings.');
}
