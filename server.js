'use strict';
require('./env');
// MVP "Activités entre étudiants" — serveur HTTP Node sans dépendances.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// node:sqlite (mode SQLite, sans DATABASE_URL) n'est disponible sans option qu'à partir de Node 22.13.
if (!process.env.DATABASE_URL) {
  const [maj, min] = process.versions.node.split('.').map(Number);
  if (maj < 22 || (maj === 22 && min < 13)) {
    console.error(`\nNode.js 22.13 ou plus récent est requis (tu as ${process.versions.node}).\nInstalle la version LTS sur https://nodejs.org puis relance.\n`);
    process.exit(1);
  }
}
const db = require('./db');
const mailer = require('./mailer');

const PORT = Number(process.env.PORT) || 3000;
const BASE_URL = (process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, ''); // pour les liens des e-mails
const DEV = process.env.DEV === '1' || process.argv.includes('--dev');
// Restriction des adresses e-mail à l'inscription.
//  - Par défaut : TOUTES les adresses sont acceptées.
//  - Pour réserver l'appli aux étudiants : ALLOWED_DOMAINS=etu.univ-grenoble-alpes.fr,univ-grenoble-alpes.fr
// Les adresses de ces domaines reçoivent le badge « Adresse universitaire » sur le profil.
const UNIV_DOMAINS = ['etu.univ-grenoble-alpes.fr', 'univ-grenoble-alpes.fr'];
const ALLOWED_DOMAINS = (process.env.ALLOWED_DOMAINS || '*').split(',').map((s) => s.trim().toLowerCase());
const ALLOW_ALL = ALLOWED_DOMAINS.includes('*');
const PUBLIC_DIR = path.join(__dirname, 'public');

const MAX_UPCOMING = 10; // activités à venir qu'un même étudiant peut organiser en même temps
const CATEGORIES = ['cafe', 'cinema', 'sport', 'gaming', 'jeux', 'revisions', 'exterieur', 'sorties', 'autre'];
const FORMATIONS = ['CJ', 'CS', 'GEA', 'InfoCom', 'Info', 'SD', 'TC'];

// ---------- utilitaires ----------
class HttpError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

