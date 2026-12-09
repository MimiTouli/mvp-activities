'use strict';
/* MVP — Activités entre étudiants. Front en JS vanilla, routage par hash.
   Écrans : Accueil · Activité · Créer/Modifier · Mes activités · Profil (+ connexion, notifications). */

// ---------- utilitaires ----------
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function setTheme(t) { // 'auto', 'light' ou 'dark'
  const r = document.documentElement;
  try {
    if (t === 'auto') { delete r.dataset.theme; localStorage.removeItem('theme'); }
    else { r.dataset.theme = t; localStorage.setItem('theme', t); }
  } catch { /* stockage indisponible */ }
}
const curTheme = () => { try { return localStorage.getItem('theme') || 'auto'; } catch { return 'auto'; } };

async function api(path, { method = 'GET', body } = {}) {
  const opts = { method, credentials: 'same-origin' };
  if (method !== 'GET') { opts.headers = { 'Content-Type': 'application/json' }; opts.body = JSON.stringify(body ?? {}); }
  const res = await fetch('/api' + path, opts);
  let data = null;
  try { data = await res.json(); } catch { /* pas de corps */ }
  if (!res.ok) {
    const err = new Error((data && data.error) || 'Erreur réseau');
    err.status = res.status; err.code = data && data.code;
    if (res.status === 401 && state.user) { state.user = null; go('/login'); }
      throw err;
  }
  return data;
}

const state = { user: null, q: '', cat: '', mineTab: 'joined', returnTo: '/' };
let cleanup = null;

// ---------- catégories & icônes ----------
const P = {
  sport: '<circle cx="12" cy="12" r="9"/><path d="M12 7l4 3-1.5 5h-5L8 10z"/>',
  cafe: '<path d="M4 9h13v5a5 5 0 01-5 5H9a5 5 0 01-5-5z"/><path d="M17 10h2a2 2 0 010 4h-2M8 3v3M12 3v3"/>',
  cinema: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 15h18M8 4v16M16 4v16"/>',
  gaming: '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 10v5M4.5 12.5h5M16 11h.01M18.5 14h.01"/>',
  jeux: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 9h.01M15 9h.01M9 15h.01M15 15h.01M12 12h.01"/>',
  revisions: '<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M4 19V5M9 7h6"/>',
  exterieur: '<path d="M3 20l6-10 4 6 3-4 5 8z"/>',
  sorties: '<path d="M12 3l2.6 5.6 6 .8-4.4 4.2 1.1 6L12 16.8l-5.3 2.8 1.1-6L3.4 9.4l6-.8z"/>',
  autre: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
  flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>', share: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 12v8h14v-8"/>',
  bell: '<path d="M6 17V11a6 6 0 0112 0v6l2 2H4z"/><path d="M10 21h4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  pin: '<path d="M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5"/><path d="M16 4.8a3.5 3.5 0 010 6.4M18.5 14.8c2 .8 3 2.4 3 5.2"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  send: '<path d="M4 12l16-8-6 16-3-7z"/>', check: '<path d="M5 12l4 4 10-10"/>', chev: '<path d="M9 5l7 7-7 7"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
};
const icon = (n, s = 24, sw = 1.8) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
const PAL = [['#FBE9E3', '#9E2C14'], ['#DDF1EE', '#0B5F58'], ['#E8E7F8', '#3A3A8F'], ['#FBEBC8', '#7A4B00']];
const CATS = {
  cafe: { label: 'Café / sorties', short: 'Café', pal: 1 }, cinema: { label: 'Cinéma / culture', short: 'Cinéma', pal: 3 },
  sport: { label: 'Sport', short: 'Sport', pal: 2 }, gaming: { label: 'Gaming', short: 'Gaming', pal: 0 },
  jeux: { label: 'Jeux', short: 'Jeux', pal: 1 }, revisions: { label: 'Révisions', short: 'Révisions', pal: 2 },
  exterieur: { label: 'Extérieur', short: 'Extérieur', pal: 1 }, sorties: { label: 'Sorties', short: 'Sorties', pal: 0 },
  autre: { label: 'Autre', short: 'Autre', pal: 3 },
};
const FORMATIONS = [['TC', 'Techniques de Commercialisation (TC)'], ['CJ', 'Carrières Juridiques (CJ)'], ['CS', 'Carrières Sociales (CS)'],
  ['GEA', 'GEA'], ['InfoCom', 'Information-Communication'], ['Info', 'Informatique'], ['SD', 'Science des Données']];
const catIcon = (k, big) => { const c = CATS[k] || CATS.autre; const [bg, fg] = PAL[c.pal];
  return `<div class="ico ${big ? 'lg' : ''}" style="background:${bg};color:${fg}">${icon(CATS[k] ? k : 'autre', big ? 28 : 24)}</div>`; };
const avatar = (u, cls = '') => { const [bg, fg] = PAL[u.id % PAL.length];
  return `<div class="avatar ${cls}" style="background:${bg};color:${fg}" aria-hidden="true">${esc((u.name || '?').charAt(0).toUpperCase())}</div>`; };

// ---------- dates ----------
const sod = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const fmtTime = (d) => `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`;
function dayLabel(d) {
  const diff = Math.round((sod(d) - sod(new Date())) / 864e5);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return 'Demain';
  const wd = cap(d.toLocaleDateString('fr-FR', { weekday: 'long' }));
  return diff > 1 && diff < 7 ? wd : `${wd} ${d.getDate()} ${d.toLocaleDateString('fr-FR', { month: 'short' })}`;
}
const fullDate = (d) => cap(d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }));
const isPast = (a) => new Date(a.starts_at).getTime() < Date.now() - 3 * 3600e3;
const toLocalInput = (d) => { const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };

