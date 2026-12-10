#!/usr/bin/env python3
"""Générateur de systèmes de commande QR personnalisés (un fichier HTML par restaurant).

Usage :
    python3 build.py config.json                    # -> ../clients/<slug>/index.html
    python3 build.py config.json -o dossier/        # dossier de sortie au choix
    python3 build.py config.json --force            # écrase une sortie existante
    python3 build.py --refresh-template             # régénère template.html depuis ../index.html

Python 3 standard uniquement (aucune dépendance).

Fonctionnement : template.html est une copie de l'application de référence
(restaurant-qr/index.html) dans laquelle chaque zone personnalisable est entourée
de marqueurs, par exemple  /*@@MENU@@*/[ ... ]/*@@/MENU@@*/  ou
<!--@@NAME@@-->Le Bon Goût<!--@@/NAME@@-->. Le template reste donc une page qui
fonctionne telle quelle (démo Le Bon Goût) ; le build remplace le contenu entre
les marqueurs puis retire les marqueurs.
"""
from __future__ import annotations

import argparse
import colorsys
import hashlib
import html
import json
import re
import shutil
import sys
import unicodedata
from pathlib import Path

HERE = Path(__file__).resolve().parent
TEMPLATE = HERE / "template.html"
LIVE_APP = HERE.parent / "index.html"
CLIENTS_DIR = HERE.parent / "clients"

DEFAULTS = {
    "tables": 10,
    "currency": {"label": "FCFA", "suffix": "F", "decimals": 0},
    "payments": ["Mobile Money", "Carte", "Espèces"],
    "accent": "#c8f03c",
}

# Marqueurs que template.html doit contenir (au moins une fois chacun).
REQUIRED_MARKERS = [
    "HEAD", "ACCENT", "ACCENT_INK", "NAME", "CUR", "SITE_URL", "MENU",
    "TABLES", "PAYS", "KEY", "FMT", "DEMO", "CUR_LABEL", "CUR_SUFFIX",
]

# Palette douce utilisée quand un plat n'a pas de couleur de vignette.
SWATCHES = [
    "#e8b07a", "#a7bfcf", "#efe3b8", "#f2c94c", "#f5dc8a", "#c2406b",
    "#e3c27a", "#bcd8e6", "#9fcf9a", "#e79a86", "#c9b3e6", "#d9a05b",
    "#8fc1b5", "#f0a6c0", "#b5c96b", "#d4b896",
]


class ConfigError(Exception):
    """Erreur de configuration, message destiné à l'utilisateur (en français)."""


# --------------------------------------------------------------------------- utils

def slugify(text: str) -> str:
    t = unicodedata.normalize("NFKD", str(text)).encode("ascii", "ignore").decode()
    t = re.sub(r"[^a-zA-Z0-9]+", "-", t).strip("-").lower()
    return t or "item"


def js_str(s: str) -> str:
    """Littéral de chaîne JS sûr à insérer dans un <script> (pas de </script>)."""
    return json.dumps(s, ensure_ascii=False).replace("</", "<\\/").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def norm_hex(c: str) -> str | None:
    if not isinstance(c, str):
        return None
    c = c.strip()
    m = re.fullmatch(r"#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})", c)
    if not m:
        return None
    h = m.group(1)
    if len(h) == 3:
        h = "".join(ch * 2 for ch in h)
    return "#" + h.lower()


def luminance(hex_color: str) -> float:
    r, g, b = (int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5))
    lin = lambda v: v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)


def swatch_for(item_id: str, index: int) -> str:
    h = int(hashlib.md5(item_id.encode()).hexdigest(), 16)
    return SWATCHES[(h + index) % len(SWATCHES)]


def pick(d: dict, *keys, default=None):
    """Lit une clé en acceptant des alias français (nom/prix/categorie...)."""
    for k in keys:
        if k in d and d[k] not in (None, ""):
            return d[k]
    return default


# ---------------------------------------------------------------------- validation