// ---------- limitation de tentatives (en mémoire, par IP / par clé) ----------
const hits = new Map();
function limit(key, max, windowMs) {
  if (process.env.RATE_LIMIT === '0') return;
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) throw new HttpError(429, 'Trop de tentatives, réessaie dans quelques minutes');
  arr.push(now);
  hits.set(key, arr);
}
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.some((t) => now - t < 3600e3)) hits.delete(k); }, 600e3).unref();
function clientIp(req) {
  if (process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-for']) return String(req.headers['x-forwarded-for']).split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

// ---------- jetons e-mail (mot de passe oublié) ----------
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
async function makeToken(userId, kind, ttlMs) {
  const token = crypto.randomBytes(32).toString('hex');
  await db.run('DELETE FROM email_tokens WHERE user_id = ? AND kind = ?', [userId, kind]);
  await db.run('INSERT INTO email_tokens (token_hash, user_id, kind, expires_at) VALUES (?,?,?,?)',
    [sha256(token), userId, kind, new Date(Date.now() + ttlMs).toISOString()]);
  return token;
}
async function consumeToken(token, kind) {
  const row = await db.get('SELECT * FROM email_tokens WHERE token_hash = ? AND kind = ?', [sha256(String(token || '')), kind]);
  if (!row || row.expires_at < new Date().toISOString()) throw new HttpError(400, 'Ce lien est invalide ou a expiré');
  await db.run('DELETE FROM email_tokens WHERE token_hash = ?', [row.token_hash]);
  return row.user_id;
}
function mailAsync(msg) { mailer.send(msg).catch((e) => console.error('[mail]', e.message)); }
const bad = (m) => new HttpError(400, m);

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}
function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
// Connexion « comme un compte normal » : l'étudiant reste connecté tant qu'il utilise l'appli, jusqu'à ce qu'il se déconnecte lui-même.
// La durée est renouvelée à chaque visite (au plus une fois par jour). 400 jours = maximum que les navigateurs acceptent pour un cookie :
// quelqu'un qui n'ouvre pas l'appli pendant plus de 400 jours devra se reconnecter.
const SESSION_MS = 400 * 24 * 3600e3;
const sessionCookie = (token) => `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MS / 1000}${process.env.COOKIE_SECURE === '1' ? '; Secure' : ''}`;
async function currentUser(req) {
  const token = parseCookies(req).sid;
  if (!token) return null;
  const since = new Date(Date.now() - SESSION_MS).toISOString();
  // un compte banni ou une session de plus de 30 jours est traité comme déconnecté
  return (await db.get('SELECT u.*, s.created_at AS session_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.created_at > ? AND u.banned = 0', [token, since])) || null;
}
function publicUser(u) {
  return { id: u.id, name: u.name, formation: u.formation };
}
function me(u) {
  return { ...publicUser(u), email: u.email, verified: !!u.verified, interests: JSON.parse(u.interests) };
}
function str(v, max, field) {
  if (typeof v !== 'string') throw bad(`Champ invalide : ${field}`);
  const s = v.trim();
  if (!s) throw bad(`Champ obligatoire : ${field}`);
  if (s.length > max) throw bad(`${field} est trop long (max ${max})`);
  return s;
}
// `q` = `db` (hors transaction) ou `t` (dans db.tx) : même API.
const notify = (q, userId, activityId, text) => q.run('INSERT INTO notifications (user_id, activity_id, text) VALUES (?,?,?)', [userId, activityId, text]);
const blockedIds = async (q, userId) => (await q.all(
  'SELECT blocked_id AS id FROM blocks WHERE blocker_id = ? UNION SELECT blocker_id FROM blocks WHERE blocked_id = ?', [userId, userId])).map((r) => r.id);
const otherParticipants = (q, activityId, exceptUserId) => q.all('SELECT user_id FROM participants WHERE activity_id = ? AND user_id != ?', [activityId, exceptUserId]);
// Identifiants reçus de l'extérieur : toujours des entiers valides (PostgreSQL refuse le reste avec une erreur 500).
const intId = (v, msg = 'Introuvable') => { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 2147483647) throw new HttpError(404, msg); return n; };
const optInt = (v) => { if (!v) return null; const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 2147483647) throw bad('Identifiant invalide'); return n; };

// ---------- lecture d'activités ----------
// Le premier « ? » est l'identifiant de l'utilisateur qui regarde (champ « joined »).
const ACTIVITY_SELECT = `
  SELECT a.*, u.name AS creator_name, u.formation AS creator_formation,
    CAST((SELECT COUNT(*) FROM participants p WHERE p.activity_id = a.id) AS INTEGER) AS count,
    CASE WHEN EXISTS(SELECT 1 FROM participants p WHERE p.activity_id = a.id AND p.user_id = ?) THEN 1 ELSE 0 END AS joined
  FROM activities a JOIN users u ON u.id = a.creator_id`;

function shapeActivity(r) {
  return {
    id: r.id, title: r.title, category: r.category, starts_at: r.starts_at, place: r.place,
    max_places: r.max_places, description: r.description, cancelled: !!r.cancelled,
    creator: { id: r.creator_id, name: r.creator_name, formation: r.creator_formation },
    count: r.count, joined: !!r.joined, full: r.max_places != null && r.count >= r.max_places,
  };
}

// ---------- routes ----------
const routes = [];
function route(method, pattern, handler, { auth = true } = {}) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, re, keys, handler, auth });
}

// Vérification d'adresse e-mail : désactivée par défaut, activée avec REQUIRE_EMAIL_VERIFICATION=1 (lue à chaque requête).
const needVerify = () => process.env.REQUIRE_EMAIL_VERIFICATION === '1';
async function sendVerification(u) {
  const token = await makeToken(u.id, 'verify', 24 * 3600e3);
  mailAsync({ to: u.email, subject: 'Confirme ton adresse e-mail',
    text: `Salut ${u.name},\n\nPour activer ton compte, ouvre ce lien :\n${BASE_URL}/#/verify/${token}\n\nCe lien est valable 24 h. Si tu n'as pas créé de compte, ignore ce message.` });
}