// ---------- UI de base ----------
const view = $('#view'), nav = $('#nav');
function setScreen(html, navKey) {
  view.innerHTML = html;
  window.scrollTo(0, 0);
  if (!navKey) { nav.hidden = true; return; }
  nav.hidden = false;
  const item = (k, href, label, ic) => `<a href="${href}" class="${navKey === k ? 'on' : ''}" ${navKey === k ? 'aria-current="page"' : ''}>${icon(ic)}${label}</a>`;
  nav.innerHTML = item('home', '#/', 'Accueil', 'home') +
    `<a href="#/new" class="create"><span class="plus">${icon('plus', 22, 2)}</span>Créer</a>` +
    item('mine', '#/mine', 'Mes activités', 'cal') + item('me', '#/me', 'Profil', 'user');
}
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
// ---------- notifications en direct (toutes les 15 s, onglet visible) ----------
let notifSeen = null, notifTimer = null;
function setBadge(n) { const b = $('#badge'); if (b) { b.hidden = !n; b.textContent = n || ''; } }
async function pollNotifs() {
  if (!state.user || document.hidden) return;
  try {
    const ns = await api('/notifications');
    const unread = ns.filter((x) => !x.read);
    setBadge(unread.length);
    const maxId = ns.reduce((m, x) => Math.max(m, x.id), 0);
    if (notifSeen === null) {            // premier passage de la session
      notifSeen = maxId;
      if (unread.length) toast(unread.length === 1 ? unread[0].text : `${unread.length} nouvelles notifications`);
      return;
    }
    const fresh = unread.filter((x) => x.id > notifSeen);
    notifSeen = Math.max(notifSeen, maxId);
    if (!fresh.length) return;
    toast(fresh.length === 1 ? fresh[0].text : `${fresh.length} nouvelles notifications`);
    const r = (location.hash.slice(1) || '/').split('/').filter(Boolean);
    const typing = document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName) && document.activeElement.value;
    const onActivity = r[0] === 'a' && fresh.some((x) => String(x.activity_id) === r[1]);
    if (!typing && (!r[0] || r[0] === 'mine' || onActivity)) route();   // rafraîchit la liste / la fiche concernée
  } catch { /* silencieux */ }
}
function startNotifPolling() {
  if (notifTimer) return;
  notifTimer = setInterval(pollNotifs, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pollNotifs(); });
  pollNotifs();
}
function openSheet(html) {
  $('#sheet').innerHTML = `<div class="overlay" data-act="close-sheet"><div class="sheet" role="dialog" aria-modal="true">${html}</div></div>`;
  const f = $('#sheet textarea, #sheet input'); if (f) f.focus();
}
const closeSheet = () => { $('#sheet').innerHTML = ''; };
const go = (p) => { location.hash = '#' + p; };
const fail = (e) => toast(e.message || 'Une erreur est survenue');
const topbar = (left, right = '') => `<div class="topbar">${left}<div class="row">${right}</div></div>`;
const backBtn = (to) => `<a class="iconbtn" href="#${to}" aria-label="Retour">${icon('back', 22)}</a>`;

// ---------- cartes ----------
function placesText(a) { return a.max_places ? `${a.count} / ${a.max_places}` : `${a.count}`; }
function card(a) {
  const d = new Date(a.starts_at);
  const right = a.cancelled ? '<span class="tag tag-red">Annulée</span>' : a.joined ? '<span class="tag tag-ok">Inscrit</span>'
    : a.full ? '<span class="tag">Complet</span>' : '<span class="btn-join">Rejoindre</span>';
  const bar = a.max_places ? `<div class="bar"><i style="width:${Math.min(100, Math.round(a.count / a.max_places * 100))}%"></i></div>`
    : '<span class="tag tag-indigo">Illimité</span>';
  return `<a class="card" href="#/a/${a.id}">
    <div class="card-top">${catIcon(a.category)}
      <div class="grow"><div class="card-title">${esc(a.title)}</div>
        <div class="muted">${dayLabel(d)} · ${fmtTime(d)}</div><div class="muted">${esc(a.place)}</div></div>${right}</div>
    <div class="card-bottom">${icon('users', 16)}<b>${placesText(a)}</b> participants ${bar}</div></a>`;
}

// ---------- accueil ----------
async function homeView() {
  setScreen(`${topbar(`<div class="loc">${icon('pin', 16)}IUT 2 Grenoble</div>`,
    `<a class="iconbtn" href="#/notifs" aria-label="Notifications">${icon('bell', 22)}<span class="badge" id="badge" hidden></span></a>`)}
    <div class="pad" style="padding-top:4px"><h1 class="title" style="margin-bottom:14px">Activités près de toi</h1>
      <label class="search">${icon('search', 20)}<span class="sr">Rechercher une activité</span>
        <input id="q" type="search" placeholder="cinéma, foot, révision…" value="${esc(state.q)}" autocomplete="off"></label></div>
    <div class="chips" id="chips"></div><div id="list"><div class="loading">Chargement…</div></div>`, 'home');
  const chips = $('#chips');
  const renderChips = () => {
    chips.innerHTML = `<button class="chip ${state.cat ? '' : 'on'}" data-act="cat" data-v="">Tout</button>` +
      Object.entries(CATS).map(([k, c]) => `<button class="chip ${state.cat === k ? 'on' : ''}" data-act="cat" data-v="${k}">${c.short}</button>`).join('');
  };
  renderChips();
  let timer;
  const load = async () => {
    try {
      const qs = new URLSearchParams(); if (state.q) qs.set('q', state.q); if (state.cat) qs.set('category', state.cat);
      const items = await api('/activities?' + qs);
      $('#list').innerHTML = items.length
        ? `<div class="list">${items.map(card).join('')}</div>`
        : `<div class="empty"><strong>${state.q || state.cat ? 'Aucun résultat' : 'Aucune activité pour l\'instant'}</strong>
            <p>${state.q || state.cat ? 'Essaie un autre mot ou une autre catégorie.' : 'Lance la première : ça prend moins d\'une minute.'}</p>
            <a class="btn sm" href="#/new" style="padding:0 20px">Créer une activité</a></div>`;
    } catch (e) { if (e.status !== 401) $('#list').innerHTML = `<div class="empty"><p>${esc(e.message)}</p></div>`; }
  };
  $('#q').addEventListener('input', (e) => { state.q = e.target.value; clearTimeout(timer); timer = setTimeout(load, 250); });
  chips.addEventListener('click', (e) => { const b = e.target.closest('[data-act=cat]'); if (!b) return; state.cat = b.dataset.v; renderChips(); load(); });
  api('/notifications').then((n) => setBadge(n.filter((x) => !x.read).length)).catch(() => {});
  load();
  const iv = setInterval(load, 30000); cleanup = () => clearInterval(iv);
}

