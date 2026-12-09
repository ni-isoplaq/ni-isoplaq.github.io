#!/usr/bin/env python3
"""Met à jour le contenu du site depuis Google : le Doc (textes), le Sheet (coordonnées) et l'agenda (dates).

Usage (depuis la racine du dépôt) :
    python3 tools/maj_google.py              # lit les sources en ligne, indiquées dans source/reglages.json
    python3 tools/maj_google.py --exemples   # lit les fichiers de source/exemples/ (essais, sans réseau)

Écrit data/contenu.json (Doc), data/infos.json (Sheet) et data/agenda.json (agenda), puis le site est
assemblé par source/build.py. Une source illisible (lien faux, document non partagé, réseau) garde le
fichier précédent : le site reste tel quel et le message d'erreur s'affiche dans le journal du robot.

L'adresse de l'agenda peut aussi venir de la variable d'environnement AGENDA_ICS (secret du dépôt GitHub),
pour ne pas publier l'« adresse secrète au format iCal ».
"""
import argparse
import csv
import datetime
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


# ---------------------------------------------------------------- téléchargements

def identifiant(lien):
    """Lien complet d'un Doc ou d'un Sheet (…/d/IDENTIFIANT/edit…) ou identifiant seul → identifiant."""
    m = re.search(r"/d/([A-Za-z0-9_-]{20,})", lien or "")
    return m.group(1) if m else (lien or "").strip()


def telecharger(url):
    req = urllib.request.Request(url, headers={"User-Agent": "site-ni-isoplaq (robot de mise a jour)"})
    with urllib.request.urlopen(req, timeout=60) as rep:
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


# ---------------------------------------------------------------- écriture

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
            ecrire(nom, donnees)
        except Exception as err:            # une source en panne ne bloque pas les autres
            erreurs += 1
            print(f"  {nom} : ERREUR, fichier gardé tel quel ({err})", file=sys.stderr)

    doc, sheet = reglages.get("doc", ""), reglages.get("sheet", "")
    onglet = reglages.get("onglet_infos") or "Infos"
    agenda = os.environ.get("AGENDA_ICS") or reglages.get("agenda", "")
    print("Mise à jour depuis " + ("les exemples" if args.exemples else "Google") + " :")
    source("contenu.json", lire_doc, lambda: (EXEMPLES / "contenu.txt").read_text(encoding="utf-8-sig"),
           lambda: texte_doc(doc), doc)
    source("infos.json", lire_infos, lambda: (EXEMPLES / "infos.csv").read_text(encoding="utf-8-sig"),
           lambda: csv_sheet(sheet, onglet), sheet)
    source("agenda.json", lambda ics: lire_agenda(ics, maintenant), lambda: (EXEMPLES / "agenda.ics").read_bytes(),
           lambda: telecharger(agenda), agenda)
    return 1 if erreurs else 0


if __name__ == "__main__":
    sys.exit(main())