def load_config(path: Path) -> dict:
    if not path.exists():
        raise ConfigError(f"Fichier de configuration introuvable : {path}")
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        raise ConfigError(f"JSON invalide dans {path.name} (ligne {e.lineno}, colonne {e.colno}) : {e.msg}")
    if not isinstance(raw, dict):
        raise ConfigError("La configuration doit être un objet JSON { ... }.")
    return validate(raw)


def validate(raw: dict) -> dict:
    errors: list[str] = []
    warnings: list[str] = []

    name = pick(raw, "restaurant", "name", "nom")
    if not isinstance(name, str) or not name.strip():
        errors.append("« restaurant » : le nom du restaurant est obligatoire (ex. \"Maquis Chez Awa\").")
        name = ""
    elif len(name.strip()) > 60:
        errors.append("« restaurant » : 60 caractères maximum.")
    name = name.strip() if isinstance(name, str) else ""

    slug = pick(raw, "slug")
    slug = slugify(slug) if slug else slugify(name) if name else ""

    tables = pick(raw, "tables", default=DEFAULTS["tables"])
    if isinstance(tables, bool) or not isinstance(tables, (int, float)) or int(tables) != tables:
        errors.append(f"« tables » doit être un nombre entier (reçu : {tables!r}).")
        tables = DEFAULTS["tables"]
    elif not 1 <= int(tables) <= 99:
        errors.append(f"« tables » doit être compris entre 1 et 99 (reçu : {int(tables)}).")
    tables = int(tables)

    cur = pick(raw, "currency", "devise", default=DEFAULTS["currency"])
    if isinstance(cur, str):
        cur = {"label": cur, "suffix": "F" if cur.upper() in ("FCFA", "XOF", "XAF", "CFA") else cur}
    if not isinstance(cur, dict):
        errors.append("« currency » doit être un objet {\"label\": \"FCFA\", \"suffix\": \"F\"} ou une chaîne (\"FCFA\").")
        cur = DEFAULTS["currency"]
    label = str(pick(cur, "label", default=DEFAULTS["currency"]["label"])).strip()
    suffix = str(pick(cur, "suffix", "symbol", "symbole", default=label)).strip()
    decimals = pick(cur, "decimals", "decimales", default=0)
    if not isinstance(decimals, int) or isinstance(decimals, bool) or not 0 <= decimals <= 2:
        errors.append("« currency.decimals » doit valoir 0, 1 ou 2.")
        decimals = 0
    if not suffix or len(suffix) > 8:
        errors.append("« currency.suffix » : 1 à 8 caractères (ex. \"F\", \"€\", \"FCFA\").")

    pays = pick(raw, "payments", "paiements", default=DEFAULTS["payments"])
    if isinstance(pays, str):
        pays = [p.strip() for p in re.split(r"[,/;]| et ", pays) if p.strip()]
    if not isinstance(pays, list) or not pays:
        errors.append("« payments » doit être une liste non vide (ex. [\"Wave\", \"Espèces\"]).")
        pays = DEFAULTS["payments"]
    clean_pays: list[str] = []
    for p in pays:
        if not isinstance(p, str) or not p.strip():
            errors.append(f"« payments » : moyen de paiement invalide {p!r}.")
            continue
        p = p.strip()
        if len(p) > 24:
            errors.append(f"« payments » : « {p} » est trop long (24 caractères max).")
        if p.lower() in (x.lower() for x in clean_pays):
            warnings.append(f"Moyen de paiement en double ignoré : « {p} ».")
            continue
        clean_pays.append(p)
    if len(clean_pays) > 6:
        errors.append("« payments » : 6 moyens de paiement maximum (la barre de commande déborde au-delà).")

    accent_in = pick(raw, "accent", "couleur", default=DEFAULTS["accent"])
    accent = norm_hex(accent_in)
    if not accent:
        errors.append(f"« accent » doit être une couleur hexadécimale (ex. \"#ff8a3d\"), reçu : {accent_in!r}.")
        accent = DEFAULTS["accent"]
    elif luminance(accent) < 0.18:
        warnings.append(f"Couleur d'accent {accent} assez foncée : le numéro de table et le plan de salle (accent sur fond sombre) seront moins lisibles. Préférez une couleur vive et claire.")

    menu = pick(raw, "menu", "plats")
    items: list[dict] = []
    if not isinstance(menu, list) or not menu:
        errors.append("« menu » est obligatoire : liste de plats [{\"name\": \"Garba\", \"price\": 1500}, ...].")
        menu = []
    ids: set[str] = set()
    for i, m in enumerate(menu, 1):
        where = f"menu[{i}]"
        if not isinstance(m, dict):
            errors.append(f"{where} doit être un objet {{\"name\": ..., \"price\": ...}}.")
            continue
        n = pick(m, "name", "nom")
        if not isinstance(n, str) or not n.strip():
            errors.append(f"{where} : le nom du plat est obligatoire.")
            n = f"Plat {i}"
        n = n.strip()
        where = f"{where} « {n} »"
        if len(n) > 50:
            errors.append(f"{where} : nom trop long (50 caractères max).")
        price = pick(m, "price", "prix")
        if isinstance(price, str):
            s = re.sub(r"[\s\u00a0\u202f]", "", price).replace(",", ".")
            s = re.sub(r"(?i)(fcfa|cfa|xof|f|€|eur)$", "", s)
            try:
                price = float(s)
            except ValueError:
                pass
        if isinstance(price, bool) or not isinstance(price, (int, float)):
            errors.append(f"{where} : prix manquant ou non numérique (reçu : {price!r}).")
            price = 0
        elif price <= 0:
            errors.append(f"{where} : le prix doit être strictement positif.")
        elif decimals == 0 and price != int(price):
            errors.append(f"{where} : prix {price} avec décimales alors que la devise n'en a pas (currency.decimals = 0).")
        price = int(price) if decimals == 0 and price == int(price) else round(float(price), decimals)
        cat = pick(m, "category", "categorie", "catégorie", "cat", default="Menu")
        cat = str(cat).strip() or "Menu"
        desc = str(pick(m, "description", "desc", default="")).strip()
        if len(desc) > 90:
            warnings.append(f"{where} : description longue ({len(desc)} caractères), elle sera tronquée visuellement sur mobile.")
        mid = slugify(pick(m, "id", default=n))
        base, k = mid, 2
        while mid in ids:
            mid = f"{base}-{k}"
            k += 1
        ids.add(mid)
        color = pick(m, "color", "couleur", "c")
        if color is not None:
            c2 = norm_hex(color)
            if not c2:
                errors.append(f"{where} : couleur {color!r} invalide (format #rrggbb).")
            color = c2
        img = str(pick(m, "image", "photo", "img", default="") or "").strip()
        if img and not re.match(r"^(https://|img/)[^\s\"'<>]+$", img):
            errors.append(f"{where} : photo {img!r} invalide (URL https:// ou chemin img/...).")
            img = ""
        item = {"id": mid, "name": n, "desc": desc, "price": price, "cat": cat,
                "c": color or swatch_for(mid, i)}
        if img:
            item["img"] = img
        items.append(item)
    if len(items) > 200:
        errors.append("« menu » : 200 plats maximum.")

    if errors:
        raise ConfigError("Configuration invalide :\n  - " + "\n  - ".join(errors))

    # Regroupe les plats par catégorie (ordre de première apparition) : l'app affiche
    # un titre de catégorie à chaque changement, il faut donc des catégories contiguës.
    order: list[str] = []
    for it in items:
        if it["cat"] not in order:
            order.append(it["cat"])
    items.sort(key=lambda it: order.index(it["cat"]))

    return {
        "restaurant": name, "slug": slug, "tables": tables,
        "currency": {"label": label, "suffix": suffix, "decimals": decimals},
        "payments": clean_pays, "accent": accent, "menu": items, "warnings": warnings,
    }