// ---------- fiche activité ----------
async function activityView(id) {
  setScreen('<div class="loading">Chargement…</div>');
  let a;
  try { a = await api('/activities/' + id); } catch (e) {
    setScreen(`${topbar(backBtn('/'))}<div class="empty"><strong>${esc(e.message)}</strong><a class="btn sm" href="#/">Retour à l'accueil</a></div>`); return;
  }
  const d = new Date(a.starts_at), past = isPast(a);
  const pct = a.max_places ? Math.min(100, Math.round(a.count / a.max_places * 100)) : 0;
  const left = a.max_places ? `${Math.max(0, a.max_places - a.count)} place${a.max_places - a.count > 1 ? 's' : ''} restante${a.max_places - a.count > 1 ? 's' : ''}` : 'Illimité';
  let cta;
  if (a.cancelled) cta = '';
  else if (a.is_creator) cta = past ? '' : `<button class="btn ghost" data-act="edit">Modifier l'activité</button><button class="btn danger" style="font-size:15px;min-height:48px" data-act="ask-cancel">Annuler l'activité</button>`;
  else if (past) cta = '<button class="btn" disabled>Activité terminée</button>';
  else if (a.joined) cta = '<button class="btn ok" data-act="ask-leave">Tu participes · Quitter</button>';
  else if (a.full) cta = '<button class="btn" disabled>Complet</button>';
  else cta = '<button class="btn" data-act="ask-join">REJOINDRE</button>';

  setScreen(`${topbar(backBtn('/'), `<button class="pillbtn" data-act="share">${icon('share', 18)}Partager</button>
      <button class="iconbtn" data-act="report-activity" aria-label="Signaler cette activité">${icon('flag', 20)}</button>`)}
    <div class="pad stack" style="flex:1;padding-top:4px">
      <div class="row" style="gap:14px">${catIcon(a.category, true)}
        <div><div class="muted" style="font-weight:500">${esc(CATS[a.category].label)} · par ${esc(a.creator.name)}</div><h1 style="font-size:28px;line-height:34px">${esc(a.title)}</h1></div></div>
      ${a.cancelled ? '<div class="banner" style="margin:0">Cette activité a été annulée.</div>' : ''}
      <div class="panel">
        <div class="line">${icon('cal', 20)}<span style="font-weight:600">${fullDate(d)}</span><span class="end" style="color:var(--coral);font-weight:600">${fmtTime(d)}</span></div>
        <div class="line">${icon('pin', 20)}<span>${esc(a.place)}</span></div></div>
      <div class="stack" style="gap:8px"><div class="row" style="justify-content:space-between;align-items:baseline"><h2 class="h2">Places</h2>
        <div class="muted"><span class="display" style="font-size:20px;color:var(--ink)">${placesText(a)}</span> · ${left}</div></div>
        ${a.max_places ? `<div class="bar lg"><i style="width:${pct}%"></i></div>` : ''}</div>
      ${a.description ? `<div class="stack" style="gap:6px"><h2 class="h2">Description</h2><p style="line-height:22px;color:#3A3848;overflow-wrap:anywhere">${esc(a.description)}</p></div>` : ''}
      <div class="stack" style="gap:10px"><h2 class="h2">Participants</h2><div class="people">
        ${a.participants.map((p) => `<button class="person" data-act="person" data-id="${p.id}" data-name="${esc(p.name)}" aria-label="${esc(p.name)}, ${esc(p.formation)}">${avatar(p)}<b>${esc(p.name)}</b><span>${esc(p.formation)}</span></button>`).join('')}</div></div>
      <div class="stack" style="gap:8px"><h2 class="h2">Discussion</h2><div id="chat"></div></div>
    </div>
    ${cta ? `<div class="cta">${cta}</div>` : ''}`);

  const chat = $('#chat');
  if (a.joined && !a.cancelled) {
    chat.innerHTML = `<div class="msgs" id="msgs" aria-live="polite"></div>
      <form class="compose" data-form="msg" style="margin-top:8px"><label class="sr" for="msgin">Écrire un message</label>
      <input id="msgin" name="body" placeholder="Écrire un message" maxlength="500" autocomplete="off"><button aria-label="Envoyer">${icon('send', 20)}</button></form>`;
    let last = '';
    const loadMsgs = async () => {
      try {
        const ms = await api(`/activities/${id}/messages`); const sig = JSON.stringify(ms); if (sig === last) return; last = sig;
        const box = $('#msgs'); if (!box) return; const atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 20;
        box.innerHTML = ms.length ? ms.map((m) => `<div class="msg ${m.user_id === state.user.id ? 'mine' : ''}"><b>${esc(m.name)}</b><p>${esc(m.body)}</p></div>`).join('')
          : '<div class="muted">Aucun message. Dis bonjour ou donne un point de rendez-vous !</div>';
        if (atEnd) box.scrollTop = box.scrollHeight;
      } catch { /* silencieux */ }
    };
    await loadMsgs(); const box = $('#msgs'); if (box) box.scrollTop = box.scrollHeight;
    const iv = setInterval(loadMsgs, 5000); cleanup = () => clearInterval(iv);
    window.__reloadMsgs = async () => { last = ''; await loadMsgs(); const b = $('#msgs'); if (b) b.scrollTop = b.scrollHeight; };
  } else {
    chat.innerHTML = `<div class="locked">${a.cancelled ? 'Discussion fermée.' : 'Rejoins l\'activité pour discuter avec les participants.'}</div>`;
  }
  window.__activity = a;
}

// ---------- créer / modifier ----------
const PLACE_OPTS = [2, 5, 10, 20];
function formView(existing) {
  const a = existing || null;
  const defDate = new Date(); defDate.setDate(defDate.getDate() + 1); defDate.setHours(19, 0, 0, 0);
  const f = window.__form = { category: a ? a.category : 'sport', places: a ? (a.max_places == null ? 'unlimited' : PLACE_OPTS.includes(a.max_places) ? String(a.max_places) : 'other') : '10', id: a && a.id };
  const chip = (k, c) => `<button type="button" class="chip coral ${f.category === k ? 'on' : ''}" data-act="pick-cat" data-v="${k}" aria-pressed="${f.category === k}">${c.short}</button>`;
  const pl = (v, label, cls = '') => `<button type="button" class="chip ${cls} ${f.places === v ? 'on' : ''}" data-act="pick-places" data-v="${v}" aria-pressed="${f.places === v}">${label}</button>`;
  setScreen(`${topbar(`<div class="row"><a class="iconbtn" href="#${a ? '/a/' + a.id : '/'}" aria-label="Fermer">${icon('close', 20)}</a><h1 style="font-size:22px">${a ? 'Modifier l\'activité' : 'Nouvelle activité'}</h1></div>`)}
    <form data-form="activity" class="stack" style="flex:1;padding:8px 20px 0;gap:18px" novalidate>
      <div class="field"><label for="f-title">Quoi ?</label><input class="input" id="f-title" name="title" maxlength="80" placeholder="Bowling" value="${esc(a ? a.title : '')}" required></div>
      <div class="field"><span class="lbl">Catégorie</span><div class="chips wrap" id="cats">${Object.entries(CATS).map(([k, c]) => chip(k, c)).join('')}</div></div>
      <div class="field"><label for="f-date">Quand ?</label><input class="input" id="f-date" name="starts_at" type="datetime-local" value="${toLocalInput(a ? new Date(a.starts_at) : defDate)}" required></div>
      <div class="field"><label for="f-place">Où ?</label><input class="input" id="f-place" name="place" maxlength="120" placeholder="Bowling Grenoble" value="${esc(a ? a.place : '')}" required>
        <span class="muted">Privilégie un lieu public pour que tout le monde se sente à l'aise.</span></div>
      <div class="field"><span class="lbl">Nombre de places</span><div class="chips wrap" id="places">
        ${PLACE_OPTS.map((n) => pl(String(n), n)).join('')}${pl('other', 'Autre')}${pl('unlimited', 'Illimité', 'indigo')}</div>
        <input class="input" id="f-other" type="number" min="2" max="500" placeholder="Nombre de places" value="${a && a.max_places && !PLACE_OPTS.includes(a.max_places) ? a.max_places : ''}" ${f.places === 'other' ? '' : 'hidden'} aria-label="Nombre de places"></div>
      <div class="field"><label for="f-desc">Description <span class="muted" style="font-weight:400">(facultatif)</span></label>
        <textarea class="input" id="f-desc" name="description" maxlength="1000" placeholder="On va faire une partie puis peut-être prendre un café.">${esc(a ? a.description : '')}</textarea></div>
      <div id="f-err" class="err" hidden></div>
      <div class="cta" style="margin:8px -20px 0"><button class="btn" id="f-submit">${a ? 'Enregistrer' : 'Publier l\'activité'}</button></div>
    </form>`);
}

