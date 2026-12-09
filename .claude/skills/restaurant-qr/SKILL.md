---
name: restaurant-qr
description: Crée en une phrase le système de commande par QR code d'un restaurant (menu, tables, prix en FCFA, paiements Wave/Mobile Money/espèces, couleur) prêt à déployer. Utiliser avec /restaurant-qr suivi de la description du restaurant, ou quand l'utilisateur veut équiper / vendre un système de commande QR à un restaurant ou maquis.
---

# /restaurant-qr — système de commande QR pour un restaurant

Exemple d'appel :

```
/restaurant-qr Restaurant Chez Awa, 12 tables, menu : garba 1500, attiéké poulet 3500, jus de gingembre 1000, paiements Wave et espèces
```

## Ce que tu fais

Délègue tout le travail au sous-agent **`restaurant-builder`** (`.claude/agents/restaurant-builder.md`) en lui transmettant la description de l'utilisateur telle quelle (les arguments de la commande). Si aucun argument n'est fourni, demande en une phrase : nom du restaurant, nombre de tables, plats avec prix, moyens de paiement.

Le sous-agent :
1. transforme la description en `restaurant-qr/clients/<slug>/config.json` (défauts : 10 tables, Mobile Money / Carte / Espèces, FCFA) ;
2. lance `python3 restaurant-qr/generator/build.py restaurant-qr/clients/<slug>/config.json` ;
3. vérifie la page avec `node restaurant-qr/generator/check.js …` (téléphone 390x844, commande test, zéro erreur JS) et prend une capture ;
4. rend un rapport : fichier, récapitulatif du menu, valeurs par défaut appliquées, étapes de déploiement.

Si le sous-agent n'est pas disponible, suis toi-même les mêmes étapes décrites dans `.claude/agents/restaurant-builder.md`.

## Rappels à transmettre à l'utilisateur

- La page générée (`restaurant-qr/clients/<slug>/index.html`) est un fichier unique : hébergement statique (Netlify Drop, GitHub Pages, Vercel), puis onglet **QR codes** pour imprimer une carte par table.
- Cette version garde les commandes sur l'appareil (démo de vente). Pour un vrai service en salle (clients sur leur téléphone, cuisine sur tablette), utiliser la version Supabase : `restaurant-qr/production/README.md`.
- Mise à jour du menu : éditer `config.json` puis relancer le build avec `--force`.
- Documentation complète : `restaurant-qr/generator/README.md`.
