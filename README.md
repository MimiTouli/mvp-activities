# Activités étudiantes — MVP V1 (IUT 2 Grenoble)

Une appli web mobile où les étudiants **créent** et **rejoignent** des activités. Pas de swipe, pas de match.
Le code suit les 8 écrans des maquettes :

`Bienvenue` → `Connexion` / `Inscription` → `Accueil` · `Activité` · `Créer` · `Mes activités` · `Profil`
(+ mot de passe oublié et notifications).

**Aucune dépendance à installer pour tester en local** : il suffit de **Node.js 22.13 ou plus** (serveur HTTP + SQLite intégrés).
Pour la mise en ligne, la base devient **PostgreSQL (Supabase)** : voir **[DEPLOIEMENT.md](DEPLOIEMENT.md)** (`npm install` installe alors le pilote `pg`).

## Démarrer dans VS Code

1. Installe Node.js (version **LTS**) depuis <https://nodejs.org> si `node -v` affiche moins de 22.13.
2. Dézippe le dossier, puis **Fichier → Ouvrir le dossier…** `mvp-activites`.
3. Ouvre le terminal (`Ctrl + ù` ou **Terminal → Nouveau terminal**) et lance :

```bash
npm run dev
```

4. Ouvre <http://localhost:3000>. (Ou **F5** dans VS Code : la config de débogage est fournie dans `.vscode/`.)

Le mode `dev` charge des données de démo et accepte n'importe quelle adresse e-mail.
Comptes de démo (mot de passe `demo1234`) : `emma@demo.fr`, `thomas@demo.fr`, `sarah@demo.fr`, `lucas@demo.fr`, `camille@demo.fr`, `ines@demo.fr`.
Pour tester la discussion et les places, ouvre une fenêtre privée avec un deuxième compte.

Sur ton téléphone (même Wi-Fi) : `http://<adresse-ip-de-ton-pc>:3000`. Sur mobile, « Ajouter à l'écran d'accueil » installe l'appli (icône et manifeste fournis).

### Autres commandes

| Commande | Rôle |
|---|---|
| `npm test` | 20 tests d'API (droits, places, dernière place en concurrence, blocage, mot de passe oublié, limitation…) |
| `npm start` | mode « production » (pas de données de démo) |
| `npm run reports` | affiche les signalements reçus (à lire régulièrement au début) |
| `npm run users` | liste les inscrits (prénom, e-mail, formation, signalements reçus, banni ou non) |
| `npm run seed` | recharge les données de démo (base vide uniquement) |
| `npm run migrate-sqlite` | copie `data.db` vers PostgreSQL / Supabase (une fois, base vide) |

## Ce que fait l'appli (par écran)