// ---------- mes activités ----------
async function mineView() {
  setScreen(`<div class="pad" style="padding-bottom:0"><h1 class="title" style="margin-bottom:16px">Mes activités</h1>
    <div class="seg" role="tablist"><button data-act="tab" data-v="joined" class="${state.mineTab === 'joined' ? 'on' : ''}" aria-pressed="${state.mineTab === 'joined'}">Rejointes</button>
    <button data-act="tab" data-v="created" class="${state.mineTab === 'created' ? 'on' : ''}" aria-pressed="${state.mineTab === 'created'}">Créées</button></div></div>
    <div id="mine" class="pad stack"><div class="loading">Chargement…</div></div>`, 'mine');
  try { window.__mine = await api('/my-activities'); renderMine(); } catch (e) { if (e.status !== 401) $('#mine').innerHTML = `<div class="empty"><p>${esc(e.message)}</p></div>`; }
}
function renderMine() {
  const items = (window.__mine || []).filter((a) => state.mineTab === 'created' ? a.is_creator : !a.is_creator);
  const upcoming = items.filter((a) => !a.cancelled && !isPast(a));
  const past = items.filter((a) => a.cancelled || isPast(a)).reverse();
  const pastCard = (a) => {
    const fb = !a.cancelled && a.joined ? `<div style="border-top:1px solid var(--soft);padding-top:12px" class="stack"><div style="font-size:14px;font-weight:600">Est-ce que tu recommencerais ?</div>
      <div class="row"><button class="btn ghost sm grow ${a.feedback === true ? 'ok' : ''}" data-act="fb" data-id="${a.id}" data-v="1">Oui</button>
      <button class="btn ghost sm grow ${a.feedback === false ? 'ok' : ''}" data-act="fb" data-id="${a.id}" data-v="0">Pas vraiment</button></div></div>` : '';
    return `<div class="card" style="gap:12px"><a class="card-top" href="#/a/${a.id}">${catIcon(a.category)}<div class="grow"><div class="card-title">${esc(a.title)}</div>
      <div class="muted">${fullDate(new Date(a.starts_at))} · ${fmtTime(new Date(a.starts_at))}</div><div class="muted">${esc(a.place)}</div></div>${a.cancelled ? '<span class="tag tag-red">Annulée</span>' : ''}</a>${fb}</div>`;
  };
  $('#mine').innerHTML = `<h2 class="kicker">À venir</h2>${upcoming.length ? upcoming.map(card).join('') : `<div class="empty" style="margin:0"><p>${state.mineTab === 'created' ? 'Tu n\'as rien de prévu. Propose quelque chose !' : 'Aucune activité à venir. Va en rejoindre une !'}</p><a class="btn sm" href="${state.mineTab === 'created' ? '#/new' : '#/'}" style="padding:0 20px">${state.mineTab === 'created' ? 'Créer' : 'Voir les activités'}</a></div>`}
    ${past.length ? `<h2 class="kicker" style="margin-top:8px">Passées</h2>${past.map(pastCard).join('')}` : ''}`;
}

// ---------- profil ----------
async function meView() {
  const u = state.user; const mine = new Set(u.interests);
  setScreen(`<div class="pad stack" style="gap:20px"><h1 class="title">Profil</h1>
    <div class="stack" style="align-items:center;gap:6px">${avatar(u, 'xl')}<div class="display" style="font-size:24px;margin-top:6px">${esc(u.name)}</div>
      <div class="muted" style="font-size:14px">${esc(u.formation)} · IUT 2 Grenoble</div>
      ${u.verified ? `<span class="tag tag-ok" style="font-size:13px;padding:6px 12px">${icon('check', 16, 2.2)}Adresse universitaire</span>` : ''}</div>
    <div class="stack" style="gap:10px"><h2 class="kicker">Centres d'intérêt</h2><div class="chips wrap">
      ${Object.entries(CATS).map(([k, c]) => `<button class="chip ${mine.has(k) ? 'on indigo' : ''}" data-act="interest" data-v="${k}" aria-pressed="${mine.has(k)}">${c.short}</button>`).join('')}</div></div>
    <div class="stack" style="gap:10px"><h2 class="kicker">Activités</h2><div class="panel">
      <a class="line" href="#/mine" onclick="state.mineTab='joined'">Activités rejointes<span class="end">${icon('chev', 20)}</span></a>
      <a class="line" href="#/mine" onclick="state.mineTab='created'">Activités créées<span class="end">${icon('chev', 20)}</span></a></div></div>
    <div class="stack" style="gap:10px"><h2 class="kicker">Apparence</h2><div class="seg" role="group">
      ${[['auto', 'Auto'], ['light', 'Clair'], ['dark', 'Sombre']].map(([v, l]) =>
        `<button data-act="theme" data-v="${v}" class="${curTheme() === v ? 'on' : ''}" aria-pressed="${curTheme() === v}">${l}</button>`).join('')}</div></div>
    <div class="stack" style="gap:10px"><h2 class="kicker">Sécurité</h2><div class="panel">
      <button class="line" data-act="blocked">Utilisateurs bloqués<span class="end">${icon('chev', 20)}</span></button>
      <button class="line" data-act="rules">Règles d'utilisation<span class="end">${icon('chev', 20)}</span></button>
      <button class="line" data-act="privacy">Confidentialité et mes données<span class="end">${icon('chev', 20)}</span></button>
      <button class="line" data-act="report-problem">Signaler un problème<span class="end">${icon('chev', 20)}</span></button></div></div>
    <button class="btn ghost" data-act="logout">Se déconnecter</button>
    <button class="link" data-act="ask-delete-account" style="align-self:center;color:var(--coral-fg);margin-bottom:8px">Supprimer mon compte</button></div>`, 'me');
}