route('POST', '/api/register', async (req, res, { req: rq, body }) => {
  limit(`reg:${clientIp(rq)}`, 10, 3600e3);
  const email = str(body.email, 120, 'e-mail').toLowerCase();
  const password = str(body.password, 200, 'mot de passe');
  const name = str(body.name, 40, 'prénom');
  const formation = str(body.formation, 20, 'formation');
  if (body.accepted !== true) throw bad('Accepte les règles d\'utilisation et la politique de confidentialité pour continuer');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw bad('E-mail invalide');
  if (password.length < 8) throw bad('Mot de passe : 8 caractères minimum');
  if (!FORMATIONS.includes(formation)) throw bad('Formation invalide');
  const domainOk = (ALLOW_ALL ? UNIV_DOMAINS : ALLOWED_DOMAINS).some((d) => email.endsWith('@' + d));
  if (!DEV && !ALLOW_ALL && !domainOk) throw bad('Utilise ton adresse universitaire (ex. prenom.nom@etu.univ-grenoble-alpes.fr)');
  if (await db.get('SELECT 1 AS x FROM users WHERE email = ?', [email])) throw bad('Un compte existe déjà avec cet e-mail');
  const salt = crypto.randomBytes(16).toString('hex');
  // Pas de confirmation par e-mail : l'accès est immédiat. `verified` = l'adresse est bien une adresse universitaire autorisée.
  let id;
  try {
    id = await db.insert('INSERT INTO users (email, pass_hash, salt, name, formation, verified, terms_accepted_at, email_confirmed) VALUES (?,?,?,?,?,?,?,?)',
      [email, hashPassword(password, salt), salt, name, formation, domainOk ? 1 : 0, new Date().toISOString(), needVerify() ? 0 : 1]);
  } catch (e) {
    if (/unique|23505/i.test(String(e.message) + String(e.code))) throw bad('Un compte existe déjà avec cet e-mail'); // deux inscriptions simultanées
    throw e;
  }
  if (needVerify()) { // l'adresse doit être confirmée avant la première connexion
    await sendVerification({ id, email, name });
    return { status: 202, data: { pending: true, email } };
  }
  return startSession(res, id, 201);
}, { auth: false });

route('POST', '/api/login', async (req, res, { req: rq, body }) => {
  const email = str(body.email, 120, 'e-mail').toLowerCase();
  const password = str(body.password, 200, 'mot de passe');
  limit(`login:${clientIp(rq)}`, 20, 15 * 60e3);
  limit(`loginE:${email}`, 8, 15 * 60e3);
  const u = await db.get('SELECT * FROM users WHERE email = ?', [email]);
  const calc = Buffer.from(hashPassword(password, u ? u.salt : '0'.repeat(32)), 'hex'); // même coût si le compte n'existe pas
  const ok = u && crypto.timingSafeEqual(calc, Buffer.from(u.pass_hash, 'hex'));
  if (!ok) throw new HttpError(401, 'E-mail ou mot de passe incorrect');
  if (u.banned) throw new HttpError(403, 'Ce compte a été suspendu.');
  if (!u.email_confirmed) throw new HttpError(403, 'Confirme ton adresse e-mail : clique sur le lien reçu par e-mail.', 'unconfirmed');
  return startSession(res, u.id, 200);
}, { auth: false });

// Mot de passe oublié : réponse identique que le compte existe ou non (pas de fuite d'information).
route('POST', '/api/forgot', async (req, res, { req: rq, body }) => {
  limit(`forgot:${clientIp(rq)}`, 5, 15 * 60e3);
  const email = str(body.email, 120, 'e-mail').toLowerCase();
  const u = await db.get('SELECT * FROM users WHERE email = ?', [email]);
  if (u) {
    const token = await makeToken(u.id, 'reset', 3600e3);
    mailAsync({ to: u.email, subject: 'Réinitialise ton mot de passe',
      text: `Salut ${u.name},\n\nPour choisir un nouveau mot de passe :\n${BASE_URL}/#/reset/${token}\n\nCe lien est valable 1 h. Si tu n'as rien demandé, ignore ce message.` });
  }
  return { ok: true };
}, { auth: false });

route('POST', '/api/reset', async (req, res, { body }) => {
  const password = str(body.password, 200, 'mot de passe');
  if (password.length < 8) throw bad('Mot de passe : 8 caractères minimum');
  const uid = await consumeToken(body.token, 'reset');
  const salt = crypto.randomBytes(16).toString('hex');
  await db.tx(async (t) => {
    await t.run('UPDATE users SET pass_hash = ?, salt = ? WHERE id = ?', [hashPassword(password, salt), salt, uid]);
    await t.run('DELETE FROM sessions WHERE user_id = ?', [uid]); // déconnecte tous les appareils
  });
  return { ok: true };
}, { auth: false });

