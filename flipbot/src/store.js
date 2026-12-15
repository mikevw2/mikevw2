// Tiny JSON-file database. Fine for one person; writes are atomic (temp file + rename).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export function openStore(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, 'db.json');
  let db = { deals: [], seen: {}, inventory: [], scans: [] };
  if (fs.existsSync(file)) db = { ...db, ...JSON.parse(fs.readFileSync(file, 'utf8')) };

  const save = () => {
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, file);
  };

  return {
    get db() { return db; },
    save,
    newId: () => crypto.randomUUID(),
    hasSeen(id) { return Boolean(db.seen[id]); },
    markSeen(id) { db.seen[id] = Date.now(); },
    addDeal(deal) { db.deals.unshift(deal); db.deals = db.deals.slice(0, 300); },
    pruneSeen(days = 14) {
      const cutoff = Date.now() - days * 864e5;
      for (const [k, t] of Object.entries(db.seen)) if (t < cutoff) delete db.seen[k];
    },
  };
}