// ---------- notifications ----------
async function notifsView() {
  setScreen(`${topbar(backBtn('/'))}<div class="pad stack" style="padding-top:4px"><h1 class="title">Notifications</h1><div id="nl" class="stack" style="gap:10px"><div class="loading">Chargement…</div></div></div>`);
  try {
    const ns = await api('/notifications');
    $('#nl').innerHTML = ns.length ? ns.map((n) => `<a class="notif ${n.read ? '' : 'unread'}" href="#/a/${n.activity_id}">${icon('bell', 20)}<div class="grow"><div>${esc(n.text)}</div>
      <div class="muted">${new Date(n.created_at).toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</div></div></a>`).join('')
      : '<div class="empty" style="margin:0"><p>Rien de nouveau pour l\'instant.</p></div>';
    api('/notifications/read', { method: 'POST' }).catch(() => {});
  } catch (e) { fail(e); }
}

// ---------- non connecté : Bienvenue · Connexion · Inscription · Mot de passe oublié ----------
const PUBLIC_ROUTES = new Set(['welcome', 'login', 'register', 'forgot', 'reset']);
const authBack = (to = '/welcome') => `<div style="padding:12px 16px 0;flex:none">${backBtn(to)}</div>`;

function welcomeView() {
  const wcard = (k, pal, title, sub, style) => { const [bg, fg] = PAL[pal];
    return `<div class="wel-card" style="${style}"><div class="ico" style="width:44px;height:44px;border-radius:12px;background:${bg};color:${fg}">${icon(k, 22)}</div>
      <div><div style="font-size:15px;font-weight:600;line-height:19px">${title}</div><div class="muted" style="font-size:12px;line-height:16px">${sub}</div></div></div>`; };
  setScreen(`<div class="wel-hero"><div class="wel-logo">${icon('plus', 22, 2.2)}</div>
      ${wcard('sport', 0, 'Bowling', 'Vendredi · 19h00 · 6 / 10', 'left:28px;top:92px;transform:rotate(-4deg)')}
      ${wcard('cafe', 1, 'Café', 'Mardi · 17h30 · 4 participants', 'left:96px;top:166px;transform:rotate(3deg)')}
      ${wcard('cinema', 3, 'Cinéma', 'Samedi · 20h00 · 7 / 10', 'left:34px;top:240px;transform:rotate(-2deg)')}</div>
    <div class="stack" style="flex:1;padding:28px 24px 0;gap:12px"><h1 style="font-size:32px;line-height:38px">Fais des trucs avec d'autres étudiants.</h1>
      <p class="muted" style="font-size:16px;line-height:24px">Crée une activité ou rejoins celle d'un autre étudiant de l'IUT 2. Tu les connais déjà ou pas, peu importe.</p></div>
    <div class="auth-foot"><a class="btn" href="#/register" style="min-height:54px">Créer un compte</a>
      <a class="btn ghost" href="#/login" style="min-height:54px;font-size:16px">J'ai déjà un compte</a>
      <p class="muted center" style="margin-top:4px"></p></div>`);
}

function loginView() {
  setScreen(`${authBack()}<form data-form="login" class="auth" novalidate><div class="auth-body">
      <div class="stack" style="gap:8px"><h1 style="font-size:30px;line-height:36px">Content de te revoir</h1><p class="muted" style="font-size:15px;line-height:22px">Connecte-toi pour retrouver tes activités.</p></div>
      <div class="field"><label for="a-email">Adresse e-mail</label><input class="input lg" id="a-email" name="email" type="email" autocomplete="email" ></div>
      <div class="field"><label for="a-pass">Mot de passe</label><input class="input lg" id="a-pass" name="password" type="password" autocomplete="current-password">
        <a class="link" href="#/forgot" style="align-self:flex-start">Mot de passe oublié ?</a></div>
      <div id="a-err" class="err" hidden></div></div>
    <div class="auth-foot"><button class="btn" style="min-height:54px">Se connecter</button>
      <p class="muted center" style="font-size:14px">Pas encore de compte ? <a class="link" href="#/register">S'inscrire</a></p></div></form>`);
}

function registerView() {
  setScreen(`${authBack()}<form data-form="register" class="auth" novalidate><div class="auth-body" style="gap:16px;padding-top:16px">
      <div class="stack" style="gap:6px"><h1 style="font-size:30px;line-height:36px">Crée ton compte</h1><p class="muted" style="font-size:15px;line-height:22px">30 secondes, puis tu vois les activités.</p></div>
      <div class="field"><label for="a-name">Prénom</label><input class="input lg" id="a-name" name="name" maxlength="40" autocomplete="given-name" placeholder="Prénom"></div>
      <div class="field"><label for="a-form">Formation</label><select class="input lg" id="a-form" name="formation">${FORMATIONS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div>
      <div class="field"><label for="a-email">Adresse e-mail</label><input class="input lg" id="a-email" name="email" type="email" autocomplete="email" >
        <div class="row" style="gap:6px;font-size:13px;line-height:18px;color:var(--teal-fg);align-items:flex-start"><span style="flex:none;margin-top:1px">${icon('check', 16, 2.2)}</span>Elle sert à te connecter et à récupérer ton mot de passe. Les autres ne la voient pas.</div></div>
      <div class="field"><label for="a-pass">Mot de passe</label><input class="input lg" id="a-pass" name="password" type="password" autocomplete="new-password" placeholder="8 caractères minimum"></div>
      <div id="a-err" class="err" hidden></div></div>
    <div class="auth-foot" style="padding-top:12px;padding-bottom:28px">
      <label class="check"><input type="checkbox" name="accepted" id="a-ok"><span>J'ai lu et j'accepte les <button type="button" class="link" data-act="privacy">règles d'utilisation et la politique de confidentialité</button>. Je m'engage à respecter les autres étudiants et à privilégier les lieux publics.</span></label>
      <button class="btn" style="min-height:54px">Créer mon compte</button>
      <p class="muted center" style="font-size:14px">Déjà un compte ? <a class="link" href="#/login">Se connecter</a></p></div></form>`);
}

function forgotView() {
  setScreen(`${authBack('/login')}<form data-form="forgot" class="auth" novalidate><div class="auth-body" id="auth-body">
      <div class="stack" style="gap:8px"><h1 style="font-size:30px;line-height:36px">Mot de passe oublié</h1><p class="muted" style="font-size:15px;line-height:22px">Entre ton adresse e-mail : on t'envoie un lien pour en choisir un nouveau.</p></div>
      <div class="field"><label for="a-email">Adresse e-mail</label><input class="input lg" id="a-email" name="email" type="email" autocomplete="email" ></div>
      <div id="a-err" class="err" hidden></div></div>
    <div class="auth-foot" id="auth-foot"><button class="btn" style="min-height:54px">Envoyer le lien</button></div></form>`);
}

