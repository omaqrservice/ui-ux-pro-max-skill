# Commande QR restaurant : version production

Les clients scannent le QR code posé sur leur table, choisissent leurs plats et
leur moyen de paiement sur leur téléphone, **sans créer de compte ni installer
d'application**. La commande arrive en direct sur l'écran **Cuisine**, et le
**Patron** suit le chiffre du jour, les plats vendus et le menu.

- Base de données et temps réel : **Supabase** (Postgres + Realtime + Auth)
- Hébergement du site : **Netlify** ou **Vercel** (site statique, aucun serveur à gérer)
- Option : **serveur IA** (Claude, via l'API Anthropic) pour aider le client à commander
  et répondre aux questions du patron

## Contenu du dossier

| Fichier | Rôle |
|---|---|
| `index.html` | L'application (4 écrans : QR codes, Menu client, Cuisine, Patron) |
| `config.js` | **Le seul fichier à modifier** : clés Supabase, nom, tables, devise, paiements, menu de départ |
| `schema.sql` | Tables, règles de sécurité, temps réel et menu d'exemple, à coller dans Supabase |
| `supabase/functions/serveur-ia/index.ts` | Option IA (à déployer seulement si vous la voulez) |

Les écrans :

| Adresse | Qui | Accès |
|---|---|---|
| `…/#table-7` | Client de la table 7 | Public, sans compte |
| `…/#cuisine` | Cuisine | Compte du personnel |
| `…/#patron` | Patron | Compte « patron » |
| `…/#qr` | Patron / équipe | Compte du personnel |

---

## Mise en place pas à pas

Comptez environ une heure la première fois. Il faut un ordinateur, une adresse
email et une connexion internet.

### Étape 1 : créer le projet Supabase

1. Allez sur **https://supabase.com**, créez un compte (de préférence avec
   l'email du restaurant), puis **New project**.
2. Donnez un nom (ex. `le-bon-gout`), choisissez un mot de passe de base de
   données (notez-le dans un endroit sûr) et la **région la plus proche** du restaurant.
3. Attendez que le projet soit prêt (une à deux minutes).

### Étape 2 : créer la base de données

1. Dans le menu de gauche, ouvrez **SQL Editor** puis **New query**.
2. Ouvrez le fichier `schema.sql` avec un éditeur de texte (Bloc-notes suffit),
   copiez **tout** son contenu et collez-le dans Supabase.
3. Cliquez sur **Run**. Le message « Success » doit apparaître.

Le fichier peut être relancé sans danger (après une mise à jour par exemple) :
il ne supprime ni commandes ni plats.

### Étape 3 : créer les comptes du personnel

1. Menu **Authentication** > **Users** > **Add user** > **Create new user**.
2. Entrez l'email et un mot de passe pour le patron. Cochez **Auto Confirm User**
   (sinon le compte doit d'abord confirmer son email).
3. Recommencez pour chaque compte de cuisine (un compte partagé « cuisine » sur
   la tablette de la cuisine suffit souvent).
4. Retournez dans **SQL Editor** et donnez son rôle à chaque compte (remplacez les emails) :

   ```sql
   insert into public.staff (user_id, role, display_name)
   select id, 'patron', 'Patron' from auth.users where email = 'patron@exemple.com';

   insert into public.staff (user_id, role, display_name)
   select id, 'cuisine', 'Cuisine' from auth.users where email = 'cuisine@exemple.com';
   ```

   - `patron` : tout (cuisine, tableau de bord, menu, QR codes)
   - `cuisine` : écran cuisine et QR codes, pas le tableau de bord ni le menu

5. Conseillé : dans les réglages d'authentification (**Authentication** >
   **Sign In / Providers** selon la version du tableau de bord), désactivez
   **Allow new users to sign up**. Même si quelqu'un créait un compte, il ne
   verrait rien tant qu'il n'est pas dans la table `staff`, mais autant fermer la porte.

Pour retirer l'accès à quelqu'un : `delete from public.staff where user_id = (select id from auth.users where email = '...');`
ou supprimez l'utilisateur dans **Authentication** > **Users**.

### Étape 4 : remplir `config.js`

1. Dans Supabase : **Project Settings** > **API** (ou **API Keys**). Copiez :
   - l'**URL du projet** (`https://xxxx.supabase.co`) dans `SUPABASE_URL` ;
   - la clé **anon public** dans `SUPABASE_ANON_KEY` (sur les projets récents,
     elle peut s'appeler clé « publishable »).

   Cette clé est faite pour être publique : la sécurité vient des règles de
   `schema.sql`. **Ne mettez jamais la clé `service_role` / « secret » dans
   `config.js`.**
2. Modifiez `RESTAURANT_NAME`, `TABLE_COUNT`, `CURRENCY`, `TIMEZONE` (ex.
   `Africa/Abidjan`, `Africa/Dakar`, `Africa/Douala`, `Europe/Paris`) et
   `PAYMENT_METHODS`. Quand le patron se connecte, l'application recopie ces
   valeurs dans la base : rien d'autre à faire.
3. `MENU` n'est utile qu'au départ : `schema.sql` installe déjà un menu
   d'exemple. Pour partir du menu de `config.js` à la place, videz la table dans
   SQL Editor (`delete from public.menu_items;`), puis cliquez sur **Importer le
   menu de config.js** dans l'onglet Patron. Ensuite, le menu se gère dans
   l'onglet Patron (nom, prix, disponible/épuisé, ajout de plats).

### Étape 5 : mettre le site en ligne

Le site est fait de fichiers statiques : `index.html` et `config.js` suffisent.

**Netlify, par glisser-déposer (le plus simple)**

1. Créez un compte sur **https://app.netlify.com**.
2. Ouvrez **https://app.netlify.com/drop** et glissez-y le **dossier**
   `production` entier.
3. Netlify donne une adresse du type `https://nom-au-hasard.netlify.app`.
   Vous pouvez la renommer dans **Site configuration** > **Change site name**
   (ex. `le-bon-gout.netlify.app`).
4. Pour une mise à jour (nouveau `config.js` par exemple) : onglet **Deploys**
   du site, puis glissez à nouveau le dossier.

**Vercel ou Netlify, depuis Git**

1. Mettez le dossier `production` dans un dépôt GitHub.
2. Sur **https://vercel.com/new** (ou **Add new site** > **Import an existing
   project** sur Netlify), importez le dépôt.
3. Réglages : aucun « framework », aucune commande de build, dossier de
   publication = le dossier qui contient `index.html` (« Root Directory »
   `production` si le dépôt contient autre chose).
4. Chaque modification poussée sur GitHub est remise en ligne automatiquement.

Pensez ensuite à mettre l'adresse définitive dans `SITE_URL` de `config.js`
(et remettez en ligne) : c'est elle qui est écrite dans les QR codes.

### Étape 6 : imprimer les QR codes

1. Ouvrez `https://votre-site/#qr`, connectez-vous avec le compte patron.
2. Vérifiez l'adresse en haut : ce doit être l'adresse publique (Netlify/Vercel),
   **pas** `localhost` ni l'adresse d'un fichier.
3. Cliquez sur **Tester** sous une table : le menu de cette table doit s'ouvrir.
4. Cliquez sur **Imprimer** (3 cartes par ligne, nom du restaurant et numéro
   de table sur chaque carte). Plastifiez ou mettez sous chevalet.

Si l'adresse du site change, les QR codes doivent être réimprimés.

### Étape 7 : tester avant l'ouverture

Avec deux appareils (un téléphone « client » et une tablette ou un ordinateur « cuisine ») :

- [ ] Tablette : ouvrir `…/#cuisine`, se connecter, cliquer **Activer le son**.
      L'indicateur en haut doit afficher « Synchronisé en direct ».
- [ ] Téléphone : scanner le QR de la table 1 (avec le **téléphone en 4G**,
      pas le wifi du restaurant, pour vérifier que ça marche partout).
- [ ] Ajouter deux plats, choisir un paiement, écrire une note, **Valider**.
- [ ] La commande apparaît sur la tablette **sans recharger**, avec un bip.
- [ ] Sur la tablette : **Lancer**, puis **Prête**. Le téléphone affiche
      « En préparation » puis « Prête » (mise à jour toutes les 8 secondes environ).
- [ ] Téléphone : **Appeler le serveur** : l'appel s'affiche en vert en cuisine.
- [ ] Patron (`…/#patron`) : le chiffre du jour est juste, cliquer **À encaisser**
      le passe à **Payé**.
- [ ] Patron : marquer un plat **Épuisé** : il devient grisé sur le téléphone.
- [ ] Patron : changer un prix, ajouter un plat, vérifier côté client.
- [ ] Ouvrir `…/#cuisine` sur un téléphone non connecté : la page de connexion
      doit s'afficher, aucune commande visible.
- [ ] Ouvrir `…/#table-99` (au-delà du nombre de tables) : message d'erreur.

Pour effacer les commandes de test avant l'ouverture (SQL Editor) :
`delete from public.orders; delete from public.waiter_calls;`

---

## Au quotidien

- **Cuisine** : laisser l'écran `#cuisine` ouvert (tablette branchée, mise en
  veille désactivée). Les commandes sont rangées par jour : à minuit (heure du
  restaurant), l'écran repart d'une journée vide.
