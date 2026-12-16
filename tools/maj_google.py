#!/usr/bin/env python3
"""Met à jour le contenu du site depuis Google : le Doc (textes), le Sheet (coordonnées), l'agenda (dates)
et le dossier Drive « Photos de référence » (réalisations).

Usage (depuis la racine du dépôt) :
    python3 tools/maj_google.py              # lit les sources en ligne, indiquées dans source/reglages.json
    python3 tools/maj_google.py --exemples   # lit les fichiers de source/exemples/ (essais, sans réseau)

Écrit data/contenu.json (Doc), data/infos.json (Sheet), data/agenda.json (agenda) et data/realisations.json
(dossier Google Drive « Photos de référence », lu par le programme Google de l'entreprise, voir
tools/apps-script/Code.gs) ; les photos, allégées, sont rangées dans realisations/. Le site est ensuite
assemblé par source/build.py. Une source illisible (lien faux, document non partagé, réseau) garde le
fichier précédent : le site reste tel quel et le message d'erreur s'affiche dans le journal du robot.

L'adresse de l'agenda peut aussi venir de la variable d'environnement AGENDA_ICS (secret du dépôt GitHub),
pour ne pas publier l'« adresse secrète au format iCal ».
"""
import argparse
import csv
import datetime
import hashlib
import io
import json
import os
import re
import sys
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

RACINE = Path(__file__).resolve().parent.parent
DATA = RACINE / "data"
EXEMPLES = RACINE / "source" / "exemples"
REGLAGES = RACINE / "source" / "reglages.json"
PARIS = ZoneInfo("Europe/Paris")
JOURS_AGENDA = 180          # l'agenda garde les dates des six prochains mois
PHOTOS = RACINE / "realisations"
TAILLES = (800, 1600)       # chaque photo en deux tailles : vignette et grand format (plus grand côté, en pixels)


# ---------------------------------------------------------------- téléchargements

def identifiant(lien):
    """Lien complet d'un Doc ou d'un Sheet (…/d/IDENTIFIANT/edit…) ou identifiant seul → identifiant."""
    m = re.search(r"/d/([A-Za-z0-9_-]{20,})", lien or "")
    return m.group(1) if m else (lien or "").strip()


def telecharger(url):
    req = urllib.request.Request(url, headers={"User-Agent": "site-ni-isoplaq (robot de mise a jour)"})
    with urllib.request.urlopen(req, timeout=120) as rep:
        brut = rep.read()
        type_ = rep.headers.get("Content-Type", "")
    debut = brut[:200].lstrip().lower()
    if "text/html" in type_ or debut.startswith(b"<!doctype") or debut.startswith(b"<html"):
        raise RuntimeError("Google a répondu par une page web : le document n'est sans doute pas partagé "
                           "« Tous les utilisateurs qui ont le lien » (Lecteur)")
    return brut


def texte_doc(lien):
    return telecharger(f"https://docs.google.com/document/d/{identifiant(lien)}/export?format=txt").decode("utf-8-sig")


def csv_sheet(lien, onglet):
    q = urllib.parse.urlencode({"tqx": "out:csv", "sheet": onglet, "headers": "1"})
    return telecharger(f"https://docs.google.com/spreadsheets/d/{identifiant(lien)}/gviz/tq?{q}").decode("utf-8-sig")


# ---------------------------------------------------------------- Google Doc → contenu

SEPARATEUR = re.compile(r"^\s*(⸻|—{2,}|-{3,}|_{3,}|\*{3,}|={3,}|─{3,})\s*$")
PUCE = re.compile(r"^\s*(?:[*•●▪◦·–-])\s+(.+)$")
ETAPE = re.compile(r"^\s*(\d{1,2})\s*[.)]\s+(.+)$")
MARKDOWN_TITRE = re.compile(r"^\s*#{1,6}\s+(.+)$")


def en_capitales(ligne):
    lettres = [c for c in ligne if c.isalpha()]
    return len(lettres) >= 3 and not any(c.islower() for c in lettres)


