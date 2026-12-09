'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');

process.env.DB_PATH = path.join(os.tmpdir(), `mvp-test-${process.pid}-${Date.now()}.db`);
process.env.NODE_ENV = 'test';   // n'affiche pas les e-mails dans le terminal
process.env.RATE_LIMIT = '0';    // limitation de tentatives désactivée (réactivée dans son propre test)
const { server, ready, close } = require('../server');
const mailer = require('../mailer');

let base;
test.before(async () => { await ready; await new Promise((r) => server.listen(0, () => { base = `http://localhost:${server.address().port}`; r(); })); });
test.after(async () => { server.close(); await close(); });

function client() {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) });
    const sc = res.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    return { status: res.status, data: await res.json().catch(() => null) };
  };
}
const inHours = (h) => new Date(Date.now() + h * 3600e3).toISOString();
// Dernier jeton reçu par e-mail (lu dans la boîte d'envoi simulée)
const tokenFrom = (email, kind) => {
  const m = [...mailer.outbox].reverse().find((x) => x.to === email && x.text.includes(`#/${kind}/`));
  return m ? m.text.match(new RegExp(`#/${kind}/([a-f0-9]+)`))[1] : null;
};
async function signup(name, email) {
  const c = client();
  const r = await c('POST', '/api/register', { email, password: 'motdepasse1', name, formation: 'Info', accepted: true });
  assert.equal(r.status, 201);
  return { c, r: { status: r.status, data: (await c('GET', '/api/me')).data } };
}

test('inscription : toutes les adresses sont acceptées ; badge universitaire seulement pour le domaine UGA', async () => {
  const gmail = await client()('POST', '/api/register', { email: 'x@gmail.com', password: 'motdepasse1', name: 'X', formation: 'Info', accepted: true });
  assert.equal(gmail.status, 201);
  assert.equal(gmail.data.verified, false);
  const c = client();
  const ok = await c('POST', '/api/register', { email: 'alice@etu.univ-grenoble-alpes.fr', password: 'motdepasse1', name: 'Alice', formation: 'Info', accepted: true });
  assert.equal(ok.status, 201);
  assert.equal(ok.data.verified, true);
  assert.equal((await c('GET', '/api/activities')).status, 200);
  const dup = await client()('POST', '/api/register', { email: 'alice@etu.univ-grenoble-alpes.fr', password: 'motdepasse1', name: 'Bis', formation: 'Info', accepted: true });
  assert.equal(dup.status, 400);
});

test('accès protégé sans connexion', async () => {
  const r = await client()('GET', '/api/activities');
  assert.equal(r.status, 401);
});

test('mauvais mot de passe', async () => {
  await signup('Bob', 'bob@etu.univ-grenoble-alpes.fr');
  const r = await client()('POST', '/api/login', { email: 'bob@etu.univ-grenoble-alpes.fr', password: 'faux-faux-faux' });
  assert.equal(r.status, 401);
});

test('créer, rejoindre, complet, quitter', async () => {
  const { c: owner } = await signup('Owner', 'owner@etu.univ-grenoble-alpes.fr');
  const { c: u1 } = await signup('U1', 'u1@etu.univ-grenoble-alpes.fr');
  const { c: u2 } = await signup('U2', 'u2@etu.univ-grenoble-alpes.fr');
  const created = await owner('POST', '/api/activities', { title: 'Bowling', category: 'sport', starts_at: inHours(48), place: 'Bowling Grenoble', max_places: 2, description: '' });
  assert.equal(created.status, 201);
  const id = created.data.id;

  assert.equal((await u1('POST', `/api/activities/${id}/join`)).status, 200);
  const full = await u2('POST', `/api/activities/${id}/join`);
  assert.equal(full.status, 409); // 2 places : créateur + u1
  const a = (await owner('GET', `/api/activities/${id}`)).data;
  assert.equal(a.count, 2); assert.equal(a.full, true); assert.equal(a.participants.length, 2);

  assert.equal((await u1('POST', `/api/activities/${id}/leave`)).status, 200);
  assert.equal((await u2('POST', `/api/activities/${id}/join`)).status, 200);
  // rejoindre deux fois ne duplique pas
  await u2('POST', `/api/activities/${id}/join`);
  assert.equal((await owner('GET', `/api/activities/${id}`)).data.count, 2);
});