- **Bienvenue** : trois cartes d'exemple, « Créer un compte » / « J'ai déjà un compte ».
- **Connexion / Inscription** : prénom, formation, adresse universitaire, mot de passe. L'accès est immédiat, il n'y a pas de confirmation par e-mail. « Mot de passe oublié ? » envoie un lien (valable 1 h).
  Toutes les adresses e-mail sont acceptées (voir `ALLOWED_DOMAINS` pour réserver l'appli à certains domaines).
- **Accueil** : activités à venir, recherche (« cinéma », « foot »…), catégories, notifications (cloche). Toucher une carte ouvre la fiche : on ne rejoint **jamais** d'un seul clic.
- **Activité** : date, lieu, places (ou Illimité), description, participants, discussion, **Partager** (partage natif du téléphone, sinon lien copié), signaler. « Rejoindre » demande une confirmation. Créateur : modifier, annuler, retirer un participant. Toucher un participant : signaler / bloquer.
- **Créer** : Quoi · Catégorie · Quand · Où · Places · Description facultative → Publier.
- **Mes activités** : Rejointes / Créées, À venir / Passées, « Est-ce que tu recommencerais ? ».
- **Profil** : formation, adresse vérifiée, centres d'intérêt (modifiables), utilisateurs bloqués, règles d'utilisation, signaler un problème, déconnexion.
- Volontairement absents (comme dans le doc V1) : dating, followers/likes, IA, gamification, paiement.

## Modération : bannir, débannir, dépanner un étudiant

Le serveur peut rester allumé. Dans le dossier du projet (avec `DATABASE_URL` dans `.env`, ces commandes agissent sur la base Supabase) :

```bash
npm run admin -- users                                           # liste des inscrits
npm run admin -- ban email@exemple.fr "raison"                  # bannit : déconnecté tout de suite, connexion refusée,
                                                                 # ses activités à venir sont annulées (participants prévenus)
npm run admin -- unban email@exemple.fr                         # lève le bannissement
npm run admin -- reset-password email@exemple.fr nouveaumdp123 # nouveau mot de passe (si pas d'e-mails configurés)
```

Un compte banni ne peut pas se réinscrire avec la même adresse (mais peut en utiliser une autre : le bannissement est lié à l'adresse e-mail).

## Les e-mails (uniquement « mot de passe oublié »)

- **Sans configuration** : l'e-mail est **affiché dans le terminal** du serveur. Copie le lien dans ton navigateur.
- **En vrai** : crée un compte sur <https://resend.com>, vérifie ton domaine, puis lance avec
  `RESEND_API_KEY=... MAIL_FROM="Activités <no-reply@ton-domaine.fr>" BASE_URL=https://ton-site.fr npm start`.
  ⚠️ L'envoi via Resend est écrit d'après leur documentation mais **n'a pas pu être testé ici** (pas de clé ni d'accès réseau) : fais un essai avec ta propre adresse avant de lancer.

## Mise en ligne : checklist

1. Pas besoin de disque persistant : la base est sur Supabase (PostgreSQL). Guide pas à pas gratuit : [DEPLOIEMENT.md](DEPLOIEMENT.md). Sans `DATABASE_URL`, l'appli utilise SQLite (`data.db`) et il faudrait un disque persistant.
2. Variables d'environnement : `DATABASE_URL`, `BASE_URL`, `COOKIE_SECURE=1`, `TRUST_PROXY=1`, et `RESEND_API_KEY` + `MAIL_FROM` pour les e-mails (voir `.env.example`).
3. Lance avec `npm start` (**jamais** `npm run dev` en ligne : il charge des comptes de démo connus de tous).
4. Sauvegarde régulièrement la base (`pg_dump` pour PostgreSQL, ou le fichier `data.db` pour SQLite).
5. Avant d'inviter des étudiants : mentions légales / politique de confidentialité (RGPD), et décide qui lit les signalements (`npm run reports`).

Déjà dans cette version : case d'acceptation + politique de confidentialité, suppression de compte en libre-service, vérification d'e-mail (optionnelle), limites anti-spam (15 messages/minute, 6 créations/heure, 10 activités à venir par personne).

Pas encore dans le MVP : notifications push et rappels avant l'activité, écran d'administration, tableau de bord des métriques (activités créées / rejointes / réalisées).

## Configuration

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `3000` | port HTTP |
| `BASE_URL` | `http://localhost:PORT` | adresse utilisée dans les liens des e-mails |
| `ALLOWED_DOMAINS` | `*` (tout le monde) | pour restreindre : `ALLOWED_DOMAINS=etu.univ-grenoble-alpes.fr,univ-grenoble-alpes.fr` |
| `DEV=1` ou `--dev` | off | données de démo |
| `RESEND_API_KEY`, `MAIL_FROM` | — | envoi réel des e-mails |
| `COOKIE_SECURE=1` | off | cookie `Secure` (HTTPS) |
| `TRUST_PROXY=1` | off | lit l'IP dans `X-Forwarded-For` |
| `CONTACT_EMAIL` | — | adresse de contact affichée dans la politique de confidentialité |
| `REQUIRE_EMAIL_VERIFICATION` | off | `1` = l'adresse e-mail doit être confirmée avant la première connexion |
| `BREVO_API_KEY` / `RESEND_API_KEY` | — | envoi réel des e-mails (voir `.env.example`) |
| `DATABASE_URL` | — | adresse PostgreSQL (Supabase) ; absente = SQLite |
| `DATABASE_CA` | — | chemin du certificat racine pour vérifier le serveur PostgreSQL (facultatif) |
| `PG_POOL` | `5` | connexions PostgreSQL simultanées maximum |
| `DB_PATH` | `./data.db` | fichier SQLite (mode sans `DATABASE_URL`) |

## Structure

```
server.js        API REST + fichiers statiques (aucun framework)
db.js            base de données : SQLite ou PostgreSQL (même API asynchrone) + schéma
env.js           lit le fichier .env
DEPLOIEMENT.md   mise en ligne gratuite (Supabase + Render)
mailer.js        envoi d'e-mails (console ou Resend)
seed.js          données de démo
scripts/         reports.js (signalements) · admin.js (inscrits, ban, mot de passe) · migrate-sqlite-to-pg.js
public/          index.html · style.css · app.js (appli en JS vanilla, routage par #/…) · icônes + manifest
test/            tests d'API (node:test)
.vscode/         configuration de débogage (F5)
```

Sécurité déjà en place : mots de passe hachés (scrypt), session par cookie `HttpOnly` + `SameSite=Lax` (expire après 30 jours), accès PostgreSQL chiffré (TLS) avec sécurité par lignes activée, jetons « mot de passe oublié » stockés hachés
et à usage unique, limitation des tentatives (connexion, inscription, mot de passe oublié), requêtes SQL paramétrées,
affichage échappé (pas d'injection HTML), accès aux discussions réservé aux participants, activités des utilisateurs bloqués masquées.