def phrase(titre):
    """« NOS PRESTATIONS » → « Nos prestations » ; un titre déjà en minuscules est gardé tel quel."""
    titre = titre.strip().strip("*").strip()
    if not en_capitales(titre):
        return titre
    bas = titre.lower()
    for i, c in enumerate(bas):
        if c.isalpha():
            return bas[:i] + c.upper() + bas[i + 1:]
    return bas


def nettoyer(ligne):
    ligne = unicodedata.normalize("NFC", ligne)
    ligne = ligne.replace(" ", " ").replace("​", "")
    ligne = re.sub(r"\*\*(.+?)\*\*", r"\1", ligne)          # gras de l'export Markdown
    return re.sub(r"\s+", " ", ligne).strip()


def elements(lignes):
    """Lignes d'une partie → [(genre, texte)] : titre, puce, etape (numéro, titre) ou para."""
    sortie = []
    for brute in lignes:
        ligne = nettoyer(brute)
        if not ligne:
            continue
        m = MARKDOWN_TITRE.match(ligne)
        if m:
            sortie.append(("titre", m.group(1).strip()))
            continue
        m = ETAPE.match(ligne)
        if m and (en_capitales(m.group(2)) or len(m.group(2)) <= 60):
            sortie.append(("etape", (int(m.group(1)), m.group(2))))
            continue
        m = PUCE.match(ligne)
        if m:
            sortie.append(("puce", m.group(1)))
        elif en_capitales(ligne):
            sortie.append(("titre", ligne))
        else:
            sortie.append(("para", ligne))
    return sortie


def court(texte):
    """Une ligne courte sans ponctuation finale : le titre d'un point (« La confiance avant tout »)."""
    return len(texte) <= 70 and not re.search(r"[.!?:;…,]$", texte)


def partie(elems, premiere):
    if premiere and len(elems) >= 2 and elems[0][0] == "titre" and elems[1][0] == "titre":
        elems = elems[1:]                      # titre du document (« PROPOSITION DE CONTENU… ») : ignoré
    titre = ""
    if elems and elems[0][0] == "titre":
        titre, elems = elems[0][1], elems[1:]
    sec = {"titre": phrase(titre), "intro": [], "genre": "texte"}
    if premiere:
        sec["genre"] = "accueil"
        sec["textes"] = [t for g, t in elems if g in ("para", "puce", "titre")]
        return sec
    genres = {g for g, _ in elems}
    if "etape" in genres:
        sec["genre"], items = "etapes", []
        for g, t in elems:
            if g == "etape":
                items.append({"numero": t[0], "titre": phrase(t[1]), "textes": []})
            elif items:
                items[-1]["textes"].append(t)
            else:
                sec["intro"].append(t)
        sec["items"] = items
    elif "titre" in genres:
        sec["genre"], items = "cartes", []
        for g, t in elems:
            if g == "titre":
                items.append({"titre": phrase(t), "points": [], "textes": []})
            elif not items:
                sec["intro"].append(t)
            elif g == "puce":
                items[-1]["points"].append(t)
            else:
                items[-1]["textes"].append(t)
        sec["items"] = items
    else:
        paras = [t for g, t in elems if g == "para"]
        paires, i = [], 0
        while i < len(paras) - 1:
            if court(paras[i]) and not court(paras[i + 1]):
                paires.append((i, {"titre": paras[i], "texte": paras[i + 1]}))
                i += 2
            else:
                i += 1
        if len(paires) >= 2:
            sec["genre"] = "atouts"
            sec["intro"] = paras[:paires[0][0]]
            sec["items"] = [p for _, p in paires]
        else:
            sec["textes"] = [t for g, t in elems if g == "para"]
            sec["points"] = [t for g, t in elems if g == "puce"]
    return sec


