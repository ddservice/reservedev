import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const canonicalDir = path.join(root, 'skills');
const targetRoots = [
  path.join(root, '.agents', 'skills'),
  path.join(root, '.claude', 'skills'),
  path.join(root, '.codex', 'skills'),
  path.join(root, '.opencode', 'skills'),
];

if (!fs.existsSync(canonicalDir)) {
  console.error('Canonical skills/ directory not found.');
  process.exit(1);
}

const skillNames = fs
  .readdirSync(canonicalDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

for (const targetRoot of targetRoots) {
  fs.mkdirSync(targetRoot, { recursive: true });
  for (const existing of fs.readdirSync(targetRoot, { withFileTypes: true })) {
    if (existing.isDirectory() && !skillNames.includes(existing.name)) {
      fs.rmSync(path.join(targetRoot, existing.name), { recursive: true, force: true });
    }
  }
  for (const skillName of skillNames) {
    const src = path.join(canonicalDir, skillName);
    const dst = path.join(targetRoot, skillName);
    fs.rmSync(dst, { recursive: true, force: true });
    fs.cpSync(src, dst, { recursive: true });
  }
}

console.info(`Synced ${skillNames.length} skills to ${targetRoots.length} discovery roots: ${skillNames.join(', ')}`);
