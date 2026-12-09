'use strict';
// Données de démo : quelques étudiants et activités pour ne jamais ouvrir une appli vide.
const crypto = require('node:crypto');
const db = require('./db');

async function run() {
  await db.ready;
  if ((await db.get('SELECT CAST(COUNT(*) AS INTEGER) AS n FROM users')).n > 0) return;
  const mk = (email, name, formation, interests) => {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync('demo1234', salt, 64).toString('hex');
    return db.insert('INSERT INTO users (email, pass_hash, salt, name, formation, interests, verified) VALUES (?,?,?,?,?,?,1)',
      [email, hash, salt, name, formation, JSON.stringify(interests)]);
  };
  const emma = await mk('emma@demo.fr', 'Emma', 'TC', ['cinema', 'sport', 'gaming', 'cafe']);
  const thomas = await mk('thomas@demo.fr', 'Thomas', 'Info', ['sport', 'gaming']);
  const sarah = await mk('sarah@demo.fr', 'Sarah', 'TC', ['cafe', 'cinema']);
  const lucas = await mk('lucas@demo.fr', 'Lucas', 'GEA', ['sport', 'jeux']);
  const camille = await mk('camille@demo.fr', 'Camille', 'CJ', ['exterieur', 'cafe']);
  const ines = await mk('ines@demo.fr', 'Inès', 'InfoCom', ['cinema', 'jeux']);

  // Prochain jour de la semaine à une heure donnée (UTC+1 approximatif -> on stocke en UTC).
  const next = (dayOffset, hour) => {
    const d = new Date(); d.setDate(d.getDate() + dayOffset); d.setHours(hour, 0, 0, 0); return d.toISOString();
  };
  const act = async (creator, title, category, offset, hour, place, max, description, members) => {
    const id = await db.insert('INSERT INTO activities (creator_id,title,category,starts_at,place,max_places,description) VALUES (?,?,?,?,?,?,?)',
      [creator, title, category, next(offset, hour), place, max, description]);
    for (const u of [creator, ...members]) await db.run('INSERT INTO participants (activity_id,user_id) VALUES (?,?) ON CONFLICT DO NOTHING', [id, u]);
    return id;
  };
  const bowling = await act(thomas, 'Bowling', 'sport', 3, 19, 'Bowling Grenoble', 10,
    'On va faire une partie de bowling. Tout le monde peut venir, même si vous ne connaissez personne.', [sarah, lucas, camille]);
  await act(sarah, 'Café', 'cafe', 1, 17, 'Centre-ville', null, 'Un café entre deux cours, venez comme vous êtes.', [camille]);
  await act(lucas, 'Foot', 'sport', 2, 18, 'Campus', 20, '', [thomas, ines]);
  await act(ines, 'Cinéma', 'cinema', 4, 20, 'Grenoble', 10, 'Film à choisir ensemble sur place.', [sarah, emma]);
  await act(camille, 'Sortie au parc', 'exterieur', 5, 14, 'Parc Paul Mistral', null, 'Pique-nique et frisbee.', [ines, lucas]);
  await act(emma, 'Révisions SQL', 'revisions', 1, 14, 'BU Droit-Lettres', 6, 'On révise les jointures ensemble.', [thomas]);
  const past = await act(lucas, 'Foot', 'sport', -4, 18, 'Campus', 20, '', [emma, thomas]);
  await db.run('INSERT INTO messages (activity_id,user_id,body) VALUES (?,?,?)', [bowling, sarah, 'On se retrouve directement devant ?']);
  await db.run('INSERT INTO messages (activity_id,user_id,body) VALUES (?,?,?)', [bowling, thomas, 'Oui, je serai là vers 18h50.']);
  void past;
}

module.exports = { run };
if (require.main === module) run().then(() => { console.log('Données de démo prêtes (mot de passe : demo1234).'); return db.close(); }).catch((e) => { console.error(e); process.exit(1); });