def lire_doc(texte):
    """Texte du Google Doc → parties du site. Les parties sont séparées par une ligne ⸻ (ou ---)."""
    lignes = texte.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    blocs, courant = [], []
    for ligne in lignes:
        if SEPARATEUR.match(ligne):
            blocs.append(courant)
            courant = []
        else:
            courant.append(ligne)
    blocs.append(courant)
    blocs = [elements(b) for b in blocs]
    blocs = [b for b in blocs if b]
    if not blocs:
        raise RuntimeError("le Google Doc est vide")
    return {"parties": [partie(b, i == 0) for i, b in enumerate(blocs)]}


# ---------------------------------------------------------------- Google Sheet → infos

CHAMPS = {
    "nom": "nom", "slogan": "slogan", "telephone": "telephone", "tel": "telephone", "portable": "telephone",
    "e-mail": "email", "email": "email", "mail": "email", "courriel": "email", "adresse": "adresse",
    "zone-d-intervention": "zone", "zone": "zone", "secteur": "zone", "horaires": "horaires",
    "raison-sociale": "raison_sociale", "forme-juridique": "forme", "siret": "siret", "siren": "siret",
    "assurance-decennale": "assurance", "assurance": "assurance",
    "immatriculation": "rcs", "immatriculation-rcs": "rcs", "rcs": "rcs", "numero-rcs": "rcs",
    "tva-intracommunautaire": "tva", "numero-de-tva": "tva", "tva": "tva",
    "mediateur": "mediateur", "mediateur-de-la-consommation": "mediateur",
    "directeur-de-la-publication": "directeur", "responsable-de-la-publication": "directeur",
}


def cle(texte):
    t = "".join(c for c in unicodedata.normalize("NFD", texte.lower()) if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def lire_infos(texte_csv):
    """Onglet « Infos » : colonne A le nom du champ, colonne B sa valeur."""
    infos = {}
    for ligne in csv.reader(io.StringIO(texte_csv)):
        if len(ligne) < 2 or not ligne[0].strip() or cle(ligne[0]) == "champ":
            continue
        infos[CHAMPS.get(cle(ligne[0]), cle(ligne[0]))] = ligne[1].strip()
    if not infos.get("nom"):
        raise RuntimeError("l'onglet Infos n'a pas de ligne « Nom »")
    return infos


# ---------------------------------------------------------------- agenda Google → dates

def lire_agenda(ics, maintenant):
    import icalendar
    import recurring_ical_events
    cal = icalendar.Calendar.from_ical(ics)
    debut = maintenant - datetime.timedelta(days=1)
    evenements = []
    for ev in recurring_ical_events.of(cal).between(debut, maintenant + datetime.timedelta(days=JOURS_AGENDA)):
        if str(ev.get("CLASS", "PUBLIC")).upper() in ("PRIVATE", "CONFIDENTIAL"):
            continue
        d0 = ev.decoded("DTSTART")
        d1 = ev.decoded("DTEND") if ev.get("DTEND") else d0
        journee = not isinstance(d0, datetime.datetime)
        if journee:
            if isinstance(d1, datetime.datetime):
                d1 = d1.date()
            fin = max(d0, d1 - datetime.timedelta(days=1))      # DTEND exclu pour les journées entières
            e = {"debut": d0.isoformat(), "fin": fin.isoformat(), "journee": True}
        else:
            d0 = (d0 if d0.tzinfo else d0.replace(tzinfo=PARIS)).astimezone(PARIS)
            d1 = (d1 if d1.tzinfo else d1.replace(tzinfo=PARIS)).astimezone(PARIS)
            e = {"debut": d0.isoformat(timespec="minutes"), "fin": d1.isoformat(timespec="minutes"), "journee": False}
        e["titre"] = nettoyer(str(ev.get("SUMMARY", "")))
        e["lieu"] = nettoyer(str(ev.get("LOCATION", "")))
        e["texte"] = nettoyer(re.sub(r"<[^>]+>", " ", str(ev.get("DESCRIPTION", ""))))
        e["fermeture"] = bool(re.match(r"\s*(ferm|cong[ée]|vacances)", e["titre"], re.I))
        if e["titre"]:
            evenements.append(e)
    evenements.sort(key=lambda e: e["debut"])
    return {"evenements": evenements}


# ---------------------------------------------------------------- dossier Drive « Photos de référence » → réalisations

MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]
MAX_REALISATIONS, MAX_PHOTOS = 30, 12