test('illimité, validation, date passée refusée', async () => {
  const { c } = await signup('Zoe', 'zoe@etu.univ-grenoble-alpes.fr');
  const ok = await c('POST', '/api/activities', { title: 'Parc', category: 'exterieur', starts_at: inHours(5), place: 'Parc', max_places: null });
  assert.equal(ok.status, 201);
  assert.equal((await c('GET', `/api/activities/${ok.data.id}`)).data.max_places, null);
  assert.equal((await c('POST', '/api/activities', { title: 'Hier', category: 'sport', starts_at: inHours(-24), place: 'x', max_places: 5 })).status, 400);
  assert.equal((await c('POST', '/api/activities', { title: '', category: 'sport', starts_at: inHours(5), place: 'x', max_places: 5 })).status, 400);
  assert.equal((await c('POST', '/api/activities', { title: 'a', category: 'inconnue', starts_at: inHours(5), place: 'x', max_places: 5 })).status, 400);
  assert.equal((await c('POST', '/api/activities', { title: 'a', category: 'sport', starts_at: inHours(5), place: 'x', max_places: 1 })).status, 400);
});

test('droits du créateur, retrait, annulation et notifications', async () => {
  const { c: owner } = await signup('Own2', 'own2@etu.univ-grenoble-alpes.fr');
  const { c: guest, r } = await signup('Guest', 'guest@etu.univ-grenoble-alpes.fr');
  const id = (await owner('POST', '/api/activities', { title: 'Café', category: 'cafe', starts_at: inHours(10), place: 'Centre', max_places: 5 })).data.id;
  await guest('POST', `/api/activities/${id}/join`);
  assert.equal((await guest('PATCH', `/api/activities/${id}`, { title: 'Hack' })).status, 403);
  assert.equal((await guest('POST', `/api/activities/${id}/cancel`)).status, 403);
  assert.equal((await guest('DELETE', `/api/activities/${id}/participants/${r.data.id}`)).status, 403);
  // le créateur est prévenu de l'arrivée
  assert.ok((await owner('GET', '/api/notifications')).data.some((n) => n.text.includes('Guest')));
  assert.equal((await owner('PATCH', `/api/activities/${id}`, { place: 'Place Grenette' })).status, 200);
  assert.ok((await guest('GET', '/api/notifications')).data.some((n) => n.text.includes('modifiée')));
  assert.equal((await owner('POST', `/api/activities/${id}/cancel`)).status, 200);
  assert.ok((await guest('GET', '/api/notifications')).data.some((n) => n.text.includes('annulée')));
  // une activité annulée n'apparaît plus et ne se rejoint plus
  assert.ok(!(await guest('GET', '/api/activities')).data.some((a) => a.id === id));
  const { c: late } = await signup('Late', 'late@etu.univ-grenoble-alpes.fr');
  assert.equal((await late('POST', `/api/activities/${id}/join`)).status, 400);
});

test('discussion réservée aux participants', async () => {
  const { c: owner } = await signup('Own3', 'own3@etu.univ-grenoble-alpes.fr');
  const { c: out } = await signup('Out', 'out@etu.univ-grenoble-alpes.fr');
  const id = (await owner('POST', '/api/activities', { title: 'Ciné', category: 'cinema', starts_at: inHours(30), place: 'Pathé', max_places: 10 })).data.id;
  assert.equal((await out('GET', `/api/activities/${id}/messages`)).status, 403);
  assert.equal((await out('POST', `/api/activities/${id}/messages`, { body: 'salut' })).status, 403);
  assert.equal((await owner('POST', `/api/activities/${id}/messages`, { body: '<b>salut</b>' })).status, 201);
  const ms = (await owner('GET', `/api/activities/${id}/messages`)).data;
  assert.equal(ms[0].body, '<b>salut</b>'); // stocké tel quel : l'échappement est fait à l'affichage
});