# ------------------------------------------------------------------------ rendering

MARKER_RE = re.compile(
    r"(?:/\*@@(?P<a>[A-Z_]+)@@\*/|<!--@@(?P<b>[A-Z_]+)@@-->)(?P<body>.*?)(?:/\*@@/(?P=a)@@\*/|<!--@@/(?P=b)@@-->)",
    re.S,
)


def found_markers(tpl: str) -> set[str]:
    return {m.group("a") or m.group("b") for m in MARKER_RE.finditer(tpl)}


def render(cfg: dict, tpl: str) -> str:
    missing = [k for k in REQUIRED_MARKERS if k not in found_markers(tpl)]
    if missing:
        raise ConfigError(
            "template.html est incomplet, marqueurs absents : " + ", ".join(missing)
            + "\nRégénérez-le avec : python3 build.py --refresh-template"
        )
    name, cur, d = cfg["restaurant"], cfg["currency"], cfg["currency"]["decimals"]
    menu_js = ",\n".join(
        " {" + ",".join(f"{k}:{json.dumps(v, ensure_ascii=False) if not isinstance(v, str) else js_str(v)}"
                        for k, v in it.items()) + "}"
        for it in cfg["menu"]
    )
    desc = (f"Système de commande par QR code du restaurant {name} ({cfg['tables']} tables). "
            "Chaque table a son QR code ; le client scanne, choisit ses plats et son mode de paiement, "
            "et la commande arrive en direct sur l'écran cuisine. Le patron suit le chiffre du jour.")
    fmt = ("const fmt=n=>(+n||0).toLocaleString('fr-FR',{minimumFractionDigits:%d,maximumFractionDigits:%d})"
           ".replace(/[\\u00a0\\u202f]/g,' ')+%s;" % (d, d, js_str(" " + cur["suffix"])))
    ink = "#121411" if luminance(cfg["accent"]) > 0.35 else "#ffffff"
    values = {
        "HEAD": f'<title>{html.escape(name)} · Commande à table</title>\n'
                f'<meta name="description" content="{html.escape(desc)}">',
        "ACCENT": cfg["accent"],
        "ACCENT_INK": ink,
        "NAME": html.escape(name),
        "CUR": html.escape(" " + cur["suffix"]),
        "SITE_URL": "''",
        "MENU": "[\n" + menu_js + "]",
        "TABLES": str(cfg["tables"]),
        "PAYS": "[" + ",".join(js_str(p) for p in cfg["payments"]) + "]",
        "KEY": js_str(f"rqr-{cfg['slug']}-v1"),
        "FMT": fmt,
        "CUR_LABEL": js_str(cur["label"]),
        "CUR_SUFFIX": js_str(cur["suffix"]),
        "DEMO": html.escape(f"Prix en {cur['label']}. Les commandes sont gardées par jour."),
    }

    def sub(m: re.Match) -> str:
        key = m.group("a") or m.group("b")
        return values[key] if key in values else m.group("body")

    out = MARKER_RE.sub(sub, tpl)
    out = re.sub(r"<!-- TEMPLATE GÉNÉRÉ.*?-->\n", "", out, count=1, flags=re.S)
    out = out.replace("<!DOCTYPE html>\n", "<!DOCTYPE html>\n<!-- Généré par restaurant-qr/generator/build.py -->\n", 1)
    left = re.findall(r"(?:/\*|<!--)@@/?[A-Z_]+@@", out)
    if left:
        raise ConfigError(f"Marqueurs non remplacés dans la sortie : {sorted(set(left))}")
    return out