def mois_annee(texte):
    """« mars 2026 », « 03/2026 », « 2026-03 » → ("mars 2026", "2026-03") ; sinon None."""
    t = texte.strip().lower()
    m = re.fullmatch(r"(%s)\s+(\d{4})" % "|".join(MOIS + ["fevrier", "aout", "decembre"]), t)
    if m:
        n = {"fevrier": 2, "aout": 8, "decembre": 12}.get(m.group(1)) or MOIS.index(m.group(1)) + 1
        return f"{MOIS[n - 1]} {m.group(2)}", f"{m.group(2)}-{n:02d}"
    m = re.fullmatch(r"(?:\d{1,2}/)?(\d{1,2})/(\d{4})|(\d{4})-(\d{1,2})(?:-\d{1,2})?", t)
    if m:
        mois, annee = (m.group(1), m.group(2)) if m.group(2) else (m.group(4), m.group(3))
        if 1 <= int(mois) <= 12:
            return f"{MOIS[int(mois) - 1]} {annee}", f"{annee}-{int(mois):02d}"
    return None


def lire_nom(nom):
    """Nom du dossier d'un chantier (ou d'une photo seule) : « Titre - Commune - mars 2026 », commune et date facultatives."""
    # un dossier venu d'un Mac écrit « â » en deux signes (a + accent) : remis en un seul, sinon « plâtre » n'est pas reconnu
    nom = unicodedata.normalize("NFC", nom)
    morceaux = [m.strip() for m in re.split(r"\s+[-–—]\s+", re.sub(r"\.[A-Za-z0-9]{2,5}$", "", nom)) if m.strip()]
    titre, commune, quand = (morceaux[0] if morceaux else nom), "", None
    for m in morceaux[1:]:
        if not quand and mois_annee(m):
            quand = mois_annee(m)
        elif not commune:
            commune = m
    return titre, commune, quand


def preparer_photo(photo, lire, anciennes):
    """Range la photo dans realisations/, en deux tailles, tournée dans le bon sens et sans ses données cachées
    (lieu GPS, appareil…). Une photo déjà rangée, et inchangée dans Drive, n'est pas retéléchargée."""
    from PIL import Image, ImageOps
    try:
        from pillow_heif import register_heif_opener     # photos HEIC des iPhone
        register_heif_opener()
    except ImportError:
        pass
    nom = hashlib.sha1(f"{photo['id']}|{photo.get('maj', '')}".encode()).hexdigest()[:12]
    fichiers = [PHOTOS / f"{nom}-{t}.jpg" for t in TAILLES]
    ancienne = anciennes.get(nom, {})
    prise = ancienne.get("prise", "")
    # relue aussi une fois si elle a été rangée avant « depot » : sa « prise » pouvait alors être la date de dépôt
    if not all(f.exists() for f in fichiers) or "depot" not in ancienne:
        image = Image.open(io.BytesIO(lire(photo)))
        exif = image.getexif()
        date = (exif.get_ifd(0x8769).get(36867) or exif.get(306) or "") if exif else ""
        prise = re.sub(r"^(\d{4}):(\d{2}):(\d{2}).*", r"\1-\2-\3", str(date)) if re.match(r"\d{4}:\d{2}", str(date)) else ""
        image = ImageOps.exif_transpose(image)
        if image.mode != "RGB":
            fond = Image.new("RGB", image.size, "white")
            rgba = image.convert("RGBA")
            fond.paste(rgba, mask=rgba.getchannel("A"))
            image = fond
        PHOTOS.mkdir(exist_ok=True)
        for t, f in zip(TAILLES, fichiers):
            copie = image.copy()
            copie.thumbnail((t, t), Image.LANCZOS)
            copie.save(f, "JPEG", quality=80, optimize=True, progressive=True)   # sans EXIF : rien de caché
    tailles = []
    for f in fichiers:
        with Image.open(f) as im:
            tailles.append(list(im.size))
    # « prise » : la date enregistrée par l'appareil, seule affichée ; « depot » : l'arrivée dans Drive, pour le tri
    # seulement (une photo envoyée par message, sans date, n'affiche pas le mois où elle a été déposée)
    return {"id": nom, "tailles": tailles, "prise": prise, "depot": (photo.get("cree") or "")[:10]}