test('blocage : les activités du bloqué disparaissent (dans les deux sens)', async () => {
  const { c: a, r: ra } = await signup('A', 'a@etu.univ-grenoble-alpes.fr');
  const { c: b, r: rb } = await signup('B', 'b@etu.univ-grenoble-alpes.fr');
  const id = (await b('POST', '/api/activities', { title: 'Jeux', category: 'jeux', starts_at: inHours(20), place: 'BU', max_places: 6 })).data.id;
  assert.ok((await a('GET', '/api/activities')).data.some((x) => x.id === id));
  await a('POST', '/api/blocks', { user_id: rb.data.id });
  assert.ok(!(await a('GET', '/api/activities')).data.some((x) => x.id === id));
  assert.equal((await a('POST', `/api/activities/${id}/join`)).status, 404);
  const own = (await a('POST', '/api/activities', { title: 'Mine', category: 'sport', starts_at: inHours(20), place: 'x', max_places: 6 })).data.id;
  assert.equal((await b('GET', `/api/activities/${own}`)).status, 404);
  await a('DELETE', `/api/blocks/${rb.data.id}`);
  assert.ok((await a('GET', '/api/activities')).data.some((x) => x.id === id));
  void ra;
});

test('signalement et recherche', async () => {
  const { c } = await signup('Rep', 'rep@etu.univ-grenoble-alpes.fr');
  const id = (await c('POST', '/api/activities', { title: 'Tournoi de pétanque', category: 'jeux', starts_at: inHours(20), place: 'Parc', max_places: 6 })).data.id;
  assert.equal((await c('POST', '/api/reports', { activity_id: id, reason: 'test' })).status, 201);
  assert.equal((await c('POST', '/api/reports', { activity_id: id, reason: '' })).status, 400);
  assert.equal((await c('GET', '/api/activities?q=p%C3%A9tanque')).data.length, 1);
  assert.equal((await c('GET', '/api/activities?q=zzzz')).data.length, 0);
  assert.equal((await c('GET', '/api/activities?category=cinema')).data.every((a) => a.category === 'cinema'), true);
});

test('fichiers statiques et chemin interdit', async () => {
  assert.equal((await fetch(base + '/')).status, 200);
  assert.equal((await fetch(base + '/app.js')).status, 200);
  const r = await fetch(base + '/..%2f..%2fserver.js'); // tentative de traversée
  const t = await r.text();
  assert.ok(!t.includes('createServer'));
});

test('mot de passe oublié : même réponse pour un compte inconnu, jeton à usage unique, anciennes sessions coupées', async () => {
  const { c: old } = await signup('Mia', 'mia@etu.univ-grenoble-alpes.fr');
  const anon = client();
  const before = mailer.outbox.length;
  assert.equal((await anon('POST', '/api/forgot', { email: 'inconnu@etu.univ-grenoble-alpes.fr' })).status, 200);
  assert.equal(mailer.outbox.length, before); // rien envoyé, mais l'utilisateur ne peut pas le savoir
  assert.equal((await anon('POST', '/api/forgot', { email: 'mia@etu.univ-grenoble-alpes.fr' })).status, 200);
  const token = tokenFrom('mia@etu.univ-grenoble-alpes.fr', 'reset');
  assert.ok(token);
  assert.equal((await anon('POST', '/api/reset', { token, password: 'court' })).status, 400); // trop court
  assert.equal((await anon('POST', '/api/reset', { token, password: 'nouveaumdp123' })).status, 200);
  assert.equal((await anon('POST', '/api/reset', { token, password: 'autremdp1234' })).status, 400); // déjà utilisé
  assert.equal((await old('GET', '/api/activities')).status, 401); // ancienne session invalidée
  assert.equal((await client()('POST', '/api/login', { email: 'mia@etu.univ-grenoble-alpes.fr', password: 'motdepasse1' })).status, 401);
  assert.equal((await client()('POST', '/api/login', { email: 'mia@etu.univ-grenoble-alpes.fr', password: 'nouveaumdp123' })).status, 200);
});

test('limitation de tentatives : 429 après trop d\'essais de connexion', async () => {
  process.env.RATE_LIMIT = '1';
  try {
    const c = client(); let last;
    for (let i = 0; i < 10; i++) last = await c('POST', '/api/login', { email: 'brute@etu.univ-grenoble-alpes.fr', password: 'mauvais-mdp-1' });
    assert.equal(last.status, 429);
  } finally { process.env.RATE_LIMIT = '0'; }
});

test('démarrage : manifeste et icône servis', async () => {
  assert.equal((await fetch(base + '/manifest.webmanifest')).status, 200);
  assert.equal((await fetch(base + '/icon-192.png')).headers.get('content-type'), 'image/png');
});