async function startSession(res, userId, status) {
  const token = crypto.randomBytes(32).toString('hex');
  await db.run('INSERT INTO sessions (token, user_id) VALUES (?,?)', [token, userId]);
  res.setHeader('Set-Cookie', sessionCookie(token)); // Secure si COOKIE_SECURE=1 (à activer derrière HTTPS)
  const u = await db.get('SELECT * FROM users WHERE id = ?', [userId]);
  return { status, data: me(u) };
}

route('POST', '/api/verify', async (req, res, { req: rq, body }) => {
  limit(`verify:${clientIp(rq)}`, 20, 15 * 60e3);
  const uid = await consumeToken(body.token, 'verify');
  const u = await db.get('SELECT * FROM users WHERE id = ?', [uid]);
  if (!u) throw new HttpError(400, 'Ce lien est invalide ou a expiré');
  if (u.banned) throw new HttpError(403, 'Ce compte a été suspendu.');
  await db.run('UPDATE users SET email_confirmed = 1 WHERE id = ?', [uid]);
  return startSession(res, uid, 200);
}, { auth: false });

// Renvoi du lien de confirmation : réponse identique que le compte existe ou non.
route('POST', '/api/resend-verification', async (req, res, { req: rq, body }) => {
  limit(`resend:${clientIp(rq)}`, 5, 15 * 60e3);
  const email = str(body.email, 120, 'e-mail').toLowerCase();
  limit(`resendE:${email}`, 3, 3600e3);
  const u = await db.get('SELECT * FROM users WHERE email = ?', [email]);
  if (u && !u.email_confirmed && !u.banned) await sendVerification(u);
  return { ok: true };
}, { auth: false });

route('POST', '/api/logout', async (req, res) => {
  const t = parseCookies(req).sid;
  if (t) await db.run('DELETE FROM sessions WHERE token = ?', [t]);
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  return { ok: true };
}, { auth: false });

route('GET', '/api/me', (req, res, { user }) => me(user));

// Suppression du compte (droit à l'effacement) : demande le mot de passe, annule les activités à venir
// (participants prévenus), puis supprime le compte et tout ce qui en dépend (participations, messages, signalements envoyés, blocages…).
route('DELETE', '/api/me', async (req, res, { user, body }) => {
  limit(`del:${user.id}`, 5, 15 * 60e3);
  const password = str(body.password, 200, 'mot de passe');
  const calc = Buffer.from(hashPassword(password, user.salt), 'hex');
  if (!crypto.timingSafeEqual(calc, Buffer.from(user.pass_hash, 'hex'))) throw new HttpError(403, 'Mot de passe incorrect');
  const now = new Date().toISOString();
  await db.tx(async (t) => {
    const mine = await t.all('SELECT id, title FROM activities WHERE creator_id = ? AND cancelled = 0 AND starts_at >= ?', [user.id, now]);
    for (const a of mine) for (const p of await otherParticipants(t, a.id, user.id)) await notify(t, p.user_id, a.id, `« ${a.title} » a été annulée`);
    await t.run('DELETE FROM users WHERE id = ?', [user.id]);
  });
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  return { ok: true };
});

route('PATCH', '/api/me', async (req, res, { user, body }) => {
  const name = body.name !== undefined ? str(body.name, 40, 'prénom') : user.name;
  const formation = body.formation !== undefined ? str(body.formation, 20, 'formation') : user.formation;
  if (!FORMATIONS.includes(formation)) throw bad('Formation invalide');
  let interests = JSON.parse(user.interests);
  if (body.interests !== undefined) {
    if (!Array.isArray(body.interests) || body.interests.some((c) => !CATEGORIES.includes(c))) throw bad('Centres d\'intérêt invalides');
    interests = [...new Set(body.interests)];
  }
  await db.run('UPDATE users SET name = ?, formation = ?, interests = ? WHERE id = ?', [name, formation, JSON.stringify(interests), user.id]);
  return me(await db.get('SELECT * FROM users WHERE id = ?', [user.id]));
});