def lire_realisations(liste, lire):
    """Liste du dossier « Photos de référence » donnée par le programme Google (ou un dossier local pour les essais) :
    chaque sous-dossier est un chantier, chaque photo posée à la racine est une réalisation à elle seule."""
    if not liste.get("ok", True):
        raise RuntimeError(liste.get("erreur") or "le programme Google a refusé")
    if liste.get("dossier") is False:
        print("  realisations.json : pas de dossier « Photos de référence » dans Google Drive, rubrique vide")
    anciennes = {p["id"]: p for r in charger_json("realisations.json").get("realisations", [])
                 for p in r["photos"] + ([r["avant"]] if r.get("avant") else [])}
    realisations, problemes, gardees = [], [], set()
    for r in liste.get("realisations", [])[:MAX_REALISATIONS]:
        titre, commune, quand = lire_nom(r.get("titre", ""))
        if not titre:
            continue

        def photo(p):
            try:
                x = preparer_photo(p, lire, anciennes)
                gardees.add(x["id"])
                return x
            except Exception as err:
                problemes.append(f"« {r.get('titre')} », photo « {p.get('nom')} » : {err}")
                return None

        photos = sorted(r.get("photos", []), key=lambda p: cle(p.get("nom", "")))
        avant = next((p for p in photos if cle(p.get("nom", "")).startswith("avant")), None)
        apres = [p for p in photos if p is not avant][:MAX_PHOTOS]
        apres = [x for x in map(photo, apres) if x]
        avant = photo(avant) if avant else None
        if not apres:
            problemes.append(f"« {r.get('titre')} » : aucune photo lisible, réalisation pas affichée")
            continue
        toutes = apres + ([avant] if avant else [])
        dates = sorted(x["prise"] for x in toutes if x["prise"])
        if not quand and dates:
            quand = mois_annee(dates[-1][:7])
        depots = sorted(x.get("depot", "") for x in toutes if x.get("depot"))
        realisations.append({"titre": titre, "commune": commune, "quand": quand[0] if quand else "",
                             "texte": nettoyer(r.get("description", "")), "photos": apres, "avant": avant,
                             "tri": quand[1] if quand else (dates[-1] if dates else (depots[-1] if depots else ""))})
    # les chantiers datés d'abord, du plus récent au plus ancien, puis ceux sans date, les derniers déposés d'abord
    realisations.sort(key=lambda x: (bool(x["quand"]), x["tri"]), reverse=True)
    if PHOTOS.exists():                    # les photos qui ne servent plus sont retirées du site
        for f in PHOTOS.glob("*.jpg"):
            if f.name.rsplit("-", 1)[0] not in gardees:
                f.unlink()
    return {"realisations": realisations, "_problemes": problemes}


def liste_programme(adresse):
    try:
        return json.loads(telecharger(adresse + "?" + urllib.parse.urlencode({"quoi": "realisations"})))
    except (RuntimeError, ValueError):
        raise RuntimeError("le programme Google ne répond pas comme prévu : vérifiez qu'il est déployé en "
                           "« Application Web », accès « Tout le monde », et que son adresse est la bonne") from None


def photo_programme(adresse):
    def lire(photo):
        r = json.loads(telecharger(adresse + "?" + urllib.parse.urlencode({"quoi": "photo", "id": photo["id"]})))
        if not r.get("ok"):
            raise RuntimeError(r.get("erreur") or "photo refusée")
        import base64
        return base64.b64decode(r["donnees"])
    return lire