test('bannissement : session coupée, connexion refusée, activités à venir annulées, levée possible', async () => {
  const { spawnSync } = require('node:child_process');
  const admin = (...a) => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(__dirname, '..', 'scripts', 'admin.js'), ...a],
    { env: { ...process.env }, encoding: 'utf8' });
  const { c: bad } = await signup('Troll', 'troll@example.com');
  const { c: ok } = await signup('Sage', 'sage@example.com');
  const id = (await bad('POST', '/api/activities', { title: 'Soirée douteuse', category: 'sorties', starts_at: inHours(30), place: 'x', max_places: 10 })).data.id;
  await ok('POST', `/api/activities/${id}/join`);
  assert.equal((await bad('GET', '/api/activities')).status, 200);

  const r = admin('ban', 'troll@example.com', 'comportement inapproprié');
  assert.equal(r.status, 0, r.stderr);
  assert.equal((await bad('GET', '/api/activities')).status, 401); // déjà connecté : coupé immédiatement
  const login = await client()('POST', '/api/login', { email: 'troll@example.com', password: 'motdepasse1' });
  assert.equal(login.status, 403);
  assert.equal((await client()('POST', '/api/register', { email: 'troll@example.com', password: 'motdepasse1', name: 'T', formation: 'Info', accepted: true })).status, 400); // pas de ré-inscription
  assert.ok(!(await ok('GET', '/api/activities')).data.some((a) => a.id === id)); // son activité est annulée
  assert.ok((await ok('GET', '/api/notifications')).data.some((n) => n.text.includes('annulée')));

  assert.equal(admin('unban', 'troll@example.com').status, 0);
  assert.equal((await client()('POST', '/api/login', { email: 'troll@example.com', password: 'motdepasse1' })).status, 200);
  assert.equal(admin('reset-password', 'sage@example.com', 'nouveaumdp123').status, 0);
  assert.equal((await client()('POST', '/api/login', { email: 'sage@example.com', password: 'nouveaumdp123' })).status, 200);
  const list = admin('users'); assert.ok(list.stdout.includes('troll@example.com'));
});

test('dernière place : 6 inscriptions simultanées, une seule réussit ; identifiants invalides = 404 (jamais 500)', async () => {
  const { c: orga } = await signup('Orga', 'orga.race@example.com');
  const a = await orga('POST', '/api/activities', { title: 'Course', category: 'sport', starts_at: inHours(48), place: 'Campus', max_places: 2 });
  assert.equal(a.status, 201);
  const racers = [];
  for (let i = 0; i < 6; i++) racers.push((await signup('R' + i, `race${i}@example.com`)).c);
  const results = await Promise.all(racers.map((c) => c('POST', `/api/activities/${a.data.id}/join`)));
  assert.equal(results.filter((r) => r.status === 200).length, 1, 'une seule personne obtient la dernière place');
  assert.equal(results.filter((r) => r.status === 409).length, 5);
  const view = await orga('GET', `/api/activities/${a.data.id}`);
  assert.equal(view.data.count, 2);
  for (const bad of ['abc', '99999999999', '-1', '0']) {
    assert.equal((await orga('GET', `/api/activities/${bad}`)).status, 404, `activité « ${bad} »`);
    assert.equal((await orga('DELETE', `/api/blocks/${bad}`)).status, 404);
  }
  assert.equal((await orga('POST', '/api/reports', { reason: 'x', user_id: 'abc' })).status, 400);
  assert.equal((await orga('POST', '/api/blocks', { user_id: 1e12 })).status, 400);
});

test('santé : /api/health répond sans connexion (surveillance gratuite)', async () => {
  const r = await client()('GET', '/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
});

test('inscription : la case « j\'accepte » est obligatoire (côté serveur aussi)', async () => {
  const r = await client()('POST', '/api/register', { email: 'sans.case@example.com', password: 'motdepasse1', name: 'S', formation: 'Info' });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /règles|confidentialité/i);
});

