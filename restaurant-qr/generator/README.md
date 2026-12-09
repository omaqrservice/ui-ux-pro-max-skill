# Générateur « Commande QR » pour restaurants

Une phrase -> un système de commande par QR code personnalisé, prêt à montrer et à déployer.

```
Restaurant Chez Awa, 12 tables, menu : garba 1500, attiéké poulet 3500,
jus de gingembre 1000, paiements Wave et espèces
```

devient `restaurant-qr/clients/chez-awa/index.html` : menu client par table, écran cuisine,
tableau de bord du patron, une carte QR par table, aux couleurs et dans la devise du restaurant.

## Contenu du dossier

| Fichier | Rôle |
|---|---|
| `build.py` | Le générateur (Python 3, aucune dépendance). |
| `template.html` | Copie balisée de l'app de référence `restaurant-qr/index.html` (marqueurs `@@...@@`). Généré, ne pas éditer à la main. |
| `example-config.json` | Exemple complet : « Maquis Chez Tantie Rose ». Sortie : `restaurant-qr/clients/exemple-maquis/`. |
| `check.js` | Test navigateur (Playwright) : téléphone 390x844, commande test, erreurs JS, capture. |

Autres pièces :
- `.claude/agents/restaurant-builder.md` : le sous-agent Claude Code qui fait tout le travail.
- `.claude/skills/restaurant-qr/SKILL.md` : la commande `/restaurant-qr`.

## 1. Avec Claude Code (recommandé)

Dans Claude Code, à la racine du dépôt :

```
/restaurant-qr Maquis Le Palmier, 15 tables, garba 1500, poulet braisé 5000,
alloco 1000, bissap 500, paiements Orange Money, Wave et cash, couleur verte
```

ou simplement en langage naturel :

```
Utilise l'agent restaurant-builder pour : Restaurant Chez Awa, 12 tables, ...
```

L'agent :
1. extrait la configuration (nom, tables, plats, catégories, prix, paiements, couleur) ;
   il ne pose une question que si le nom ou les plats/prix manquent ;
   défauts : **10 tables**, **Mobile Money / Carte / Espèces**, **FCFA** ;
2. écrit `restaurant-qr/clients/<slug>/config.json` et lance `build.py` ;
3. ouvre la page avec Playwright en format téléphone, passe une commande test, vérifie
   qu'il n'y a aucune erreur JavaScript et fait une capture ;
4. vous donne le récapitulatif, les valeurs par défaut appliquées et les étapes de déploiement.

## 2. À la main

```bash
# 1. Écrire une config (partir de l'exemple)
cp restaurant-qr/generator/example-config.json /tmp/chez-awa.json   # puis éditer

# 2. Générer  ->  restaurant-qr/clients/<slug>/index.html (+ copie de config.json)
python3 restaurant-qr/generator/build.py /tmp/chez-awa.json

# options
python3 restaurant-qr/generator/build.py config.json -o dossier/   # autre dossier de sortie
python3 restaurant-qr/generator/build.py config.json --force       # écraser une sortie existante

# 3. Vérifier (facultatif, nécessite Playwright)
node restaurant-qr/generator/check.js restaurant-qr/clients/chez-awa/index.html /tmp/capture.png
```

### Format de la configuration

```json
{
  "restaurant": "Chez Awa",
  "tables": 12,
  "currency": { "label": "FCFA", "suffix": "F", "decimals": 0 },
  "payments": ["Wave", "Espèces"],
  "accent": "#ff9f43",
  "menu": [
    { "name": "Garba", "price": 1500, "category": "Plats", "description": "Attiéké et thon frit" },
    { "name": "Jus de gingembre", "price": 1000, "category": "Boissons" }
  ]
}
```

| Champ | Obligatoire | Défaut | Règles |
|---|---|---|---|
| `restaurant` | oui | — | 60 caractères max. Sert au titre, à l'en-tête et au slug. |
| `slug` | non | dérivé du nom | Nom du dossier de sortie (`chez-awa`). |
| `tables` | non | 10 | Entier de 1 à 99. |
| `currency` | non | FCFA / « F » / 0 décimale | Objet `{label, suffix, decimals}` ou chaîne `"FCFA"`. Euros : `{"label":"euros","suffix":"€","decimals":2}`. |
| `payments` | non | Mobile Money, Carte, Espèces | 1 à 6 libellés (liste, ou chaîne « Wave, Espèces »). |
| `accent` | non | `#c8f03c` (vert citron) | Couleur hex. Préférer une teinte vive et claire ; une couleur foncée déclenche un avertissement. |
| `menu[].name` | oui | — | 50 caractères max. |
| `menu[].price` | oui | — | > 0. Accepte `1500`, `"1 500 F"`, `"1,80 €"`. Entier si `decimals` = 0. |
| `menu[].category` | non | « Menu » | Les plats sont regroupés par catégorie (ordre de première apparition). |
| `menu[].description` | non | vide | Courte, affichée sous le nom. |
| `menu[].id`, `menu[].color` | non | générés | Identifiant slugifié unique et couleur de vignette automatique. |