route('GET', '/api/activities', async (req, res, { user, query }) => {
  const q = (query.get('q') || '').trim().toLowerCase();
  const category = query.get('category');
  const hidden = new Set(await blockedIds(db, user.id));
  // Activités à venir (avec 3 h de marge après le début), non annulées.
  const since = new Date(Date.now() - 3 * 3600e3).toISOString();
  const rows = await db.all(`${ACTIVITY_SELECT} WHERE a.cancelled = 0 AND a.starts_at >= ? ORDER BY a.starts_at ASC LIMIT 200`, [user.id, since]);
  return rows
    .filter((r) => !hidden.has(r.creator_id))
    .filter((r) => !category || r.category === category)
    .filter((r) => !q || (r.title + ' ' + r.place + ' ' + r.description).toLowerCase().includes(q))
    .map(shapeActivity);
});

route('GET', '/api/my-activities', async (req, res, { user }) => {
  const rows = await db.all(`${ACTIVITY_SELECT}
    WHERE a.creator_id = ? OR EXISTS(SELECT 1 FROM participants p WHERE p.activity_id = a.id AND p.user_id = ?)
    ORDER BY a.starts_at ASC`, [user.id, user.id, user.id]);
  const fb = new Map((await db.all('SELECT activity_id, again FROM feedback WHERE user_id = ?', [user.id]))
    .map((f) => [f.activity_id, f.again]));
  return rows.map((r) => ({ ...shapeActivity(r), is_creator: r.creator_id === user.id, feedback: fb.has(r.id) ? !!fb.get(r.id) : null }));
});

// lock = true : verrouille la ligne pendant la transaction (PostgreSQL) pour que deux personnes ne prennent pas la dernière place.
async function loadActivity(q, id, userId, lock = false) {
  const r = await q.get(`${ACTIVITY_SELECT} WHERE a.id = ?${lock && db.dialect === 'pg' ? ' FOR UPDATE OF a' : ''}`,
    [userId, intId(id, 'Activité introuvable')]);
  if (!r) throw new HttpError(404, 'Activité introuvable');
  return r;
}

route('GET', '/api/activities/:id', async (req, res, { user, params }) => {
  const r = await loadActivity(db, params.id, user.id);
  const hidden = new Set(await blockedIds(db, user.id));
  if (hidden.has(r.creator_id)) throw new HttpError(404, 'Activité introuvable');
  const participants = (await db.all(`SELECT u.id, u.name, u.formation FROM participants p JOIN users u ON u.id = p.user_id
    WHERE p.activity_id = ? ORDER BY p.joined_at`, [r.id])).filter((p) => !hidden.has(p.id));
  return { ...shapeActivity(r), is_creator: r.creator_id === user.id, participants };
});

function validateActivity(body, partial) {
  const out = {};
  if (!partial || body.title !== undefined) out.title = str(body.title, 80, 'titre');
  if (!partial || body.category !== undefined) {
    if (!CATEGORIES.includes(body.category)) throw bad('Catégorie invalide');
    out.category = body.category;
  }
  if (!partial || body.starts_at !== undefined) {
    const d = new Date(body.starts_at);
    if (isNaN(d)) throw bad('Date invalide');
    if (!partial && d.getTime() < Date.now() - 60e3) throw bad('La date doit être dans le futur');
    out.starts_at = d.toISOString();
  }
  if (!partial || body.place !== undefined) out.place = str(body.place, 120, 'lieu');
  if (!partial || body.max_places !== undefined) {
    if (body.max_places === null) out.max_places = null; // illimité
    else {
      const n = Number(body.max_places);
      if (!Number.isInteger(n) || n < 2 || n > 500) throw bad('Nombre de places : entre 2 et 500, ou illimité');
      out.max_places = n;
    }
  }
  if (!partial || body.description !== undefined) {
    const d = body.description == null ? '' : body.description;
    if (typeof d !== 'string' || d.length > 1000) throw bad('Description trop longue (max 1000)');
    out.description = d.trim();
  }
  return out;
}