test('suppression du compte : mot de passe exigé, activités à venir annulées, participants prévenus, e-mail réutilisable', async () => {
  const { c: orga } = await signup('Supp', 'supp@example.com');
  const { c: ami, r: amiMe } = await signup('Ami', 'ami.supp@example.com');
  const a = await orga('POST', '/api/activities', { title: 'Sortie', category: 'sport', starts_at: inHours(30), place: 'Parc', max_places: 5 });
  await ami('POST', `/api/activities/${a.data.id}/join`);
  assert.equal((await orga('DELETE', '/api/me', { password: 'mauvais-mot-de-passe' })).status, 403);
  assert.equal((await orga('GET', '/api/me')).status, 200, 'mauvais mot de passe : toujours connecté');
  assert.equal((await orga('DELETE', '/api/me', { password: 'motdepasse1' })).status, 200);
  assert.equal((await orga('GET', '/api/me')).status, 401, 'session supprimée');
  const notifs = (await ami('GET', '/api/notifications')).data;
  assert.ok(notifs.some((n) => n.text.includes('Sortie') && n.text.includes('annulée')), 'le participant est prévenu');
  assert.equal((await ami('GET', `/api/activities/${a.data.id}`)).status, 404, 'l\'activité a disparu avec le compte');
  assert.ok(amiMe.data.id);
  assert.equal((await client()('POST', '/api/login', { email: 'supp@example.com', password: 'motdepasse1' })).status, 401);
  const again = await client()('POST', '/api/register', { email: 'supp@example.com', password: 'motdepasse1', name: 'Supp', formation: 'Info', accepted: true });
  assert.equal(again.status, 201, 'l\'adresse peut servir à nouveau');
});

test('vérification d\'e-mail (REQUIRE_EMAIL_VERIFICATION=1) : pas de connexion avant le clic, lien à usage unique', async () => {
  process.env.REQUIRE_EMAIL_VERIFICATION = '1';
  try {
    const c = client();
    const reg = await c('POST', '/api/register', { email: 'verif@example.com', password: 'motdepasse1', name: 'Verif', formation: 'Info', accepted: true });
    assert.equal(reg.status, 202);
    assert.equal(reg.data.pending, true);
    assert.equal((await c('GET', '/api/me')).status, 401, 'pas de session tant que non confirmé');
    const login = await c('POST', '/api/login', { email: 'verif@example.com', password: 'motdepasse1' });
    assert.equal(login.status, 403);
    assert.equal(login.data.code, 'unconfirmed');
    const token = tokenFrom('verif@example.com', 'verify');
    assert.ok(token, 'e-mail de confirmation envoyé');
    assert.equal((await c('POST', '/api/verify', { token: 'faux' + token })).status, 400);
    const ok = await c('POST', '/api/verify', { token });
    assert.equal(ok.status, 200);
    assert.equal((await c('GET', '/api/me')).status, 200, 'connecté après confirmation');
    assert.equal((await client()('POST', '/api/verify', { token })).status, 400, 'jeton à usage unique');
    assert.equal((await client()('POST', '/api/login', { email: 'verif@example.com', password: 'motdepasse1' })).status, 200);
    const unknown = await client()('POST', '/api/resend-verification', { email: 'inconnu@example.com' });
    assert.equal(unknown.status, 200, 'réponse identique pour un compte inconnu');
  } finally { delete process.env.REQUIRE_EMAIL_VERIFICATION; }
});

test('anti-spam : limite de messages par minute et plafond d\'activités à venir', async () => {
  const { c: a } = await signup('Spam', 'spam@example.com');
  const act = await a('POST', '/api/activities', { title: 'Spam', category: 'autre', starts_at: inHours(24), place: 'Ici', max_places: null });
  process.env.RATE_LIMIT = '1';
  try {
    const codes = [];
    for (let i = 0; i < 17; i++) codes.push((await a('POST', `/api/activities/${act.data.id}/messages`, { body: 'salut ' + i })).status);
    assert.equal(codes.filter((s) => s === 201).length, 15);
    assert.ok(codes.slice(15).every((s) => s === 429), 'au-delà de 15 messages/minute : 429');
  } finally { process.env.RATE_LIMIT = '0'; }
  const { c: b } = await signup('Plafond', 'plafond@example.com');
  for (let i = 0; i < 10; i++) assert.equal((await b('POST', '/api/activities', { title: 'A' + i, category: 'autre', starts_at: inHours(24 + i), place: 'Ici', max_places: null })).status, 201);
  const over = await b('POST', '/api/activities', { title: 'Trop', category: 'autre', starts_at: inHours(40), place: 'Ici', max_places: null });
  assert.equal(over.status, 400);
  assert.match(over.data.error, /10 activités/);
});
