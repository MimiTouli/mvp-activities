# Mise en ligne gratuite : Supabase (base de données) + Render (site)

Au final : une vraie base PostgreSQL que tu consultes dans un tableau de bord web (utilisateurs, activités, signalements, messages),
un site accessible en HTTPS, et plus aucune dépendance à ton PC. Tout est gratuit au moment où ce guide est écrit ; les offres changent,
vérifie les limites sur les sites avant de t'engager.

## 1. Créer la base (Supabase)

1. Crée un compte sur <https://supabase.com> et **active la double authentification** (Account → Security) : ce compte donne accès à toutes les données.
2. **New project** : donne un nom, choisis une région proche (Paris / Frankfurt) et **un mot de passe de base solide** (note-le, il ne se réaffiche pas).
3. Quand le projet est prêt, clique sur le bouton **Connect** en haut du tableau de bord, choisis **Session pooler** et copie l'adresse
   (elle ressemble à `postgresql://postgres.xxxx:[YOUR-PASSWORD]@aws-0-xx.pooler.supabase.com:5432/postgres`).
   Remplace `[YOUR-PASSWORD]` par ton mot de passe. S'il contient des caractères spéciaux (`@ : / # ?`), écris-les en code (`%40 %3A %2F %23 %3F`).
   Prends « Session pooler » et non « Direct connection » : la connexion directe n'utilise que l'IPv6, que beaucoup d'hébergeurs gratuits ne gèrent pas.

Les tables se créent toutes seules au premier démarrage de l'appli. L'appli y active aussi la sécurité par lignes (RLS) sans aucune règle :
l'API publique automatique de Supabase ne peut donc rien lire ; seul ton serveur accède aux données.

## 2. Tester en local avec cette base

```bash
npm install                      # une seule fois (installe le pilote PostgreSQL « pg »)
copy .env.example .env           # (Mac/Linux : cp .env.example .env)
```

Ouvre `.env` dans VS Code, colle l'adresse après `DATABASE_URL=`, puis :

```bash
npm start
```

Le terminal affiche `[base : PostgreSQL]`. Crée un compte sur <http://localhost:3000>, puis ouvre Supabase → **Table Editor** : tu vois la table `users`.
(Ne lance pas `npm run dev` avec cette base : il y chargerait des comptes de démo.)

**Copier tes comptes et activités de test** (facultatif) : `npm run migrate-sqlite` copie `data.db` vers Supabase, une seule fois, sur une base vide.

## 3. Mettre le site en ligne (Render)

1. Mets le projet sur GitHub (dépôt **privé**). Le fichier `.gitignore` empêche déjà d'envoyer `.env` et `data.db` : vérifie qu'ils n'apparaissent pas.
2. Sur <https://render.com> (connexion avec GitHub) : **New → Web Service**, choisis le dépôt, puis :
   - Build command : `npm install`
   - Start command : `npm start`
   - Instance type : **Free**
3. **Environment** (variables) :

   | Variable | Valeur |
   |---|---|
   | `DATABASE_URL` | l'adresse Supabase |
   | `BASE_URL` | l'adresse que Render te donne (`https://xxx.onrender.com`) |
   | `COOKIE_SECURE` | `1` |
   | `TRUST_PROXY` | `1` |
   | `NODE_VERSION` | `22` |

4. Déploie. Teste `https://xxx.onrender.com/api/health` : tu dois voir `{"ok":true}`.

Sur l'offre gratuite de Render, le site s'endort après 15 minutes sans visite et met environ une minute à se réveiller.
Les connexions des étudiants survivent à ce réveil (elles sont enregistrées dans la base).

## 3 bis. Vérification d'e-mail (recommandée en public) avec Brevo, gratuit

Sans elle, n'importe qui peut créer de faux comptes avec de fausses adresses. Avec elle, l'étudiant doit cliquer sur un lien reçu par e-mail.

1. Crée un compte sur <https://brevo.com> (offre gratuite, environ 300 e-mails par jour au moment de l'écriture).
2. **Senders, Domains & Dedicated IPs → Senders → Add a sender** : renseigne ton nom et une adresse e-mail que tu possèdes (Gmail possible), puis clique sur le lien de validation reçu.
3. **SMTP & API → API Keys → Generate a new API key** : copie la clé.
4. Dans Render → Environment, ajoute :

   | Variable | Valeur |
   |---|---|
   | `BREVO_API_KEY` | la clé Brevo |
   | `MAIL_FROM` | `Activités <ton.adresse@gmail.com>` (l'adresse validée à l'étape 2) |
   | `REQUIRE_EMAIL_VERIFICATION` | `1` |
   | `CONTACT_EMAIL` | une adresse que tu lis (affichée dans la politique de confidentialité) |

5. Teste avec **ta propre adresse** : crée un compte, tu dois recevoir le lien (regarde les spams). L'envoi par Brevo est écrit d'après leur documentation mais n'a pas pu être testé avec une vraie clé : fais ce test avant d'inviter du monde.
   Les e-mails envoyés depuis une adresse Gmail finissent plus souvent dans les spams ; un nom de domaine à toi (environ 10 €/an) améliore nettement cela.

## 4. Éviter les mises en veille (gratuit)

Crée un moniteur sur <https://uptimerobot.com> (offre gratuite) : type HTTP(s), adresse `https://xxx.onrender.com/api/health`, intervalle 5 minutes.
Cela garde le site réveillé et génère de l'activité sur la base (Supabase met en pause les projets gratuits restés inactifs une semaine ;
une pause se lève d'un clic sur « Resume project » et les données sont conservées).

## 5. Gérer les utilisateurs

- **Voir les données** : Supabase → Table Editor (`users`, `activities`, `reports`, `messages`…) ou SQL Editor.
- **Bannir proprement** (déconnexion, activités annulées, participants prévenus) : depuis ton PC, avec `DATABASE_URL` dans `.env` :
  `npm run admin -- ban email@exemple.fr "raison"` · `npm run admin -- unban email@exemple.fr` · `npm run users` · `npm run reports`.
  Cocher `banned = 1` dans le Table Editor coupe aussi l'accès, mais sans annuler les activités ni prévenir personne.
- **Sauvegardes** : l'offre gratuite de Supabase ne garantit pas de sauvegardes téléchargeables. Fais régulièrement une copie
  (`pg_dump "<adresse>" > sauvegarde.sql`, outil fourni avec PostgreSQL) et garde-la hors de GitHub.

## 6. Sécurité : check-list

- [ ] Double authentification sur Supabase, Render et GitHub.
- [ ] `.env` jamais envoyé sur GitHub ; le mot de passe de la base n'existe que dans `.env` (ton PC) et dans les variables de Render.
- [ ] Dépôt GitHub privé.
- [ ] `COOKIE_SECURE=1` et `TRUST_PROXY=1` en ligne ; jamais `npm run dev` en ligne.
- [ ] `CONTACT_EMAIL` rempli ; relis la politique de confidentialité (écran Profil → Confidentialité) et fais-la relire par quelqu'un de compétent (je ne suis pas juriste).
- [ ] Une personne qui lit les signalements (`npm run reports`) tous les jours au début ; préviens le BDE ou l'IUT du lancement.
- [ ] Ces données t'engagent : ne consulte les e-mails et les messages que pour la modération.