route('POST', '/api/activities', async (req, res, { user, body }) => {
  limit(`act:${user.id}`, 6, 3600e3);
  const a = validateActivity(body, false);
  const open = await db.get('SELECT CAST(COUNT(*) AS INTEGER) AS n FROM activities WHERE creator_id = ? AND cancelled = 0 AND starts_at >= ?', [user.id, new Date().toISOString()]);
  if (open.n >= MAX_UPCOMING) throw bad(`Tu as déjà ${MAX_UPCOMING} activités à venir : annules-en une ou attends qu'elles aient eu lieu.`);
  const id = await db.tx(async (t) => {
    const newId = await t.insert(`INSERT INTO activities (creator_id, title, category, starts_at, place, max_places, description)
      VALUES (?,?,?,?,?,?,?)`, [user.id, a.title, a.category, a.starts_at, a.place, a.max_places, a.description]);
    // Le créateur participe automatiquement.
    await t.run('INSERT INTO participants (activity_id, user_id) VALUES (?,?)', [newId, user.id]);
    return newId;
  });
  return { status: 201, data: { id } };
});

route('PATCH', '/api/activities/:id', async (req, res, { user, params, body }) => {
  const r = await loadActivity(db, params.id, user.id);
  if (r.creator_id !== user.id) throw new HttpError(403, 'Réservé au créateur');
  if (r.cancelled) throw bad('Activité annulée');
  const a = validateActivity(body, true);
  if (a.max_places != null && a.max_places < r.count) throw bad(`Il y a déjà ${r.count} participants`);
  const merged = { ...r, ...a };
  await db.tx(async (t) => {
    await t.run('UPDATE activities SET title=?, category=?, starts_at=?, place=?, max_places=?, description=? WHERE id=?',
      [merged.title, merged.category, merged.starts_at, merged.place, merged.max_places, merged.description, r.id]);
    if (a.starts_at || a.place || a.title) {
      for (const p of await otherParticipants(t, r.id, user.id)) await notify(t, p.user_id, r.id, `« ${merged.title} » a été modifiée`);
    }
  });
  return { ok: true };
});

route('POST', '/api/activities/:id/cancel', async (req, res, { user, params }) => {
  const r = await loadActivity(db, params.id, user.id);
  if (r.creator_id !== user.id) throw new HttpError(403, 'Réservé au créateur');
  if (r.cancelled) return { ok: true };
  await db.tx(async (t) => {
    await t.run('UPDATE activities SET cancelled = 1 WHERE id = ?', [r.id]);
    for (const p of await otherParticipants(t, r.id, user.id)) await notify(t, p.user_id, r.id, `« ${r.title} » a été annulée`);
  });
  return { ok: true };
});

route('POST', '/api/activities/:id/join', async (req, res, { user, params }) => {
  limit(`join:${user.id}`, 40, 3600e3);
  await db.tx(async (t) => {
    const r = await loadActivity(t, params.id, user.id, true);
    if (r.cancelled) throw bad('Cette activité est annulée');
    if (new Date(r.starts_at) < new Date()) throw bad('Cette activité est déjà passée');
    if ((await blockedIds(t, user.id)).includes(r.creator_id)) throw new HttpError(404, 'Activité introuvable');
    if (r.joined) return;
    if (r.max_places != null && r.count >= r.max_places) throw new HttpError(409, 'Complet');
    await t.run('INSERT INTO participants (activity_id, user_id) VALUES (?,?)', [r.id, user.id]);
    await notify(t, r.creator_id, r.id, `${user.name} a rejoint « ${r.title} »`);
  });
  return { ok: true };
});

route('POST', '/api/activities/:id/leave', async (req, res, { user, params }) => {
  const r = await loadActivity(db, params.id, user.id);
  if (r.creator_id === user.id) throw bad('Le créateur ne peut pas quitter : annule l\'activité à la place');
  await db.run('DELETE FROM participants WHERE activity_id = ? AND user_id = ?', [r.id, user.id]);
  return { ok: true };
});

route('DELETE', '/api/activities/:id/participants/:uid', async (req, res, { user, params }) => {
  const r = await loadActivity(db, params.id, user.id);
  if (r.creator_id !== user.id) throw new HttpError(403, 'Réservé au créateur');
  const uid = intId(params.uid, 'Utilisateur introuvable');
  if (uid === user.id) throw bad('Tu ne peux pas te retirer toi-même');
  await db.tx(async (t) => {
    await t.run('DELETE FROM participants WHERE activity_id = ? AND user_id = ?', [r.id, uid]);
    await notify(t, uid, r.id, `Tu as été retiré de « ${r.title} »`);
  });
  return { ok: true };
});

