'use strict';
/* Français / English : traduit l'affichage à la volée (textes, placeholders, dates) + boutons de langue.
   Le texte d'origine de l'appli reste en français ; en « English », chaque texte connu est remplacé.
   Un texte inconnu reste en français (rien ne casse). Le contenu des utilisateurs n'est jamais traduit. */
(function () {
  let LANG = 'fr';
  try {
    LANG = localStorage.getItem('lang') || ((navigator.language || 'fr').toLowerCase().startsWith('fr') ? 'fr' : 'en');
  } catch (e) { /* stockage indisponible */ }

  // ---------- dictionnaire : « français ⇒ anglais », une ligne par texte ----------
  const D = Object.create(null);
  `Campus UGA ⇒ UGA campus
Activités près de toi ⇒ Activities near you
Rechercher une activité ⇒ Search for an activity
cinéma, foot, révision… ⇒ cinema, football, study…
Tout ⇒ All
Café ⇒ Coffee
Cinéma ⇒ Cinema
Jeux ⇒ Games
Révisions ⇒ Study
Extérieur ⇒ Outdoors
Sorties ⇒ Going out
Autre ⇒ Other
Café / sorties ⇒ Coffee / outings
Cinéma / culture ⇒ Cinema / culture
Chargement… ⇒ Loading…
Aucun résultat ⇒ No results
Aucune activité pour l'instant ⇒ No activities yet
Essaie un autre mot ou une autre catégorie. ⇒ Try another word or category.
Lance la première : ça prend moins d'une minute. ⇒ Start the first one: it takes less than a minute.
Créer une activité ⇒ Create an activity
Annulée ⇒ Cancelled
Inscrit ⇒ Joined
Complet ⇒ Full
Rejoindre ⇒ Join
REJOINDRE ⇒ JOIN
Illimité ⇒ Unlimited
Retour ⇒ Back
Retour à l'accueil ⇒ Back to home
Activité introuvable ⇒ Activity not found
Cette activité a été annulée. ⇒ This activity was cancelled.
Places ⇒ Spots
Modifier l'activité ⇒ Edit activity
Annuler l'activité ⇒ Cancel activity
Activité terminée ⇒ Activity ended
Tu participes · Quitter ⇒ You're in · Leave
Partager ⇒ Share
Signaler cette activité ⇒ Report this activity
Écrire un message ⇒ Write a message
Envoyer ⇒ Send
Aucun message. Dis bonjour ou donne un point de rendez-vous ! ⇒ No messages yet. Say hi or suggest a meeting point!
Discussion fermée. ⇒ Discussion closed.
Rejoins l'activité pour discuter avec les participants. ⇒ Join the activity to chat with the participants.
Fermer ⇒ Close
Nouvelle activité ⇒ New activity
Quoi ? ⇒ What?
Catégorie ⇒ Category
Quand ? ⇒ When?
Où ? ⇒ Where?
Privilégie un lieu public pour que tout le monde se sente à l'aise. ⇒ Pick a public place so everyone feels comfortable.
Nombre de places ⇒ Number of spots
(facultatif) ⇒ (optional)
On va faire une partie puis peut-être prendre un café. ⇒ We'll play a game, then maybe grab a coffee.
Enregistrer ⇒ Save
Publier l'activité ⇒ Publish activity
Donne un nom à ton activité. ⇒ Give your activity a name.
Indique un lieu. ⇒ Enter a place.
Choisis une date et une heure. ⇒ Pick a date and time.
Indique un nombre de places (2 minimum). ⇒ Enter a number of spots (2 minimum).
Activité modifiée ⇒ Activity updated
Activité publiée ! ⇒ Activity published!
Activité annulée ⇒ Activity cancelled
Mes activités ⇒ My activities
Rejointes ⇒ Joined
Créées ⇒ Created
À venir ⇒ Upcoming
Passées ⇒ Past
Est-ce que tu recommencerais ? ⇒ Would you do it again?
Oui ⇒ Yes
Pas vraiment ⇒ Not really
Tu n'as rien de prévu. Propose quelque chose ! ⇒ You have nothing planned. Suggest something!
Aucune activité à venir. Va en rejoindre une ! ⇒ No upcoming activities. Go join one!
Créer ⇒ Create
Voir les activités ⇒ See activities
Merci pour ton retour ! ⇒ Thanks for your feedback!
Profil ⇒ Profile
Accueil ⇒ Home
Adresse universitaire ⇒ University email
Centres d'intérêt ⇒ Interests
Activités ⇒ Activities
Activités rejointes ⇒ Joined activities
Activités créées ⇒ Created activities
Sécurité ⇒ Safety
Utilisateurs bloqués ⇒ Blocked users
Règles d'utilisation ⇒ Community rules
Confidentialité et mes données ⇒ Privacy and my data
Signaler un problème ⇒ Report a problem
Se déconnecter ⇒ Log out
Supprimer mon compte ⇒ Delete my account
Apparence ⇒ Appearance
Clair ⇒ Light
Sombre ⇒ Dark
Langue ⇒ Language
Navigation principale ⇒ Main navigation
Rien de nouveau pour l'instant. ⇒ Nothing new yet.
Fais des trucs avec d'autres étudiants. ⇒ Do things with other students.
Crée une activité ou rejoins celle d'un autre étudiant du campus UGA. Tu les connais déjà ou pas, peu importe. ⇒ Create an activity or join another student's at UGA campus. Whether you already know them or not doesn't matter.
Créer un compte ⇒ Create an account
J'ai déjà un compte ⇒ I already have an account
Lundi ⇒ Monday
Mardi ⇒ Tuesday
Mercredi ⇒ Wednesday
Jeudi ⇒ Thursday
Vendredi ⇒ Friday
Samedi ⇒ Saturday
Dimanche ⇒ Sunday
Aujourd'hui ⇒ Today
Demain ⇒ Tomorrow
Content de te revoir ⇒ Good to see you again
Connecte-toi pour retrouver tes activités. ⇒ Log in to find your activities.
Adresse e-mail ⇒ Email address
Mot de passe ⇒ Password
Mot de passe oublié ? ⇒ Forgot password?
Se connecter ⇒ Log in
Pas encore de compte ? ⇒ No account yet?
S'inscrire ⇒ Sign up
Crée ton compte ⇒ Create your account
30 secondes, puis tu vois les activités. ⇒ 30 seconds, then you see the activities.
Prénom ⇒ First name
8 caractères minimum ⇒ 8 characters minimum
Elle sert à te connecter et à récupérer ton mot de passe. Les autres ne la voient pas. ⇒ It's used to log you in and recover your password. Others can't see it.
J'ai lu et j'accepte les ⇒ I've read and accept the
règles d'utilisation et la politique de confidentialité ⇒ community rules and privacy policy
. Je m'engage à respecter les autres étudiants et à privilégier les lieux publics. ⇒ . I commit to respecting other students and meeting in public places.
Créer mon compte ⇒ Create my account
Déjà un compte ? ⇒ Already have an account?
Coche la case pour accepter les règles et la politique de confidentialité. ⇒ Tick the box to accept the rules and privacy policy.
Mot de passe oublié ⇒ Forgot password
Entre ton adresse e-mail : on t'envoie un lien pour en choisir un nouveau. ⇒ Enter your email address: we'll send you a link to choose a new one.
Envoyer le lien ⇒ Send link
Regarde ta boîte mail ⇒ Check your inbox
Si un compte existe avec cette adresse, tu vas recevoir un lien pour choisir un nouveau mot de passe (valable 1 h). Pense à regarder les spams. ⇒ If an account exists with this address, you'll get a link to choose a new password (valid for 1 hour). Remember to check your spam.
Retour à la connexion ⇒ Back to login
Nouveau mot de passe ⇒ New password
Choisis un mot de passe d'au moins 8 caractères. ⇒ Choose a password of at least 8 characters.
Mot de passe modifié, connecte-toi ⇒ Password changed, log in
On a envoyé un lien de confirmation à ⇒ We sent a confirmation link to
. Clique dessus pour activer ton compte (valable 24 h). Pense à regarder les spams. ⇒ . Click it to activate your account (valid for 24 hours). Remember to check your spam.
Renvoyer le lien ⇒ Resend link
Lien renvoyé, regarde ta boîte mail ⇒ Link resent, check your inbox
Confirmation en cours… ⇒ Confirming…
Lien invalide ⇒ Invalid link
Adresse confirmée, bienvenue ! ⇒ Email confirmed, welcome!
Tu pourras discuter avec les participants et quitter l'activité à tout moment. ⇒ You'll be able to chat with the participants and leave the activity at any time.
Confirmer ⇒ Confirm
Annuler ⇒ Cancel
Tu participes ! ⇒ You're in!
Quitter l'activité ? ⇒ Leave the activity?
Ta place sera libérée pour quelqu'un d'autre. ⇒ Your spot will be freed up for someone else.
Quitter ⇒ Leave
Rester ⇒ Stay
Annuler l'activité ? ⇒ Cancel the activity?
Les participants seront prévenus. Cette action est définitive. ⇒ Participants will be notified. This can't be undone.
Garder ⇒ Keep
Signaler ⇒ Report
Bloquer ⇒ Block
Retirer de l'activité ⇒ Remove from activity
Participant retiré ⇒ Participant removed
Signaler cet utilisateur ⇒ Report this user
Que s'est-il passé ? ⇒ What happened?
Explique en quelques mots ⇒ Explain in a few words
Décris brièvement le problème ⇒ Briefly describe the problem
Merci, signalement envoyé ⇒ Thanks, report sent
Débloquer ⇒ Unblock
Tu n'as bloqué personne. ⇒ You haven't blocked anyone.
Retrouve-toi dans des ⇒ Meet in
lieux publics ⇒ public places
, surtout pour une première rencontre. ⇒ , especially for a first meeting.
Respecte les autres : pas de harcèlement, d'insultes ni de contenu inapproprié. ⇒ Respect others: no harassment, insults or inappropriate content.
Ne partage pas d'informations personnelles sensibles dans les discussions. ⇒ Don't share sensitive personal information in discussions.
Un comportement te met mal à l'aise ? ⇒ Does someone's behavior make you uncomfortable?
Signale ⇒ Report
ou ⇒ or
bloque ⇒ block
, à tout moment. ⇒ , at any time.
Prévenir si tu ne viens plus : quitte l'activité pour libérer ta place. ⇒ Let us know if you can't come: leave the activity to free up your spot.
Compris ⇒ Got it
Ce que nous enregistrons : ⇒ What we store:
ton prénom, ton adresse e-mail, ton mot de passe (stocké chiffré, personne ne peut le lire), tes centres d'intérêt, les activités que tu crées ou rejoins, tes messages dans les discussions, et les signalements ou blocages que tu fais. ⇒ your first name, your email address, your password (stored encrypted, nobody can read it), your interests, the activities you create or join, your messages in discussions, and the reports or blocks you make.
À quoi ça sert : ⇒ What it's for:
uniquement à faire fonctionner l'appli (te connecter, te montrer les activités, discuter avec les participants) et à la modérer. Nous ne vendons rien et ne faisons pas de publicité. ⇒ only to make the app work (log you in, show you activities, chat with participants) and to moderate it. We sell nothing and show no ads.
Qui voit quoi : ⇒ Who sees what:
les autres étudiants voient ton prénom. Ton e-mail n'est jamais affiché aux autres. Seuls les participants d'une activité lisent sa discussion. Les administrateurs peuvent consulter les données pour la modération (signalements, comptes bannis). ⇒ other students see your first name. Your email is never shown to others. Only an activity's participants can read its discussion. Administrators can consult the data for moderation (reports, banned accounts).
Combien de temps : ⇒ How long:
tant que ton compte existe. Tu peux le supprimer à tout moment depuis ton profil : ton compte, tes participations, tes messages et tes signalements sont alors effacés, et les activités à venir que tu organisais sont annulées (les participants sont prévenus). Les connexions expirent au bout de 30 jours. ⇒ as long as your account exists. You can delete it at any time from your profile: your account, participations, messages and reports are then erased, and upcoming activities you organized are cancelled (participants are notified). Logins expire after 30 days.
Hébergement : ⇒ Hosting:
les données sont stockées chez des prestataires techniques (base de données Supabase, hébergement du site, envoi d'e-mails) qui peuvent être situés hors de France. ⇒ your data is stored with technical providers (Supabase database, site hosting, email sending) who may be located outside France.
Contact : ⇒ Contact:
Sécurité : ⇒ Safety:
si une personne ou une activité te met mal à l'aise, signale-la ou bloque-la depuis l'appli. Retrouve-toi toujours dans un lieu public. ⇒ if a person or activity makes you uncomfortable, report or block them from the app. Always meet in a public place.
Supprimer mon compte ? ⇒ Delete my account?
Cette action est ⇒ This action is
définitive ⇒ final
: ton profil, tes participations et tes messages sont effacés. Les activités à venir que tu organises sont annulées et les participants prévenus. ⇒ : your profile, participations and messages are erased. Upcoming activities you organize are cancelled and participants are notified.
Confirme avec ton mot de passe ⇒ Confirm with your password
Supprimer définitivement ⇒ Delete permanently
Entre ton mot de passe. ⇒ Enter your password.
Ton compte a été supprimé ⇒ Your account has been deleted
Copie ce lien : ⇒ Copy this link:
Lien copié ⇒ Link copied
Une erreur est survenue ⇒ Something went wrong
Erreur réseau ⇒ Network error
Trop de tentatives, réessaie dans quelques minutes ⇒ Too many attempts, try again in a few minutes
Ce lien est invalide ou a expiré ⇒ This link is invalid or has expired
Accepte les règles d'utilisation et la politique de confidentialité pour continuer ⇒ Accept the community rules and privacy policy to continue
E-mail invalide ⇒ Invalid email
Mot de passe : 8 caractères minimum ⇒ Password: 8 characters minimum
Un compte existe déjà avec cet e-mail ⇒ An account already exists with this email
E-mail ou mot de passe incorrect ⇒ Incorrect email or password
Ce compte a été suspendu. ⇒ This account has been suspended.
Confirme ton adresse e-mail : clique sur le lien reçu par e-mail. ⇒ Confirm your email address: click the link you received by email.
Mot de passe incorrect ⇒ Incorrect password
Connecte-toi ⇒ Log in
Réservé au créateur ⇒ Reserved for the creator
Activité annulée ⇒ Activity cancelled
Cette activité est annulée ⇒ This activity is cancelled
Cette activité est déjà passée ⇒ This activity has already taken place
Le créateur ne peut pas quitter : annule l'activité à la place ⇒ The creator can't leave: cancel the activity instead
Tu ne peux pas te retirer toi-même ⇒ You can't remove yourself
Rejoins l'activité pour accéder à la discussion ⇒ Join the activity to access the discussion
L'activité n'a pas encore eu lieu ⇒ The activity hasn't taken place yet
Utilisateur invalide ⇒ Invalid user
Utilisateur introuvable ⇒ User not found
Catégorie invalide ⇒ Invalid category
Date invalide ⇒ Invalid date
La date doit être dans le futur ⇒ The date must be in the future
Nombre de places : entre 2 et 500, ou illimité ⇒ Number of spots: between 2 and 500, or unlimited
Description trop longue (max 1000) ⇒ Description too long (max 1000)
Erreur serveur ⇒ Server error
Introuvable ⇒ Not found`.split('\n').forEach((l) => { const i = l.indexOf(' ⇒ '); if (i > 0) D[l.slice(0, i)] = l.slice(i + 3); });

  const FIELDS = { 'e-mail': 'email', 'mot de passe': 'password', 'prénom': 'first name', 'titre': 'title', 'lieu': 'place', 'message': 'message', 'motif': 'reason' };
  const fld = (f) => FIELDS[f] || f;
  const TIME = /\b(\d{1,2})h(\d{2})\b/g;
  const P = [
    [/^Rejoindre «\s*(.+?)\s*»\s*\?$/, (m) => `Join “${m[1]}”?`],
    [/^(\d+) places? restantes?$/, (m) => `${m[1]} spot${m[1] === '1' ? '' : 's'} left`],
    [/^(\d+) nouvelles notifications$/, (m) => `${m[1]} new notifications`],
    [/^(.+) est bloqué$/, (m) => `${m[1]} is blocked`],
    [/^«\s*(.+?)\s*» a été (annulée|modifiée)$/, (m) => `“${m[1]}” was ${m[2] === 'annulée' ? 'cancelled' : 'updated'}`],
    [/^(.+) a rejoint «\s*(.+?)\s*»$/, (m) => `${m[1]} joined “${m[2]}”`],
    [/^Tu as été retiré de «\s*(.+?)\s*»$/, (m) => `You were removed from “${m[1]}”`],
    [/^(.+) dans «\s*(.+?)\s*» : (.*)$/, (m) => `${m[1]} in “${m[2]}”: ${m[3]}`],
    [/^par (.+)$/, (m) => `by ${m[1]}`],
    [/^Il y a déjà (\d+) participants$/, (m) => `There are already ${m[1]} participants`],
    [/^Tu as déjà (\d+) activités à venir.*$/, (m) => `You already have ${m[1]} upcoming activities: cancel one or wait until they've taken place.`],
    [/^Champ obligatoire : (.+)$/, (m) => `Required field: ${fld(m[1])}`],
    [/^Champ invalide : (.+)$/, (m) => `Invalid field: ${fld(m[1])}`],
    [/^(.+) est trop long \(max (\d+)\)$/, (m) => `${fld(m[1])} is too long (max ${m[2]})`],
    [/^(.*) Connecte-toi : on pourra te renvoyer un lien\.$/, (m) => `${core(m[1])} Log in: we can send you a new link.`],
    [/^Utilise ton adresse universitaire.*$/, () => 'Use your university email address (e.g. firstname.lastname@etu.univ-grenoble-alpes.fr)'],
  ];

  function core(c) {
    if (D[c] !== undefined) return D[c];
    if (!c) return c;
    if (c.includes('·')) return c.split(/(\s?·\s?)/).map((p, i) => (i % 2 ? p : core(p))).join('');
    for (const [re, fn] of P) { const m = c.match(re); if (m) return fn(m); }
    return c.replace(TIME, '$1:$2');
  }
  function tr(s) {
    const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!m[2]) return s;
    const c = m[2].replace(/\s+/g, ' ');
    const out = core(c);
    return out === c ? s : m[1] + out + m[3];
  }

  // ---------- dates en anglais (l'appli demande « fr-FR ») ----------
  for (const fn of ['toLocaleDateString', 'toLocaleString']) {
    const orig = Date.prototype[fn];
    Date.prototype[fn] = function (loc, opts) { return orig.call(this, loc === 'fr-FR' && LANG === 'en' ? 'en-GB' : loc, opts); };
  }

  // ---------- application sur la page ----------
  const SKIP = '[data-nt], .card-title, .msg, .person, h1[style*="28px"]';
  const R = new WeakMap(), RA = new WeakMap();
  const ATTRS = ['placeholder', 'aria-label', 'title'];
  let queued = false;

  function pass() {
    queued = false;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const p = n.parentElement;
      if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName) || p.closest(SKIP)) continue;
      const rec = R.get(n);
      if (LANG === 'fr') { if (rec) { if (n.data === rec.out) n.data = rec.src; R.delete(n); } continue; }
      if (rec && n.data === rec.out) continue;
      const src = n.data, out = tr(src);
      if (out !== src) { R.set(n, { src, out }); n.data = out; } else R.delete(n);
    }
    for (const el of document.querySelectorAll('[placeholder],[aria-label],[title]')) {
      if (el.closest(SKIP)) continue;
      const recs = RA.get(el) || {};
      for (const a of ATTRS) {
        const cur = el.getAttribute(a); if (cur == null) continue;
        const rec = recs[a];
        if (LANG === 'fr') { if (rec) { if (cur === rec.out) el.setAttribute(a, rec.src); delete recs[a]; } continue; }
        if (rec && cur === rec.out) continue;
        const out = tr(cur);
        if (out !== cur) { recs[a] = { src: cur, out }; el.setAttribute(a, out); } else delete recs[a];
      }
      RA.set(el, recs);
    }
    document.title = 'LINKZ';
    toggles();
  }

  // ---------- boutons de langue ----------
  function toggles() {
    const v = document.getElementById('view'); if (!v) return;
    const other = LANG === 'fr' ? 'en' : 'fr', label = other === 'en' ? 'English' : 'Français';
    const mk = () => {
      const b = document.createElement('button');
      b.className = 'pillbtn'; b.type = 'button'; b.setAttribute('data-lang-pill', ''); b.setAttribute('data-nt', '');
      b.style.cssText = 'height:36px;padding:0 14px;font-size:13px'; return b;
    };
    const hero = v.querySelector('.wel-hero');
    if (hero && !hero.querySelector('[data-lang-pill]')) { const b = mk(); b.style.position = 'absolute'; b.style.right = '20px'; b.style.top = '28px'; hero.appendChild(b); }
    const auth = v.querySelector('.auth');
    if (auth && !hero) {
      const top = v.firstElementChild;
      if (top && top !== auth && top.querySelector('.iconbtn') && !top.querySelector('[data-lang-pill]')) {
        top.style.display = 'flex'; top.style.justifyContent = 'space-between'; top.style.alignItems = 'center'; top.appendChild(mk());
      }
    }
    for (const b of v.querySelectorAll('[data-lang-pill]')) { b.setAttribute('data-lang', other); if (b.textContent !== label) b.textContent = label; }
    const kick = [...v.querySelectorAll('h2.kicker')].find((h) => /^(Apparence|Appearance)$/.test(h.textContent.trim()));
    if (kick) {
      const box = kick.parentElement;
      if (!(box.previousElementSibling && box.previousElementSibling.hasAttribute('data-lang-block'))) {
        const blk = document.createElement('div');
        blk.className = 'stack'; blk.style.gap = '10px'; blk.setAttribute('data-lang-block', '');
        blk.innerHTML = '<h2 class="kicker">Langue</h2><div class="seg" role="group"><button type="button" data-nt data-lang="fr">Français</button><button type="button" data-nt data-lang="en">English</button></div>';
        box.before(blk);
      }
    }
    for (const b of v.querySelectorAll('[data-lang-block] [data-lang]')) {
      const on = b.getAttribute('data-lang') === LANG;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    }
  }

  function setLang(l) {
    if (l !== 'fr' && l !== 'en') return;
    LANG = l;
    try { localStorage.setItem('lang', l); } catch (e) { /* ignoré */ }
    document.documentElement.lang = l;
    pass();
    const h = location.hash;
    if (typeof window.route === 'function' && !/^#\/(welcome|login|register|forgot|reset)/.test(h)) window.route();
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lang]');
    if (b) setLang(b.getAttribute('data-lang'));
  });
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(pass); } };
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  document.documentElement.lang = LANG;
  schedule();
  window.__i18n = { tr, setLang, get lang() { return LANG; } };
})();
