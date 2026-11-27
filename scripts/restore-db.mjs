import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const backupArg = process.argv[2];
if (!backupArg) {
  console.error('Usage: node scripts/restore-db.mjs <backup-file-path>');
  process.exit(1);
}

const backupPath = path.resolve(process.cwd(), backupArg);
const targetPath = process.env.RESERVE_DB_PATH || path.resolve(process.cwd(), 'data', 'reserve.db');

if (!fs.existsSync(backupPath)) {
  console.error(`Backup file not found: ${backupPath}`);
  process.exit(1);
}

// Verify integrity of backup before overwriting live DB
const checkDb = new DatabaseSync(backupPath, { readOnly: true });
const integrity = checkDb.prepare('PRAGMA integrity_check;').get();
checkDb.close();
if (!integrity || integrity.integrity_check !== 'ok') {
  console.error('Backup integrity check failed:', integrity);
  process.exit(1);
}

fs.mkdirSync(path.dirname(targetPath), { recursive: true });
for (const suffix of ['-wal', '-shm']) {
  const sidecar = `${targetPath}${suffix}`;
  if (fs.existsSync(sidecar)) fs.unlinkSync(sidecar);
}
fs.copyFileSync(backupPath, targetPath);
console.info(`Database restored cleanly from ${backupPath} to ${targetPath}`);