async function requireParticipant(activityId, userId) {
  if (!(await db.get('SELECT 1 AS x FROM participants WHERE activity_id = ? AND user_id = ?', [activityId, userId]))) {
    throw new HttpError(403, 'Rejoins l\'activité pour accéder à la discussion');
  }
}

route('GET', '/api/activities/:id/messages', async (req, res, { user, params }) => {
  const r = await loadActivity(db, params.id, user.id);
  await requireParticipant(r.id, user.id);
  const hidden = new Set(await blockedIds(db, user.id));
  return (await db.all(`SELECT m.id, m.body, m.created_at, u.id AS user_id, u.name FROM messages m JOIN users u ON u.id = m.user_id
    WHERE m.activity_id = ? ORDER BY m.id DESC LIMIT 100`, [r.id])).reverse().filter((m) => !hidden.has(m.user_id));
});

route('POST', '/api/activities/:id/messages', async (req, res, { user, params, body }) => {
  limit(`msg:${user.id}`, 15, 60e3);
  const r = await loadActivity(db, params.id, user.id);
  await requireParticipant(r.id, user.id);
  if (r.cancelled) throw bad('Activité annulée');
  const text = str(body.body, 500, 'message');
  await db.tx(async (t) => {
    await t.run('INSERT INTO messages (activity_id, user_id, body) VALUES (?,?,?)', [r.id, user.id, text]);
    for (const p of await otherParticipants(t, r.id, user.id)) await notify(t, p.user_id, r.id, `${user.name} dans « ${r.title} » : ${text.slice(0, 60)}`);
  });
  return { status: 201, data: { ok: true } };
});

route('POST', '/api/activities/:id/feedback', async (req, res, { user, params, body }) => {
  const r = await loadActivity(db, params.id, user.id);
  await requireParticipant(r.id, user.id);
  if (new Date(r.starts_at) > new Date()) throw bad('L\'activité n\'a pas encore eu lieu');
  await db.run('INSERT INTO feedback (activity_id, user_id, again) VALUES (?,?,?) ON CONFLICT (activity_id, user_id) DO UPDATE SET again = excluded.again',
    [r.id, user.id, body.again ? 1 : 0]);
  return { ok: true };
});

route('POST', '/api/reports', async (req, res, { user, body }) => {
  limit(`rep:${user.id}`, 10, 3600e3);
  const reason = str(body.reason, 500, 'motif');
  const uid = optInt(body.user_id);
  const aid = optInt(body.activity_id);
  await db.run('INSERT INTO reports (reporter_id, target_user_id, target_activity_id, reason) VALUES (?,?,?,?)', [user.id, uid, aid, reason]);
  return { status: 201, data: { ok: true } };
});

route('GET', '/api/blocks', (req, res, { user }) =>
  db.all('SELECT u.id, u.name, u.formation FROM blocks b JOIN users u ON u.id = b.blocked_id WHERE b.blocker_id = ?', [user.id]));

route('POST', '/api/blocks', async (req, res, { user, body }) => {
  const uid = optInt(body.user_id);
  if (!uid || uid === user.id) throw bad('Utilisateur invalide');
  if (!(await db.get('SELECT 1 AS x FROM users WHERE id = ?', [uid]))) throw new HttpError(404, 'Utilisateur introuvable');
  await db.run('INSERT INTO blocks (blocker_id, blocked_id) VALUES (?,?) ON CONFLICT DO NOTHING', [user.id, uid]);
  return { status: 201, data: { ok: true } };
});

route('DELETE', '/api/blocks/:uid', async (req, res, { user, params }) => {
  await db.run('DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?', [user.id, intId(params.uid, 'Utilisateur introuvable')]);
  return { ok: true };
});

route('GET', '/api/notifications', async (req, res, { user }) =>
  (await db.all('SELECT id, activity_id, text, read, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50', [user.id]))
    .map((n) => ({ ...n, read: !!n.read })));

route('POST', '/api/notifications/read', async (req, res, { user }) => {
  await db.run('UPDATE notifications SET read = 1 WHERE user_id = ?', [user.id]);
  return { ok: true };
});