- **Patron** : `#patron` sur son téléphone ; « Payé / À encaisser » pour
  suivre l'argent ; menu modifiable à tout moment.
- **Paiement** : l'application enregistre le moyen choisi par le client, elle
  **n'encaisse pas d'argent**. Le serveur encaisse (espèces, Mobile Money, carte)
  puis le patron ou la caisse clique sur **Payé**.

## Sécurité : ce qui est protégé

- Le client ne peut **que** lire le menu, créer une commande et appeler le
  serveur. Il ne peut lire aucune autre commande : le suivi de la sienne passe
  par la fonction `get_order_status`, qui demande l'identifiant aléatoire de sa
  commande (gardé sur son téléphone).
- **Les prix ne viennent jamais du téléphone** : à chaque commande, la base
  recalcule noms, prix et total depuis `menu_items`, refuse les plats inconnus
  ou épuisés, les quantités hors 1 à 50, les tables hors 1 à N, les moyens de
  paiement inconnus, et force le statut « nouvelle » et « non payé ».
- Anti-abus simple : 6 commandes maximum par table en 5 minutes ; un seul appel
  serveur ouvert par table (10 minutes).
- Cuisine et patron : connexion obligatoire **et** présence dans la table
  `staff`. Seul le rôle `patron` modifie le menu et les réglages.
