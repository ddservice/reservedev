import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const canonicalDir = path.join(root, 'skills');
const targetRoots = [
  '.agents/skills',
  '.claude/skills',
  '.codex/skills',
  '.opencode/skills',
];

const errors = [];

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return null;
  const fm = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim();
      fm[k] = v;
    }
  }
  return { fm, body: match[2] };
}

function listFilesRecursive(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listFilesRecursive(full));
    else files.push(path.relative(dir, full).replace(/\\/g, '/'));
  }
  return files.sort();
}

const skills = fs
  .readdirSync(canonicalDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

if (skills.length === 0) {
  errors.push('No skill directories found in skills/');
}

for (const skill of skills) {
  const skillDir = path.join(canonicalDir, skill);
  const skillMdPath = path.join(skillDir, 'SKILL.md');
  if (!fs.existsSync(skillMdPath)) {
    errors.push(`${skill}: missing SKILL.md`);
    continue;
  }
  const content = fs.readFileSync(skillMdPath, 'utf8');
  const lines = content.split(/\r?\n/).length;
  if (lines > 500) {
    errors.push(`${skill}: SKILL.md exceeds 500 lines (${lines})`);
  }
  const parsed = parseFrontmatter(content);
  if (!parsed) {
    errors.push(`${skill}: invalid or missing YAML frontmatter`);
  } else {
    if (parsed.fm.name !== skill) {
      errors.push(`${skill}: frontmatter name "${parsed.fm.name}" does not match folder "${skill}"`);
    }
    if (!parsed.fm.description || parsed.fm.description.length < 20) {
      errors.push(`${skill}: description missing or too short`);
    }
    if (/\b(I can|You can use this)\b/i.test(parsed.fm.description || '')) {
      errors.push(`${skill}: description must be written in third person`);
    }
  }
  if (/\]\([^)]*\\[^)]*\)/.test(content)) {
    errors.push(`${skill}: contains Windows backslash path in markdown link`);
  }

  const canonicalFiles = listFilesRecursive(skillDir);
  for (const targetRel of targetRoots) {
    const targetDir = path.join(root, targetRel, skill);
    if (!fs.existsSync(targetDir)) {
      errors.push(`${targetRel}/${skill}: missing synced copy (run npm run skills:sync)`);
      continue;
    }
    const targetFiles = listFilesRecursive(targetDir);
    if (JSON.stringify(canonicalFiles) !== JSON.stringify(targetFiles)) {
      errors.push(`${targetRel}/${skill}: file list drift vs canonical skills/${skill}`);
      continue;
    }
    for (const relFile of canonicalFiles) {
      const a = fs.readFileSync(path.join(skillDir, relFile), 'utf8').replace(/\r\n/g, '\n');
      const b = fs.readFileSync(path.join(targetDir, relFile), 'utf8').replace(/\r\n/g, '\n');
      if (a !== b) {
        errors.push(`${targetRel}/${skill}/${relFile}: content out of sync with canonical skills/${skill}/${relFile}`);
      }
    }
  }
}

if (errors.length > 0) {
  console.error('Skill validation failed:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}

console.info(`Validated ${skills.length} canonical skills across ${targetRoots.length} synced discovery roots.`);