// Vérifie que le serveur ET la base répondent. Un service de surveillance gratuit (UptimeRobot…) qui l'appelle toutes les
// 5 minutes empêche aussi l'hébergeur et Supabase de mettre le projet en veille.
route('GET', '/api/health', async () => { await db.get('SELECT 1 AS ok'); return { ok: true }; }, { auth: false });

route('GET', '/api/meta', () => ({ categories: CATEGORIES, formations: FORMATIONS, contact: process.env.CONTACT_EMAIL || null }), { auth: false });

// ---------- serveur ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

function send(res, status, data, headers = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > 100_000) { reject(new HttpError(413, 'Requête trop grande')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { const v = JSON.parse(Buffer.concat(chunks).toString('utf8')); resolve(v && typeof v === 'object' ? v : {}); }
      catch { reject(bad('JSON invalide')); }
    });
    req.on('error', reject);
  });
}

async function handleApi(req, res, url) {
  const r = routes.find((x) => x.method === req.method && x.re.test(url.pathname));
  if (!r) {
    if (routes.some((x) => x.re.test(url.pathname))) throw new HttpError(405, 'Méthode non autorisée');
    throw new HttpError(404, 'Route inconnue');
  }
  const m = url.pathname.match(r.re);
  const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
  let body = {};
  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
    // Protection CSRF supplémentaire : seules les requêtes JSON sont acceptées.
    if (req.headers['content-length'] !== '0' && req.headers['content-length'] !== undefined &&
        !(req.headers['content-type'] || '').startsWith('application/json')) throw new HttpError(415, 'JSON attendu');
    body = await readBody(req);
  }
  let user = null;
  if (r.auth) {
    user = await currentUser(req);
    if (!user) throw new HttpError(401, 'Connecte-toi');
    if (Date.now() - Date.parse(user.session_at) > 24 * 3600e3) { // renouvelle la connexion (au plus une fois par jour)
      const token = parseCookies(req).sid;
      await db.run('UPDATE sessions SET created_at = ? WHERE token = ?', [new Date().toISOString(), token]);
      res.setHeader('Set-Cookie', sessionCookie(token));
    }
  }
  const out = await r.handler(req, res, { req, user, params, body, query: url.searchParams });
  if (out && out.status && out.data !== undefined) return send(res, out.status, out.data);
  send(res, 200, out);
}

function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, p));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { // repli SPA
      return fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (e2, b2) => {
        if (e2) { res.writeHead(404); return res.end('Not found'); }
        res.writeHead(200, { 'Content-Type': MIME['.html'] }); res.end(b2);
      });
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) await handleApi(req, res, url);
    else if (req.method === 'GET' || req.method === 'HEAD') serveStatic(req, res, url);
    else throw new HttpError(405, 'Méthode non autorisée');
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'Erreur serveur', ...(e.code ? { code: e.code } : {}) });
  }
});

// Ménage régulier : sessions de plus de 30 jours et jetons « mot de passe oublié » expirés.
setInterval(() => {
  db.run('DELETE FROM sessions WHERE created_at < ?', [new Date(Date.now() - SESSION_MS).toISOString()]).catch(() => {});
  db.run('DELETE FROM email_tokens WHERE expires_at < ?', [new Date().toISOString()]).catch(() => {});
}, 6 * 3600e3).unref();

if (require.main === module) {
  (async () => {
    await db.ready;
    if (needVerify() && !mailer.configured()) console.warn('\n⚠ REQUIRE_EMAIL_VERIFICATION=1 mais aucune clé d\'envoi (BREVO_API_KEY ou RESEND_API_KEY) : personne ne recevra le lien de confirmation (il s\'affiche seulement ici, dans le terminal).\n');
    if (DEV || process.env.SEED === '1') await require('./seed').run();
    server.listen(PORT, () => {
      console.log(`Serveur prêt : http://localhost:${PORT}  ${DEV ? '(mode DEV : tout e-mail accepté, données de démo)' : ''}  [base : ${db.dialect === 'pg' ? 'PostgreSQL' : 'SQLite'}]`);
    });
  })().catch((e) => { console.error(e); process.exit(1); });
}
module.exports = { server, ready: db.ready, close: () => db.close() };