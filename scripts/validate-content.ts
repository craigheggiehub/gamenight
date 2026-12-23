import fs from 'node:fs';
import path from 'node:path';
import { validateContentItems } from '../src/server/content';

const dir = path.resolve(process.cwd(), 'content');
const all: unknown[] = [];
const packFiles = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
for (const file of packFiles) {
  const raw = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  const items = Array.isArray(raw) ? raw : raw.items;
  for (const item of items) all.push(item);
}
const { accepted, rejected } = validateContentItems(all);
const byType: Record<string, number> = {};
for (const item of accepted) byType[item.gameType] = (byType[item.gameType] ?? 0) + 1;
console.log(`Loaded ${packFiles.length} pack files.`);
console.log(`Accepted: ${accepted.length}, rejected issues: ${rejected.length}`);
console.log('By game type:', byType);
if (rejected.length > 0) {
  for (const r of rejected.slice(0, 40)) console.log(` - [${r.id ?? r.index}] ${r.field}: ${r.message}`);
  process.exit(1);
}
