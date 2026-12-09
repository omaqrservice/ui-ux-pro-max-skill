# Visuels réseaux sociaux — fêtes 2026 (Oma MHD)

Campagne d'image (vœux), sans offre ni prix. Charte : `../CHARTE.md`.
Aperçu de tout le lot : `apercu.jpg`.

## Fichiers

| Fichier | Format | Publication suggérée | Légende proposée |
|---|---|---|---|
| `post-1-joyeuses-fetes.png` | Carré 1080×1080, carrousel 1/5 | Instagram, carrousel du 20 déc. (avec les 4 suivants) | Joyeuses fêtes de la part d'Oma MHD. Merci d'avoir créé avec nous cette année. #OmaMHD |
| `post-2-merci-2026.png` | Carré 1080×1080, carrousel 2/5 | idem | (légende unique du carrousel, voir ci-dessus) |
| `post-3-sites-applis.png` | Carré 1080×1080, carrousel 3/5 | idem | |
| `post-4-video-design-ia.png` | Carré 1080×1080, carrousel 4/5 | idem | |
| `post-5-2027.png` | Carré 1080×1080, carrousel 5/5 | idem | |
| `story-a-joyeux-noel.png` | Story 1080×1920 | 24 ou 25 déc. | Joyeux Noël. Merci d'avoir créé avec nous cette année. |
| `story-b-bonne-annee-2027.png` | Story 1080×1920 | 31 déc. au soir ou 1er janv. | Bonne année 2027. En 2027, on continue de construire avec vous. |
| `story-c-merci-2026.png` | Story 1080×1920 | Entre le 26 et le 30 déc. | Merci pour 2026. Sites, design, vidéo, IA : on a construit tout ça avec vous. |
| `portrait-bonne-annee-2027.png` | Portrait 1080×1350 | Facebook / LinkedIn, 1er janv. | Bonne année 2027. En 2027, on continue de construire avec vous. Écris-nous en DM. #OmaMHD #BonneAnnée2027 |

Légende du carrousel (Instagram, 20 déc.) :
> Joyeuses fêtes. Merci d'avoir créé avec nous en 2026 : sites, applis, design, vidéo et IA.
> En 2027, on continue de construire avec vous. Écris-nous en DM.
> #OmaMHD #JoyeusesFêtes

Stories : laisser les 250 px du haut et les 300 px du bas libres (déjà respecté dans les visuels) ; ajouter si besoin un sticker « Envoyer un message » plutôt que du texte.

## Régénérer

```bash
node oma-mhd-fetes/visuels/render.js          # tous les PNG + apercu.jpg
node oma-mhd-fetes/visuels/render.js story-b  # un seul fichier
```

Sources HTML/CSS dans `src/` (`common.css` = styles communs, `decor.js` = étincelles, guirlande, confettis déterministes, police Manrope embarquée dans `src/fonts/`). Le script vérifie automatiquement que tout texte reste à 80 px minimum des bords (250 / 300 px pour les stories) et ne déborde pas.