Les clés françaises sont aussi acceptées : `nom`, `prix`, `categorie`, `devise`, `paiements`, `couleur`, `plats`.

En cas d'erreur, le script s'arrête (code 1) et liste **toutes** les erreurs en français, par exemple :

```
ERREUR : Configuration invalide :
  - « tables » doit être compris entre 1 et 99 (reçu : 150).
  - menu[1] « Garba » : prix manquant ou non numérique (reçu : 'abc').
```

### Ce qui est personnalisé

Nom (titre, en-tête, meta description), nombre de tables (QR codes, routes `#table-N`, plan de salle),
menu, moyens de paiement (le premier est sélectionné par défaut), devise et format des montants
(y compris dans les consignes du serveur IA et de l'assistant patron), couleur d'accent (+ couleur
du texte posé dessus, calculée pour le contraste), clé de stockage local propre à chaque restaurant,
`SITE_URL` remis à vide (les QR pointent vers l'adresse où la page est hébergée).

## 3. Déployer chez un client

**Démo / vente (5 minutes, gratuit)** : publier le dossier `restaurant-qr/clients/<slug>/` sur un
hébergement statique : [Netlify Drop](https://app.netlify.com/drop) (glisser le dossier), GitHub Pages
ou Vercel. Ouvrir la page, onglet **QR codes**, coller l'URL publique dans « Adresse publique de la
page », imprimer une carte par table.

**Limites de la version statique** :
- Les commandes sont gardées dans le navigateur de l'appareil (« Mode démo · cet appareil ») :
  parfait pour faire la démonstration au patron sur un seul téléphone, mais un client sur son
  téléphone et la cuisine sur une tablette ne se voient pas.
- Le **serveur IA** (`#ai-c`) et l'**assistant du patron** (`#ai-p`) utilisent `claude.use('sample')`,
  qui n'existe que dans un artefact Claude. Sur une page hébergée ailleurs, ces panneaux restent
  simplement masqués (aucune erreur). En production, il faudrait un appel côté serveur à l'API Claude.
- Le générateur QR et la police viennent d'un CDN : la page a besoin d'Internet.

**Vrai restaurant (multi-appareils, temps réel)** : utiliser la version production avec Supabase,
voir [`restaurant-qr/production/README.md`](../production/README.md). Les informations de
`config.json` (menu, tables, paiements) y sont à reprendre.

## Mettre à jour le template quand l'app de référence change

`template.html` n'est **pas** édité à la main : il est régénéré depuis `restaurant-qr/index.html`.

```bash
python3 restaurant-qr/generator/build.py --refresh-template
# puis régénérer les clients :
python3 restaurant-qr/generator/build.py restaurant-qr/generator/example-config.json -o restaurant-qr/clients/exemple-maquis --force
node restaurant-qr/generator/check.js restaurant-qr/clients/exemple-maquis/index.html
```

Le refresh applique les règles `REFRESH_RULES` de `build.py` : chaque règle cherche un repère précis
(`const MENU=[...]`, `const TABLES=…`, `--lime:#…`, `<span id="rname">`, la devise dans les consignes
de l'IA, etc.) et l'entoure de marqueurs. Garde-fous :
- si un repère n'est plus trouvé (ou trouvé un nombre de fois inattendu), le refresh **échoue** en
  nommant la règle, au lieu de produire un template cassé en silence ;
- si « FCFA », « Le Bon Goût » ou un « F » de montant reste codé en dur hors des marqueurs,
  le refresh échoue aussi ;
- à chaque build, `build.py` vérifie que tous les marqueurs attendus sont présents et qu'aucun
  ne reste dans la page générée.

En cas d'échec : adapter la regex de la règle concernée dans `REFRESH_RULES` (ou en ajouter une pour
une nouvelle valeur codée en dur), puis relancer `--refresh-template`.
