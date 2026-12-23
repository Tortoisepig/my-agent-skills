import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let rootDir = process.cwd();
let searchAll = false;
const rawArgs = [];
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--root' && process.argv[i + 1]) {
    rootDir = path.resolve(process.argv[++i]);
  } else if (process.argv[i] === '--all') {
    searchAll = true;
  } else if (process.argv[i]) {
    rawArgs.push(process.argv[i]);
  }
}

if (rawArgs.length === 0) {
  console.log('用法: node search-kb.mjs [--root <專案路徑>] [--all] <關鍵字1> [關鍵字2 ...]');
  process.exit(0);
}

const terms = [...new Set(rawArgs.flatMap(a => a.split(/\s+/)).map(t => t.toLowerCase()).filter(Boolean))];
const results = [];

function resolveRoots() {
  if (!searchAll) return [[null, rootDir]];
  const globalDir = path.join(os.homedir(), '.agents');
  const regPath = path.join(globalDir, 'projects.json');
  const reg = fs.existsSync(regPath) ? JSON.parse(fs.readFileSync(regPath, 'utf-8')) : {};
  const list = [['global', globalDir]];
  for (const [name, candidates] of Object.entries(reg)) {
    const hit = Array.isArray(candidates) ? candidates.find(p => fs.existsSync(p)) : null;
    if (hit) list.push([name, hit]);
  }
  return list;
}

for (const [label, currentRoot] of resolveRoots()) {
  for (const dirName of ['knowledge-base', 'experience']) {
    const dir = path.join(currentRoot, dirName);
    if (!fs.existsSync(dir)) continue;

  let indexEntries = [];
  const idxPath = path.join(dir, '_index.json');
  if (fs.existsSync(idxPath)) {
    try {
      const idx = JSON.parse(fs.readFileSync(idxPath, 'utf-8'));
      indexEntries = Array.isArray(idx.entries) ? idx.entries : [];
    } catch { /* fallback below */ }
  }

  const metaMap = new Map(indexEntries.map(e => [e.file, e]));
  const files = fs.readdirSync(dir, { withFileTypes: true })
    .filter(e => e.isFile() && e.name.endsWith('.md'))
    .map(e => e.name);

  for (const file of files) {
    const lines = fs.readFileSync(path.join(dir, file), 'utf-8').split(/\r?\n/);
    const meta = metaMap.get(file);
    if (indexEntries.length > 0 && !meta) continue;

    const title = (meta?.title || file).toLowerCase();
    const keywords = (meta?.keywords || []).join(' ').toLowerCase();
    const summary = (meta?.summary || '').toLowerCase();
    const sections = (meta?.sections || []).join(' ').toLowerCase();

    let score = 0;
    let matchedTerms = 0;
    const snippets = [];

    for (const term of terms) {
      let termScore = 0;
      if (title.includes(term) || keywords.includes(term) || file.toLowerCase().includes(term)) termScore += 10;
      if (summary.includes(term) || sections.includes(term)) termScore += 6;

      let bodyHits = 0;
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].toLowerCase().includes(term)) {
          bodyHits++;
          if (snippets.length < 3 && !snippets.some(s => s.line === i + 1)) {
            snippets.push({ line: i + 1, text: lines[i].trim().slice(0, 110) });
          }
        }
      }
      termScore += Math.min(bodyHits, 10);
      if (termScore > 0) {
        matchedTerms++;
        score += termScore;
      }
    }

    if (score > 0) {
      if (matchedTerms > 1) score += matchedTerms * 8;
      results.push({
        path: label ? `[${label}] ${path.join(dir, file)}` : `${dirName}/${file}`,
        title: meta?.title || file,
        score,
        matchedTerms,
        snippets,
      });
    }
  }
  }
}

results.sort((a, b) => b.score - a.score || b.matchedTerms - a.matchedTerms);
const top = results.slice(0, 8);

if (top.length === 0) {
  console.log(`找不到符合 [${terms.join(', ')}] 的知識或經驗紀錄。`);
  process.exit(0);
}

for (const [idx, r] of top.entries()) {
  console.log(`${idx + 1}. [${r.score}分] ${r.path} — ${r.title}`);
  for (const s of r.snippets) {
    console.log(`   L${s.line}: ${s.text}`);
  }
}
