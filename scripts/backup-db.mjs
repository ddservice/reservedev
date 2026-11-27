import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dbPath = process.env.RESERVE_DB_PATH || path.resolve(process.cwd(), 'data', 'reserve.db');
const outArg = process.argv[2];
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const outPath = outArg
  ? path.resolve(process.cwd(), outArg)
  : path.resolve(process.cwd(), 'data', 'backups', `reserve-backup-${timestamp}.db`);

if (!fs.existsSync(dbPath)) {
  console.error(`Source database not found: ${dbPath}`);
  process.exit(1);
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
if (fs.existsSync(outPath)) fs.unlinkSync(outPath);

const db = new DatabaseSync(dbPath);
db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
db.prepare('VACUUM INTO ?').run(outPath);
db.close();

console.info(`Backup created: ${outPath}`);
