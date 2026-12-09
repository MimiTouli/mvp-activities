'use strict';
// Outils d'administration en ligne de commande (le serveur peut rester allumé).
// Ils utilisent la même base que le serveur : SQLite (data.db) ou PostgreSQL si DATABASE_URL est défini.
//
//   node scripts/admin.js users                        liste des inscrits
//   node scripts/admin.js ban   email@x.fr "raison"    bannit un compte
//   node scripts/admin.js unban email@x.fr             lève le bannissement
//   node scripts/admin.js reset-password email@x.fr nouveau-mot-de-passe
//
// (raccourci : npm run users)
const crypto = require('node:crypto');
const ew = process.emitWarning; // masque l'avertissement « SQLite est expérimental »
process.emitWarning = (w, ...a) => { if (!/sqlite/i.test(String(w))) ew.call(process, w, ...a); };
const db = require('../db');

const fail = (msg) => { console.error(msg); process.exitCode = 1; };
const find = async (email) => {
  const u = await db.get('SELECT * FROM users WHERE email = ?', [String(email || '').trim().toLowerCase()]);
  if (!u) throw new Error('Aucun compte avec cet e-mail.');
  return u;
};

async function main() {
  await db.ready;
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd === 'users') {
    const rows = await db.all(`SELECT u.id, u.name, u.email, u.formation, u.created_at, u.banned,
      CAST((SELECT COUNT(*) FROM activities a WHERE a.creator_id = u.id) AS INTEGER) AS creees,
      CAST((SELECT COUNT(*) FROM participants p WHERE p.user_id = u.id) AS INTEGER) AS participations,
      CAST((SELECT COUNT(*) FROM reports r WHERE r.target_user_id = u.id) AS INTEGER) AS signalements
      FROM users u ORDER BY u.id`);
    console.log(`${rows.length} inscrit(s)\n`);
    for (const r of rows) {
      console.log(`#${r.id}  ${r.name} (${r.formation})  ${r.email}  inscrit le ${r.created_at.slice(0, 10)}` +
        `  | créées : ${r.creees}, participations : ${r.participations}, signalements reçus : ${r.signalements}` + (r.banned ? '  | BANNI' : ''));
    }
  } else if (cmd === 'ban') {
    const u = await find(args[0]); const reason = args.slice(1).join(' ');
    const now = new Date().toISOString();
    const n = await db.tx(async (t) => {
      await t.run('UPDATE users SET banned = 1, ban_reason = ? WHERE id = ?', [reason, u.id]);
      await t.run('DELETE FROM sessions WHERE user_id = ?', [u.id]); // déconnecté partout
      // Ses activités à venir sont annulées et les participants prévenus.
      const mine = await t.all('SELECT id, title FROM activities WHERE creator_id = ? AND cancelled = 0 AND starts_at >= ?', [u.id, now]);
      for (const a of mine) {
        await t.run('UPDATE activities SET cancelled = 1 WHERE id = ?', [a.id]);
        for (const p of await t.all('SELECT user_id FROM participants WHERE activity_id = ? AND user_id != ?', [a.id, u.id])) {
          await t.run('INSERT INTO notifications (user_id, activity_id, text) VALUES (?,?,?)', [p.user_id, a.id, `« ${a.title} » a été annulée`]);
        }
      }
      // Il disparaît des activités à venir auxquelles il participait.
      await t.run('DELETE FROM participants WHERE user_id = ? AND activity_id IN (SELECT id FROM activities WHERE starts_at >= ?)', [u.id, now]);
      return mine.length;
    });
    console.log(`${u.name} (${u.email}) est banni. ${n} activité(s) à venir annulée(s).`);
  } else if (cmd === 'unban') {
    const u = await find(args[0]);
    await db.run('UPDATE users SET banned = 0, ban_reason = NULL WHERE id = ?', [u.id]);
    console.log(`${u.name} (${u.email}) peut de nouveau se connecter.`);
  } else if (cmd === 'reset-password') {
    const u = await find(args[0]); const pw = args[1];
    if (!pw || pw.length < 8) throw new Error("Donne un nouveau mot de passe d'au moins 8 caractères.");
    const salt = crypto.randomBytes(16).toString('hex');
    await db.run('UPDATE users SET pass_hash = ?, salt = ? WHERE id = ?', [crypto.scryptSync(pw, salt, 64).toString('hex'), salt, u.id]);
    await db.run('DELETE FROM sessions WHERE user_id = ?', [u.id]);
    console.log(`Mot de passe de ${u.email} modifié. Transmets-le lui, il pourra le changer ensuite via « mot de passe oublié ».`);
  } else {
    console.log('Commandes : users | ban <email> "raison" | unban <email> | reset-password <email> <mot-de-passe>');
  }
  await db.close();
}
main().catch((e) => { fail(e.message); db.close().finally(() => process.exit(1)); });