def liste_locale(dossier):
    """Pour les essais : un dossier de l'ordinateur organisé comme « Photos de référence »."""
    def photos(d):
        return [{"id": str(f), "nom": f.name, "maj": str(f.stat().st_mtime_ns)} for f in sorted(d.iterdir())
                if f.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp", ".heic")]
    if not dossier.is_dir():
        return {"ok": True, "dossier": False, "realisations": []}
    liste = [{"titre": f.name, "photos": [p]} for p in photos(dossier) for f in [Path(p["id"])]]
    for d in sorted(x for x in dossier.iterdir() if x.is_dir()):
        texte = d / "description.txt"
        liste.append({"titre": d.name, "photos": photos(d), "description": texte.read_text(encoding="utf-8") if texte.exists() else ""})
    return {"ok": True, "realisations": liste}


# ---------------------------------------------------------------- écriture

def charger_json(nom):
    f = DATA / nom
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}


def ecrire(nom, donnees):
    f = DATA / nom
    texte = json.dumps(donnees, ensure_ascii=False, indent=1) + "\n"
    if f.exists() and f.read_text(encoding="utf-8") == texte:
        print(f"  {nom} : inchangé")
        return
    DATA.mkdir(exist_ok=True)
    f.write_text(texte, encoding="utf-8")
    print(f"  {nom} : mis à jour")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--exemples", action="store_true", help="lire source/exemples/ au lieu des sources en ligne")
    args = parser.parse_args()
    reglages = json.loads(REGLAGES.read_text(encoding="utf-8")).get("google", {})
    maintenant = datetime.datetime.now(PARIS)
    erreurs = 0

    def source(nom, lire, depuis_exemple, depuis_google, lien):
        nonlocal erreurs
        try:
            if args.exemples:
                donnees = lire(depuis_exemple())
                donnees["exemple"] = True
            elif not lien:
                print(f"  {nom} : pas de lien dans source/reglages.json, fichier gardé tel quel")
                return
            else:
                donnees = lire(depuis_google())
            problemes = donnees.pop("_problemes", [])
            ecrire(nom, donnees)
            for p in problemes:            # une photo illisible : le reste est publié, le robot le signale
                print(f"  {nom} : ERREUR, {p}", file=sys.stderr)
            erreurs += bool(problemes)
        except Exception as err:            # une source en panne ne bloque pas les autres
            erreurs += 1
            print(f"  {nom} : ERREUR, fichier gardé tel quel ({err})", file=sys.stderr)

    doc, sheet = reglages.get("doc", ""), reglages.get("sheet", "")
    onglet = reglages.get("onglet_infos") or "Infos"
    programme = (json.loads(REGLAGES.read_text(encoding="utf-8")).get("programme_google") or "").strip()
    photos_locales = Path(os.environ.get("PHOTOS_LOCALES") or EXEMPLES / "Photos de référence")
    agenda = os.environ.get("AGENDA_ICS") or reglages.get("agenda", "")
    print("Mise à jour depuis " + ("les exemples" if args.exemples else "Google") + " :")
    source("contenu.json", lire_doc, lambda: (EXEMPLES / "contenu.txt").read_text(encoding="utf-8-sig"),
           lambda: texte_doc(doc), doc)
    source("infos.json", lire_infos, lambda: (EXEMPLES / "infos.csv").read_text(encoding="utf-8-sig"),
           lambda: csv_sheet(sheet, onglet), sheet)
    source("realisations.json",
           lambda liste: lire_realisations(liste, (lambda p: Path(p["id"]).read_bytes()) if args.exemples else photo_programme(programme)),
           lambda: liste_locale(photos_locales), lambda: liste_programme(programme), programme)
    source("agenda.json", lambda ics: lire_agenda(ics, maintenant), lambda: (EXEMPLES / "agenda.ics").read_bytes(),
           lambda: telecharger(agenda), agenda)
    return 1 if erreurs else 0


if __name__ == "__main__":
    sys.exit(main())