# --------------------------------------------------------------- template refresh
# Chaque règle : (nom, regex qui doit correspondre au moins une fois dans index.html,
# remplacement). Si index.html change au point qu'une règle ne correspond plus,
# le refresh échoue avec le nom de la règle : on adapte alors la regex ici.

def _wrap_js(name):
    return lambda m: f"{m.group(1)}/*@@{name}@@*/{m.group(2)}/*@@/{name}@@*/{m.group(3)}"


REFRESH_RULES = [
    ("HEAD (title + meta)", r"(<title>.*?</title>\s*<meta name=\"claude:search\"[^>]*>)",
     lambda m: f"<!--@@HEAD@@-->{m.group(1)}<!--@@/HEAD@@-->", 1),
    ("ACCENT (--lime)", r"(--lime:)(#[0-9a-fA-F]{3,6})(;)", _wrap_js("ACCENT"), 1),
    ("ACCENT_INK (--limeink)", r"(--limeink:)(#[0-9a-fA-F]{3,6})(;)", _wrap_js("ACCENT_INK"), 1),
    ("NAME (#rname)", r"(<span id=\"rname\">)(.*?)(</span>)",
     lambda m: f"{m.group(1)}<!--@@NAME@@-->{m.group(2)}<!--@@/NAME@@-->{m.group(3)}", 1),
    ("CUR (« 0 F » dans le HTML)", r"(>0)( F)(<)",
     lambda m: f"{m.group(1)}<!--@@CUR@@-->{m.group(2)}<!--@@/CUR@@-->{m.group(3)}", None),
    ("CUR (bouton Valider)", r"(Valider · 0)( F)(<)",
     lambda m: f"{m.group(1)}<!--@@CUR@@-->{m.group(2)}<!--@@/CUR@@-->{m.group(3)}", 1),
    ("SITE_URL", r"(const SITE_URL=)('[^']*')(;)", _wrap_js("SITE_URL"), 1),
    ("MENU", r"(const MENU=)(\[.*?\])(;\s*\n\s*const BYID)", _wrap_js("MENU"), 1),
    ("TABLES", r"(const TABLES=)(\d+)(,)", _wrap_js("TABLES"), 1),
    ("PAYS", r"(PAYS=)(\[[^\]]*\])(;)", _wrap_js("PAYS"), 1),
    ("KEY (clé localStorage)", r"(const LK=)('[^']*')(;)", _wrap_js("KEY"), 1),
    ("FMT (format monétaire)", r"()(const fmt=n=>[^\n]*;)()",
     lambda m: "/*@@FMT@@*/" + m.group(2) + "/*@@/FMT@@*/\n"
               "const CUR_LABEL=/*@@CUR_LABEL@@*/'FCFA'/*@@/CUR_LABEL@@*/,"
               "CUR_SUFFIX=/*@@CUR_SUFFIX@@*/'F'/*@@/CUR_SUFFIX@@*/;", 1),
    # Devise dans les prompts du serveur IA et de l'assistant patron (claude.use('sample')).
    ("devise : outil voir_menu (chaîne '...')", r"prix \(FCFA\)", lambda m: "prix ('+CUR_LABEL+')", 1),
    ("devise : clientSys (gabarit `...`)", r"total en FCFA", lambda m: "total en ${CUR_LABEL}", 1),
    ("devise : ownerSys (gabarit `...`)", r"Montants en FCFA avec « F »",
     lambda m: "Montants en ${CUR_LABEL} avec « ${CUR_SUFFIX} »", 1),
    ("DEMO (mention bas de page)", r"(<p class=\"demo\">)(.*?)(</p>)",
     lambda m: f"{m.group(1)}<!--@@DEMO@@-->{m.group(2)}<!--@@/DEMO@@-->{m.group(3)}", 1),
    # Ajustements génériques (pas de marqueur) pour qu'une copie marche hors de claude.ai :
    ("clé de l'adresse QR liée au restaurant", r"'lbg-base'", lambda m: "LK+':base'", None),
    ("moyen de paiement par défaut = premier de la liste",
     r"let pay=ss\.get\('pay','[^']*'\);",
     lambda m: "let pay=ss.get('pay',PAYS[0]);if(!PAYS.includes(pay))pay=PAYS[0];", 1),
    ("plan de salle : nombre de rangées selon TABLES", r"const cols=5,rows=4,",
     lambda m: "const cols=5,rows=Math.max(1,Math.ceil(TABLES/5)),", 1),
    ("bouton « Vu » lisible quelle que soit l'accent", r"(\.callc button\{[^}]*?color:)#fff",
     lambda m: f"{m.group(1)}var(--lime)", 1),
    ("libellé de l'adresse QR", r"Adresse de la page \(lien partagé de cet artefact\)",
     lambda m: "Adresse publique de la page (vide = adresse actuelle)", 1),
]


