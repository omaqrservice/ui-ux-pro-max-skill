# Campagne des fêtes Oma MHD — charte commune

Campagne d'image (vœux), **sans offre commerciale ni prix**. Tous les livrables doivent se ressembler.

## Message
- Signature : **Oma MHD** (écrit « Oma.MHD » dans le logo, le point en vert citron).
- Ligne de base : « Développeur · Créateur digital ».
- **Règle absolue : toute vidéo s'ouvre sur « OMA MHD présente »**, y compris les vidéos faites pour un client (ex. Noé by Nature), et se termine par « Une production Oma MHD ».
- Messages clés (au choix selon le format) :
  - « Joyeuses fêtes » / « Joyeux Noël »
  - « Bonne année 2027 »
  - « Merci pour 2026. » / « Merci d'avoir créé avec nous cette année. »
  - « En 2027, on continue de construire avec vous. »
- Les 4 métiers d'Oma MHD (toujours dans cet ordre, ces mots exacts) :
  1. Sites & applis web
  2. Design & branding
  3. Vidéo & motion
  4. IA & automatisation
- Appel à l'action unique : « Écris-nous en DM ». **Ne jamais inventer** de numéro, d'e-mail, de @pseudo, de site, de chiffres clients, de témoignages ou de récompenses.
- Langue : français, tutoiement, ton chaleureux et confiant, phrases courtes. Pas d'emoji.

## Couleurs
| Rôle | Valeur |
|---|---|
| Nuit (fond principal festif) | `#0f130e` |
| Nuit 2 (cartes sur fond nuit) | `#1a2016` |
| Vert citron (signature, accent unique) | `#c8f03c` |
| Blanc chaud (texte sur nuit, fonds clairs) | `#f4f6ee` |
| Gris clair (fond clair, variante jour) | `#eceee8` |
| Encre (texte sur clair) | `#121411` |
| Or doux (étincelles uniquement, petites touches) | `#f2d27a` |

Règles : le vert citron reste l'accent principal ; l'or ne sert qu'aux petites étincelles et lumières, jamais aux aplats ni au texte. Pas de rouge/vert « sapin » classique, pas de violet, pas de dégradé arc-en-ciel.

## Typographie
- **Manrope** (Google Fonts) 500 / 700 / 800. Titres en 800, interlettrage -0.02em à -0.04em, interligne 1.05.
- Mots-clés surlignés : pastille vert citron arrondie derrière le mot, texte encre (comme la vidéo promo restaurant).

## Motifs festifs (cohérents, sobres)
- Étincelles / petites étoiles à 4 branches (SVG) en vert citron et or doux, sur fond nuit.
- Guirlande lumineuse : fine ligne courbe avec petites ampoules rondes lime/or.
- Confettis géométriques (petits ronds et bâtonnets arrondis) lime / blanc / or.
- « 2027 » en très grand chiffres, avec le « 7 » en vert citron.
- Cartes blanches très arrondies (rayon 40–48 px à 1080 de large) avec grande ombre douce, comme la promo restaurant.

## Matière visuelle disponible (vraies réalisations Oma MHD)
- `oma-mhd-fetes/shots/` : captures du système de commande QR restaurant (menu mobile, cuisine, tableau de bord patron, QR codes) et 2 images de la vidéo promo.
- `promo-video/img/` : photos de plats (poulet, poisson, alloco, attiéké, bissap) et d'une salle de restaurant.
- `promo-video/promo-oma-mhd.mp4` : la vidéo promo restaurant (réalisation vidéo & motion).

## Technique
- Tout est fait en HTML/CSS/JS autonome puis rendu avec Playwright (pré-installé : `require('playwright')`, `chromium.launch()`), images en PNG, vidéos en MP4 H.264 via ffmpeg (`-pix_fmt yuv420p -movflags +faststart`), 30 i/s, animation pilotée par une fonction `seek(t)` déterministe (rendu image par image).
- Formats : carré 1080×1080, portrait 1080×1350, story/vertical 1080×1920.
