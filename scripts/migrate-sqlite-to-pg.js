'use strict';
// Copie une base SQLite existante (data.db) vers PostgreSQL / Supabase, en gardant les identifiants.
//   DATABASE_URL=postgresql://... node scripts/migrate-sqlite-to-pg.js [chemin/vers/data.db]
// (ou, avec un fichier .env contenant DATABASE_URL :  npm run migrate-sqlite)
// À lancer UNE fois, sur une base PostgreSQL vide. Les lignes déjà présentes sont ignorées.
require('../env');
const path = require('node:path');
if (!process.env.DATABASE_URL) { console.error('DATABASE_URL manquant (adresse de connexion Supabase).'); process.exit(1); }
const ew = process.emitWarning; process.emitWarning = (w, ...a) => { if (!/sqlite/i.test(String(w))) ew.call(process, w, ...a); };
const { DatabaseSync } = require('node:sqlite');
const db = require('../db');

const file = path.resolve(process.argv[2] || path.join(__dirname, '..', 'data.db'));
const src = new DatabaseSync(file, { readOnly: true });
const ORDER = ['users', 'sessions', 'activities', 'participants', 'messages', 'reports', 'blocks', 'feedback', 'email_tokens', 'notifications'];

(async () => {
  await db.ready;
  const total = {};
  await db.tx(async (t) => {
    for (const table of ORDER) {
      const cols = src.prepare(`SELECT name FROM pragma_table_info('${table}')`).all().map((c) => c.name);
      const rows = src.prepare(`SELECT * FROM ${table}`).all();
      const sql = `INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')}) ON CONFLICT DO NOTHING`;
      for (const r of rows) await t.run(sql, cols.map((c) => (r[c] === undefined ? null : r[c])));
      total[table] = rows.length;
    }
    // Les compteurs d'identifiants repartent après le plus grand identifiant copié.
    for (const table of ['users', 'activities', 'messages', 'reports', 'notifications']) {
      await t.run(`SELECT setval(pg_get_serial_sequence('${table}','id'), COALESCE((SELECT MAX(id) FROM ${table}), 1), (SELECT COUNT(*) > 0 FROM ${table}))`);
    }
  });
  console.log('Migration terminée :', Object.entries(total).map(([k, v]) => `${k} ${v}`).join(' · '));
  await db.close();
})().catch((e) => { console.error('Échec de la migration :', e.message); process.exit(1); });