def refresh_template(src: Path, dst: Path) -> None:
    text = src.read_text(encoding="utf-8")
    if "@@" in text and found_markers(text):
        raise ConfigError(f"{src} contient déjà des marqueurs @@ : utilisez l'app d'origine, pas un template.")
    problems = []
    for label, pattern, repl, expected in REFRESH_RULES:
        rx = re.compile(pattern, re.S)
        n = len(rx.findall(text))
        if n == 0 or (expected is not None and n != expected):
            problems.append(f"{label} : {n} correspondance(s) (attendu : {expected or '≥ 1'})")
            continue
        text = rx.sub(repl, text)
    if problems:
        raise ConfigError(
            "Impossible de régénérer le template : l'app de référence a changé.\n  - "
            + "\n  - ".join(problems)
            + "\nAdaptez REFRESH_RULES dans build.py, puis relancez --refresh-template."
        )
    missing = [k for k in REQUIRED_MARKERS if k not in found_markers(text)]
    if missing:
        raise ConfigError("Marqueurs manquants après régénération : " + ", ".join(missing))
    # Garde-fou : plus aucune mention en dur de la devise / du nom hors des zones balisées.
    outside = MARKER_RE.sub("", text)
    leaks = [w for w in ("FCFA", "Le Bon Goût", "' F'", ">0 F<") if w in outside]
    if leaks:
        raise ConfigError(
            "Valeurs encore codées en dur dans l'app de référence (hors marqueurs) : " + ", ".join(leaks)
            + "\nAjoutez une règle dans REFRESH_RULES pour les baliser.")
    header = ("<!-- TEMPLATE GÉNÉRÉ par generator/build.py --refresh-template depuis restaurant-qr/index.html.\n"
              "     Ne pas éditer à la main les zones @@...@@ : elles sont remplacées par build.py. -->\n")
    text = text.replace("<!DOCTYPE html>\n", "<!DOCTYPE html>\n" + header, 1)
    dst.write_text(text, encoding="utf-8")


