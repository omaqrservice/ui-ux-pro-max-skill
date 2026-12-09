# Carte de vœux 2027 — Oma MHD

Carte animée à envoyer en privé sur WhatsApp aux clients et partenaires. Vidéos muettes, Manrope, couleurs de la charte (`../CHARTE.md`).

## Fichiers

| Fichier | Format | Usage |
|---|---|---|
| `carte-voeux-2027.mp4` | 1080×1350 (4:5), 14,5 s, H.264, 30 i/s, muet, ~1,5 Mo | La carte à envoyer en conversation WhatsApp (passe aussi en fil Instagram / Facebook). |
| `carte-voeux-2027-story.mp4` | 1080×1920 (9:16), 14,5 s, H.264, 30 i/s, muet, ~1,6 Mo | Statut WhatsApp / stories. Les 250 px du haut et les 300 px du bas restent sans texte. |
| `carte-voeux-2027.png` | 1080×1350, PNG | Version fixe (dernière image) pour ceux qui ne lancent pas les vidéos. |
| `carte.html` | HTML/CSS/JS autonome | Source de l'animation (`carte.html` = 4:5, `carte.html?f=story` = 9:16). |
| `render.js` | Node + Playwright + ffmpeg | Régénère les trois fichiers : `node render.js` (ou `portrait`, `story`, `png`, `frame 6.2`). |
| `fonts/manrope-latin.woff2` | Police Manrope (Google Fonts, licence OFL) | Embarquée localement pour un rendu identique hors ligne. |

## Déroulé de l'animation

1. Fond nuit, une guirlande lumineuse lime et or se dessine en haut, les étincelles scintillent.
2. « 2026 » apparaît puis bascule en « 2027 » comme un compteur, le 7 en vert citron.
3. « Merci d'avoir créé avec nous cette année. »
4. « Belle et heureuse année 2027 ».
5. Carte Oma.MHD : « Développeur · Créateur digital » et les 4 métiers (Sites & applis web · Design & branding · Vidéo & motion · IA & automatisation).
6. L'image finale reste 3 secondes à l'écran.

## Message à envoyer avec la carte

Envoie d'abord la vidéo, puis le message juste après (ou en légende).

**Tutoiement**

> Belle et heureuse année 2027 !
> Merci d'avoir créé avec moi cette année, c'était un vrai plaisir.
> En 2027, on continue de construire ensemble.

**Vouvoiement**

> Belle et heureuse année 2027 !
> Merci pour votre confiance et pour tout ce que nous avons créé ensemble cette année.
> En 2027, je serai ravi de continuer à construire avec vous.

Pense à ajouter le prénom de la personne au début (« Bonjour [prénom], ») : un message personnel compte plus qu'un envoi groupé.

## Conseils d'envoi

- Pour une conversation, envoie la version 4:5 (`carte-voeux-2027.mp4`) ; pour le Statut, la version story.
- Si la personne a une connexion faible, envoie aussi le PNG.
- Pas de lien, pas de prix : c'est une carte d'image, pas une offre.