function resetView(token) {
  window.__resetToken = token;
  setScreen(`${authBack('/login')}<form data-form="reset" class="auth" novalidate><div class="auth-body">
      <div class="stack" style="gap:8px"><h1 style="font-size:30px;line-height:36px">Nouveau mot de passe</h1><p class="muted" style="font-size:15px;line-height:22px">Choisis un mot de passe d'au moins 8 caractères.</p></div>
      <div class="field"><label for="a-pass">Nouveau mot de passe</label><input class="input lg" id="a-pass" name="password" type="password" autocomplete="new-password"></div>
      <div id="a-err" class="err" hidden></div></div>
    <div class="auth-foot"><button class="btn" style="min-height:54px">Enregistrer</button></div></form>`);
}

function pendingView(email) {
  window.__pendingEmail = email;
  setScreen(`${authBack('/login')}<div class="auth"><div class="auth-body"><div class="stack" style="gap:12px"><h1 style="font-size:30px;line-height:36px">Regarde ta boîte mail</h1>
    <p class="muted" style="font-size:15px;line-height:22px">On a envoyé un lien de confirmation à <b>${esc(email)}</b>. Clique dessus pour activer ton compte (valable 24 h). Pense à regarder les spams.</p></div></div>
    <div class="auth-foot"><button class="btn ghost" data-act="resend-verif" style="min-height:54px;font-size:16px">Renvoyer le lien</button>
    <a class="btn ghost" href="#/login" style="min-height:54px;font-size:16px">Retour à la connexion</a></div></div>`);
}
async function verifyView(token) {
  setScreen('<div class="loading">Confirmation en cours…</div>');
  try { state.user = await api('/verify', { method: 'POST', body: { token } }); go('/'); toast('Adresse confirmée, bienvenue !'); }
  catch (e) { setScreen(`${authBack('/login')}<div class="auth"><div class="auth-body"><div class="stack" style="gap:12px"><h1 style="font-size:30px;line-height:36px">Lien invalide</h1><p class="muted" style="font-size:15px;line-height:22px">${esc(e.message)} Connecte-toi : on pourra te renvoyer un lien.</p></div></div>
    <div class="auth-foot"><a class="btn" href="#/login" style="min-height:54px">Se connecter</a></div></div>`); }
}

function afterAuth() {
  let to = state.returnTo || '/'; state.returnTo = '/';
  if (PUBLIC_ROUTES.has(to.split('/')[1])) to = '/';
  const same = (location.hash || '#/') === '#' + to; go(to); if (same) route();
}