- Une commande ne peut plus être modifiée (plats, total, table) après coup ;
  le personnel ne change que le statut, « payé » et le moyen de paiement.

## Limites à connaître

- **Plan gratuit Supabase** : il a des limites (taille de base, connexions temps
  réel simultanées, etc.) et un projet gratuit peut être **mis en pause après
  une période d'inactivité**. Vérifiez les conditions actuelles sur le site de
  Supabase ; pour un restaurant ouvert tous les jours, l'activité régulière
  évite normalement la pause, mais un plan payant supprime ce risque.
- **Internet obligatoire** : sans connexion, ni le client ni la cuisine ne
  peuvent travailler. Gardez un carnet de commandes papier en secours.
- Le suivi côté client est gardé sur le téléphone (environ 36 h) ; si le client
  change de téléphone ou vide son navigateur, il ne voit plus sa commande (la
  cuisine, elle, la voit toujours).
- Le client voit l'état de sa commande toutes les 8 secondes environ (pas en
  temps réel instantané, par sécurité). La cuisine et le patron, eux, sont en
  temps réel ; en cas de coupure, l'écran se recharge tout seul chaque minute.
- Le compte de chaque client n'existe pas : un client mal intentionné à une
  table peut envoyer de fausses commandes pour sa table (limitées par
  l'anti-abus). C'est le même risque qu'avec une commande orale ; la cuisine
  peut **Annuler** une commande.
- Un seul restaurant par projet Supabase (voir ci-dessous).

---

## Option : serveur IA (Claude)

Deux assistants, désactivés par défaut :

- **Serveur IA** (écran client) : le client écrit « deux poulets et un bissap,
  sans piment » ; l'assistant lit le menu de la base et **remplit le panier**.
  Il ne peut pas envoyer la commande : le client vérifie et appuie lui-même sur
  **Valider**. Modèle : `claude-haiku-5-5`.
- **Assistant du patron** (écran patron) : « Résume ma journée », « Qui n'a pas
  encore payé ? »… Il lit les commandes du jour avec les droits du patron
  connecté (refusé pour tout autre compte) et peut marquer un plat épuisé sur
  demande. Modèle : `claude-sonnet-5-5`.

**Coût** : chaque question appelle l'API Anthropic, **facturée sur le compte
Anthropic du restaurant** (celui de la clé `ANTHROPIC_API_KEY`). Consultez les
tarifs en vigueur sur le site d'Anthropic et fixez une limite de dépense dans
la console Anthropic. La fonction limite aussi le nombre de questions :
20 par table (ou par compte patron) toutes les 10 minutes et 500 par
24 heures pour tout le restaurant (réglables, voir plus bas).

Mise en place (sur un ordinateur, avec Node.js installé) :

1. Créez une clé API sur **https://console.anthropic.com** (compte du restaurant).
2. Installez et reliez la ligne de commande Supabase, depuis le dossier `production` :

   ```bash
   npx supabase login
   npx supabase link --project-ref VOTRE-ID-DE-PROJET   # l'id est dans l'URL du projet
   npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
   npx supabase functions deploy serveur-ia --no-verify-jwt
   ```

   `--no-verify-jwt` est voulu : les clients n'ont pas de compte. La fonction
   vérifie elle-même le compte patron pour le mode patron, et le mode client ne
   lit que le menu.
3. Réglages facultatifs :

   ```bash
   npx supabase secrets set AI_MAX_PER_TABLE=20 AI_DAILY_LIMIT=500 ALLOWED_ORIGIN=https://le-bon-gout.netlify.app
   ```

4. Dans `config.js`, mettez `AI_ENABLED: true` et remettez le site en ligne.

Sans cette option (ou si la fonction n'est pas déployée), l'application
fonctionne normalement ; les panneaux IA restent simplement cachés.

---

## Vendre ce système à un restaurant

Ce dossier est un modèle : pour chaque restaurant, on refait les étapes 1 à 7
avec ses propres valeurs. Pas de logiciel à installer chez le client.

**Principe recommandé : un projet Supabase et un site par restaurant**, créés
avec l'email du restaurant (ou transférés au restaurant à la livraison). Ainsi
les données lui appartiennent, et un problème chez l'un ne touche pas les autres.

### À recueillir auprès du restaurant

- [ ] Nom exact du restaurant, ville / fuseau horaire
- [ ] Nombre de tables (et numérotation physique des tables)
- [ ] Menu complet : catégories, plats, description courte, prix
- [ ] Moyens de paiement acceptés (Mobile Money, Wave, Orange Money, carte, espèces…)
- [ ] Emails du patron et du compte cuisine
- [ ] Appareil pour la cuisine (tablette ou vieux téléphone + chargeur) et wifi ou forfait data
- [ ] Nom de site souhaité (ex. `le-bon-gout.netlify.app`, ou un nom de domaine du restaurant)
- [ ] Option IA souhaitée ou non (et qui paie le compte Anthropic)

### Livraison

- [ ] Projet Supabase créé, `schema.sql` exécuté, comptes créés et rôles donnés
- [ ] Inscriptions publiques désactivées
- [ ] `config.js` rempli, site en ligne, `SITE_URL` réglé
- [ ] Menu saisi et vérifié avec le patron (prix !)
- [ ] QR codes imprimés, plastifiés, posés sur les bonnes tables
- [ ] Test complet de l'étape 7 fait sur place, commandes de test effacées
- [ ] Formation : patron (tableau de bord, payé/à encaisser, menu épuisé,
      changer un prix, ajouter un plat) et cuisine (Lancer / Prête / Servie,
      Annuler, appels serveur, son)
- [ ] Remise au patron, par écrit et en main propre : identifiants Supabase,
      Netlify/Vercel, comptes de l'application (et Anthropic si option IA).
      Lui faire changer les mots de passe.

### Après la livraison

- Prévoir avec le restaurant qui s'occupe des mises à jour du menu (le patron
  seul depuis l'onglet Patron, en principe) et qui contacter en cas de panne.
- Vérifier de temps en temps que le projet Supabase n'est pas en pause et que
  les limites du plan choisi suffisent.
- Le contenu du contrat (prix, maintenance, durée) est à définir entre vous et
  le restaurant ; ce guide ne fait aucune hypothèse de tarif.

---

## Dépannage

| Symptôme | Cause probable / solution |
|---|---|
| Page « Configurer Supabase » | `config.js` non rempli, mal copié, ou absent du site en ligne. |
| « Connexion impossible » | Pas d'internet, ou le site de la bibliothèque Supabase (cdn.jsdelivr.net) est bloqué par le réseau. |
| « Email ou mot de passe incorrect » | Vérifier dans Authentication > Users ; réinitialiser le mot de passe depuis le tableau de bord. |
| « Ce compte… n'est pas dans l'équipe » | Il manque la ligne dans `staff` (étape 3, point 4). |
| La cuisine ne reçoit rien en direct | Relancer `schema.sql` (section temps réel) ; vérifier que l'indicateur affiche « Synchronisé en direct ». L'écran se recharge quand même chaque minute. |
| « Plat inconnu » ou « épuisé » à la validation | Le menu a changé entre-temps : le client recharge la page. |
| « Trop de commandes envoyées depuis cette table » | Anti-abus : attendre quelques minutes ou passer par le serveur. |
| Les QR codes ouvrent une mauvaise adresse | Corriger `SITE_URL` (ou le champ d'adresse dans l'onglet QR) et réimprimer. |
| Le serveur IA répond « non configuré » | Secret `ANTHROPIC_API_KEY` manquant ; refaire `supabase secrets set …` puis redéployer. |