# ------------------------------------------------------------------------------ CLI

def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Génère le système de commande QR d'un restaurant.")
    ap.add_argument("config", nargs="?", help="fichier JSON de configuration du restaurant")
    ap.add_argument("-o", "--out", help="dossier (ou fichier .html) de sortie ; défaut : restaurant-qr/clients/<slug>/")
    ap.add_argument("--force", action="store_true", help="écraser une sortie existante")
    ap.add_argument("--refresh-template", action="store_true",
                    help="régénérer template.html à partir de restaurant-qr/index.html")
    ap.add_argument("--source", default=str(LIVE_APP), help="app de référence pour --refresh-template")
    a = ap.parse_args(argv)

    try:
        if a.refresh_template:
            refresh_template(Path(a.source), TEMPLATE)
            print(f"OK template régénéré : {TEMPLATE}")
            if not a.config:
                return 0
        if not a.config:
            ap.error("indiquez un fichier de configuration JSON (voir example-config.json)")
        if not TEMPLATE.exists():
            raise ConfigError(f"{TEMPLATE} introuvable. Lancez : python3 build.py --refresh-template")
        cfg = load_config(Path(a.config))
        out = Path(a.out) if a.out else CLIENTS_DIR / cfg["slug"]
        out_file = out if out.suffix == ".html" else out / "index.html"
        if out_file.exists() and not a.force:
            raise ConfigError(f"{out_file} existe déjà. Ajoutez --force pour l'écraser.")
        page = render(cfg, TEMPLATE.read_text(encoding="utf-8"))
        out_file.parent.mkdir(parents=True, exist_ok=True)
        out_file.write_text(page, encoding="utf-8")
        cfg_copy = out_file.parent / "config.json"
        if Path(a.config).resolve() != cfg_copy.resolve():
            shutil.copyfile(a.config, cfg_copy)
    except ConfigError as e:
        print(f"ERREUR : {e}", file=sys.stderr)
        return 1

    for w in cfg["warnings"]:
        print(f"ATTENTION : {w}", file=sys.stderr)
    cats = sorted({m["cat"] for m in cfg["menu"]}, key=[m["cat"] for m in cfg["menu"]].index)
    print(f"OK {cfg['restaurant']} : {len(cfg['menu'])} plats ({', '.join(cats)}), "
          f"{cfg['tables']} tables, paiements : {', '.join(cfg['payments'])}, "
          f"devise : {cfg['currency']['label']} (« {cfg['currency']['suffix']} »), accent {cfg['accent']}")
    print(f"-> {out_file}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