// ---------- actions (délégation d'événements) ----------
const A = window.__actions = {
  'close-sheet': (el, e) => { if (e.target === el) closeSheet(); },
  'pick-cat': (el) => { window.__form.category = el.dataset.v; $('#cats').querySelectorAll('.chip').forEach((c) => { const on = c === el; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); }); },
  'pick-places': (el) => { window.__form.places = el.dataset.v; $('#places').querySelectorAll('.chip').forEach((c) => { const on = c === el; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); });
    const o = $('#f-other'); o.hidden = el.dataset.v !== 'other'; if (!o.hidden) o.focus(); },
  theme: (el) => { setTheme(el.dataset.v); meView(); },
  logout: async () => { await api('/logout', { method: 'POST' }).catch(() => {}); state.user = null; notifSeen = null; setBadge(0); go('/welcome'); },
  edit: () => go('/edit/' + window.__activity.id),
  share: async () => {
    const a = window.__activity; const url = `${location.origin}/#/a/${a.id}`;
    const text = `${a.title} — ${dayLabel(new Date(a.starts_at))} ${fmtTime(new Date(a.starts_at))} · ${a.place} (${placesText(a)} participants). Rejoins-nous !`;
    if (navigator.share) { try { await navigator.share({ title: a.title, text, url }); } catch { /* annulé */ } return; }
    try { await navigator.clipboard.writeText(`${text} ${url}`); toast('Lien copié'); } catch { openSheet(`<h2>Partager</h2><p class="muted">Copie ce lien :</p><input class="input" readonly value="${esc(url)}" onfocus="this.select()"><button class="btn ghost" data-act="close-sheet-btn">Fermer</button>`); }
  },
  'close-sheet-btn': () => closeSheet(),
  'ask-join': () => { const a = window.__activity, d = new Date(a.starts_at);
    openSheet(`<h2>Rejoindre « ${esc(a.title)} » ?</h2><p style="line-height:22px;color:#3A3848">${fullDate(d)} · ${fmtTime(d)}<br>${esc(a.place)}</p>
      <p class="muted">Tu pourras discuter avec les participants et quitter l'activité à tout moment.</p>
      <button class="btn" data-act="join">Confirmer</button><button class="btn ghost" data-act="close-sheet-btn">Annuler</button>`); },
  join: async () => { try { await api(`/activities/${window.__activity.id}/join`, { method: 'POST' }); closeSheet(); toast('Tu participes !'); route(); } catch (e) { closeSheet(); fail(e); route(); } },
  'ask-leave': () => openSheet(`<h2>Quitter l'activité ?</h2><p class="muted">Ta place sera libérée pour quelqu'un d'autre.</p>
      <button class="btn danger" data-act="leave">Quitter</button><button class="btn ghost" data-act="close-sheet-btn">Rester</button>`),
  leave: async () => { try { await api(`/activities/${window.__activity.id}/leave`, { method: 'POST' }); closeSheet(); route(); } catch (e) { closeSheet(); fail(e); } },
  'ask-cancel': () => openSheet(`<h2>Annuler l'activité ?</h2><p class="muted">Les participants seront prévenus. Cette action est définitive.</p>
      <button class="btn" data-act="cancel">Annuler l'activité</button><button class="btn ghost" data-act="close-sheet-btn">Garder</button>`),
  cancel: async () => { try { await api(`/activities/${window.__activity.id}/cancel`, { method: 'POST' }); closeSheet(); toast('Activité annulée'); route(); } catch (e) { closeSheet(); fail(e); } },
  person: (el) => {
    const a = window.__activity, uid = Number(el.dataset.id), name = el.dataset.name; if (uid === state.user.id) return;
    openSheet(`<h2>${esc(name)}</h2><button class="btn ghost" data-act="report-user" data-id="${uid}">Signaler</button>
      <button class="btn ghost" data-act="block" data-id="${uid}" data-name="${esc(name)}">Bloquer</button>
      ${a.is_creator ? `<button class="btn danger" style="min-height:48px;font-size:15px;font-family:inherit" data-act="kick" data-id="${uid}">Retirer de l'activité</button>` : ''}
      <button class="btn ghost" data-act="close-sheet-btn">Fermer</button>`);
  },
  kick: async (el) => { try { await api(`/activities/${window.__activity.id}/participants/${el.dataset.id}`, { method: 'DELETE' }); closeSheet(); toast('Participant retiré'); route(); } catch (e) { fail(e); } },
  block: async (el) => { try { await api('/blocks', { method: 'POST', body: { user_id: Number(el.dataset.id) } }); closeSheet(); toast(`${el.dataset.name} est bloqué`); route(); } catch (e) { fail(e); } },
  'report-activity': () => reportSheet({ activity_id: window.__activity.id }, 'Signaler cette activité'),
  'report-user': (el) => reportSheet({ user_id: Number(el.dataset.id), activity_id: window.__activity.id }, 'Signaler cet utilisateur'),
  'report-problem': () => reportSheet({}, 'Signaler un problème'),
  tab: (el) => { state.mineTab = el.dataset.v; document.querySelectorAll('[data-act=tab]').forEach((b) => { const on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); renderMine(); },
  fb: async (el) => { try { await api(`/activities/${el.dataset.id}/feedback`, { method: 'POST', body: { again: el.dataset.v === '1' } });
    const it = window.__mine.find((x) => x.id === Number(el.dataset.id)); if (it) it.feedback = el.dataset.v === '1'; renderMine(); toast('Merci pour ton retour !'); } catch (e) { fail(e); } },
  interest: async (el) => {
    const s = new Set(state.user.interests); s.has(el.dataset.v) ? s.delete(el.dataset.v) : s.add(el.dataset.v);
    try { state.user = await api('/me', { method: 'PATCH', body: { interests: [...s] } }); meView(); } catch (e) { fail(e); }
  },
  blocked: async () => {
    try { const bl = await api('/blocks');
      openSheet(`<h2>Utilisateurs bloqués</h2>${bl.length ? bl.map((b) => `<div class="row">${avatar(b)}<div class="grow"><b>${esc(b.name)}</b><div class="muted">${esc(b.formation)}</div></div>
        <button class="btn ghost sm" data-act="unblock" data-id="${b.id}">Débloquer</button></div>`).join('') : '<p class="muted">Tu n\'as bloqué personne.</p>'}
        <button class="btn ghost" data-act="close-sheet-btn">Fermer</button>`); } catch (e) { fail(e); }
  },
  unblock: async (el) => { try { await api('/blocks/' + el.dataset.id, { method: 'DELETE' }); A.blocked(); } catch (e) { fail(e); } },
  rules: () => openSheet(`<h2>Règles d'utilisation</h2><ul>
    <li>Retrouve-toi dans des <b>lieux publics</b>, surtout pour une première rencontre.</li>
    <li>Respecte les autres : pas de harcèlement, d'insultes ni de contenu inapproprié.</li>
    <li>Ne partage pas d'informations personnelles sensibles dans les discussions.</li>
    <li>Un comportement te met mal à l'aise ? <b>Signale</b> ou <b>bloque</b>, à tout moment.</li>
    <li>Prévenir si tu ne viens plus : quitte l'activité pour libérer ta place.</li></ul>
    <button class="btn ghost" data-act="close-sheet-btn">Compris</button>`),
};
function reportSheet(target, title) {
  window.__reportTarget = target;
  openSheet(`<h2>${title}</h2><div class="field"><label for="r-reason">Que s'est-il passé ?</label><textarea class="input" id="r-reason" maxlength="500" placeholder="Explique en quelques mots"></textarea></div>
    <button class="btn" data-act="send-report">Envoyer</button><button class="btn ghost" data-act="close-sheet-btn">Annuler</button>`);
}
const PRIVACY_HTML = (contact) => `<h2>Confidentialité et mes données</h2>
  <div class="stack" style="gap:10px;font-size:14px;line-height:21px">
  <p><b>Ce que nous enregistrons :</b> ton prénom, ta formation, ton adresse e-mail, ton mot de passe (stocké chiffré, personne ne peut le lire), tes centres d'intérêt, les activités que tu crées ou rejoins, tes messages dans les discussions, et les signalements ou blocages que tu fais.</p>
  <p><b>À quoi ça sert :</b> uniquement à faire fonctionner l'appli (te connecter, te montrer les activités, discuter avec les participants) et à la modérer. Nous ne vendons rien et ne faisons pas de publicité.</p>
  <p><b>Qui voit quoi :</b> les autres étudiants voient ton prénom et ta formation. Ton e-mail n'est jamais affiché aux autres. Seuls les participants d'une activité lisent sa discussion. Les administrateurs peuvent consulter les données pour la modération (signalements, comptes bannis).</p>
  <p><b>Combien de temps :</b> tant que ton compte existe. Tu peux le supprimer à tout moment depuis ton profil : ton compte, tes participations, tes messages et tes signalements sont alors effacés, et les activités à venir que tu organisais sont annulées (les participants sont prévenus). Les connexions expirent au bout de 30 jours.</p>
  <p><b>Hébergement :</b> les données sont stockées chez des prestataires techniques (base de données Supabase, hébergement du site, envoi d'e-mails) qui peuvent être situés hors de France.</p>
  ${contact ? `<p><b>Contact :</b> ${esc(contact)}</p>` : ''}
  <p><b>Sécurité :</b> si une personne ou une activité te met mal à l'aise, signale-la ou bloque-la depuis l'appli. Retrouve-toi toujours dans un lieu public.</p></div>
  <button class="btn ghost" data-act="close-sheet-btn">Fermer</button>`;
A.privacy = async () => {
  let contact = null; try { contact = (await api('/meta')).contact; } catch { /* sans contact */ }
  openSheet(PRIVACY_HTML(contact));
};
A['ask-delete-account'] = () => openSheet(`<h2>Supprimer mon compte ?</h2>
  <p style="line-height:22px">Cette action est <b>définitive</b> : ton profil, tes participations et tes messages sont effacés. Les activités à venir que tu organises sont annulées et les participants prévenus.</p>
  <div class="field"><label for="d-pass">Confirme avec ton mot de passe</label><input class="input" id="d-pass" type="password" autocomplete="current-password"></div>
  <div id="d-err" class="err" hidden></div>
  <button class="btn danger" data-act="delete-account">Supprimer définitivement</button><button class="btn ghost" data-act="close-sheet-btn">Annuler</button>`);
A['delete-account'] = async (el) => {
  const pw = $('#d-pass').value, err = $('#d-err'); err.hidden = true;
  if (!pw) { err.textContent = 'Entre ton mot de passe.'; err.hidden = false; return; }
  el.disabled = true;
  try { await api('/me', { method: 'DELETE', body: { password: pw } }); state.user = null; notifSeen = null; setBadge(0); closeSheet(); go('/welcome'); toast('Ton compte a été supprimé'); }
  catch (e) { err.textContent = e.message; err.hidden = false; el.disabled = false; }
};
A['resend-verif'] = async () => {
  try { await api('/resend-verification', { method: 'POST', body: { email: window.__pendingEmail } }); toast('Lien renvoyé, regarde ta boîte mail'); } catch (e) { fail(e); }
};
A['send-report'] = async () => {
  const reason = $('#r-reason').value.trim(); if (!reason) { toast('Décris brièvement le problème'); return; }
  try { await api('/reports', { method: 'POST', body: { ...window.__reportTarget, reason } }); closeSheet(); toast('Merci, signalement envoyé'); } catch (e) { fail(e); }
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = A[el.dataset.act]; if (fn) { if (el.tagName === 'A') e.preventDefault(); fn(el, e); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

document.addEventListener('submit', async (e) => {
  const form = e.target.closest('[data-form]'); if (!form) return; e.preventDefault();
  const kind = form.dataset.form;
  if (kind === 'msg') {
    const input = form.elements.body; const body = input.value.trim(); if (!body) return; input.value = '';
    try { await api(`/activities/${window.__activity.id}/messages`, { method: 'POST', body: { body } }); await window.__reloadMsgs(); } catch (err) { input.value = body; fail(err); }
  } else if (kind === 'login' || kind === 'register') {
    const fd = Object.fromEntries(new FormData(form)); const err = $('#a-err'), btn = form.querySelector('.btn'); err.hidden = true;
    if (kind === 'register') {
      fd.accepted = !!form.elements.accepted.checked;
      if (!fd.accepted) { err.textContent = 'Coche la case pour accepter les règles et la politique de confidentialité.'; err.hidden = false; return; }
    }
    btn.disabled = true;
    try {
      const out = await api('/' + kind, { method: 'POST', body: fd });
      if (out && out.pending) return pendingView(out.email);   // e-mail de confirmation envoyé
      state.user = out; afterAuth();
    } catch (ex) {
      if (ex.code === 'unconfirmed') return pendingView(String(fd.email || '').trim().toLowerCase());
      err.textContent = ex.message; err.hidden = false; btn.disabled = false;
    }
  } else if (kind === 'forgot') {
    const fd = Object.fromEntries(new FormData(form)); const err = $('#a-err'), btn = form.querySelector('.btn'); err.hidden = true; btn.disabled = true;
    try {
      await api('/forgot', { method: 'POST', body: fd });
      $('#auth-body').innerHTML = `<div class="stack" style="gap:12px"><h1 style="font-size:30px;line-height:36px">Regarde ta boîte mail</h1>
        <p class="muted" style="font-size:15px;line-height:22px">Si un compte existe avec cette adresse, tu vas recevoir un lien pour choisir un nouveau mot de passe (valable 1 h). Pense à regarder les spams.</p></div>`;
      $('#auth-foot').innerHTML = '<a class="btn ghost" href="#/login" style="min-height:54px;font-size:16px">Retour à la connexion</a>';
    } catch (ex) { err.textContent = ex.message; err.hidden = false; btn.disabled = false; }
  } else if (kind === 'reset') {
    const fd = Object.fromEntries(new FormData(form)); const err = $('#a-err'), btn = form.querySelector('.btn'); err.hidden = true; btn.disabled = true;
    try { await api('/reset', { method: 'POST', body: { token: window.__resetToken, password: fd.password } }); state.user = null; go('/login'); toast('Mot de passe modifié, connecte-toi'); }
    catch (ex) { err.textContent = ex.message; err.hidden = false; btn.disabled = false; }
  } else if (kind === 'activity') {
    const f = window.__form, err = $('#f-err'); err.hidden = true; const fd = Object.fromEntries(new FormData(form));
    const show = (m) => { err.textContent = m; err.hidden = false; err.scrollIntoView({ block: 'center' }); };
    if (!fd.title.trim()) return show('Donne un nom à ton activité.');
    if (!fd.place.trim()) return show('Indique un lieu.');
    if (!fd.starts_at || isNaN(new Date(fd.starts_at))) return show('Choisis une date et une heure.');
    let max;
    if (f.places === 'unlimited') max = null;
    else if (f.places === 'other') { max = Number($('#f-other').value); if (!Number.isInteger(max) || max < 2) return show('Indique un nombre de places (2 minimum).'); }
    else max = Number(f.places);
    const payload = { title: fd.title, category: f.category, starts_at: new Date(fd.starts_at).toISOString(), place: fd.place, max_places: max, description: fd.description };
    const btn = $('#f-submit'); btn.disabled = true;
    try {
      if (f.id) { await api('/activities/' + f.id, { method: 'PATCH', body: payload }); go('/a/' + f.id); toast('Activité modifiée'); }
      else { const r = await api('/activities', { method: 'POST', body: payload }); go('/a/' + r.id); toast('Activité publiée !'); }
    } catch (ex) { btn.disabled = false; show(ex.message); }
  }
});

// ---------- routeur ----------
async function route() {
  if (cleanup) { cleanup(); cleanup = null; }
  closeSheet();
  const parts = (location.hash.slice(1) || '/').split('/').filter(Boolean);
  const [r, id] = parts;
  if (!state.user) {
    try { state.user = await api('/me'); } catch { state.user = null; }
  }
  // Lien « mot de passe oublié » reçu par e-mail : utilisable connecté ou non.
  if (state.user) startNotifPolling();
  if (r === 'reset' && id) return resetView(id);
  if (r === 'verify' && id) return verifyView(id);
  if (!state.user) {
    if (!PUBLIC_ROUTES.has(r)) state.returnTo = '/' + parts.join('/'); // on y retournera après connexion
    if (r === 'login') return loginView();
    if (r === 'register') return registerView();
    if (r === 'forgot') return forgotView();
    return welcomeView();
  }
  if (PUBLIC_ROUTES.has(r)) return go('/');
  if (!r) return homeView();
  if (r === 'a' && id) return activityView(id);
  if (r === 'new') return formView(null);
  if (r === 'edit' && id) {
    try { const a = await api('/activities/' + id); if (!a.is_creator) return go('/a/' + id); return formView(a); } catch (e) { fail(e); return go('/'); }
  }
  if (r === 'mine') return mineView();
  if (r === 'me') return meView();
  if (r === 'notifs') return notifsView();
  go('/');
}
window.addEventListener('hashchange', route);
route();
