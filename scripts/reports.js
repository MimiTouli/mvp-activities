'use strict';
// Affiche les signalements (le plus récent en premier) : npm run reports
const db = require('../db');
(async () => {
  await db.ready;
  const rows = await db.all(`
    SELECT r.id, r.created_at, r.reason,
           rep.name AS signale_par, tu.name AS utilisateur_signale,
           a.title AS activite, a.id AS activite_id
    FROM reports r
    JOIN users rep ON rep.id = r.reporter_id
    LEFT JOIN users tu ON tu.id = r.target_user_id
    LEFT JOIN activities a ON a.id = r.target_activity_id
    ORDER BY r.id DESC LIMIT 100`);
  if (!rows.length) console.log('Aucun signalement.');
  for (const r of rows) {
    console.log(`#${r.id} · ${r.created_at} · par ${r.signale_par}` +
      (r.utilisateur_signale ? ` · contre ${r.utilisateur_signale}` : '') +
      (r.activite ? ` · activité « ${r.activite} » (#${r.activite_id})` : '') + `\n   « ${r.reason} »\n`);
  }
  await db.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
