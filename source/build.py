#!/usr/bin/env python3
"""Assemble le site à partir de source/template.html et des données de data/ :
index.html, chantier.html (l'espace chantier de l'entreprise), manifest.webmanifest, sw.js, icons/,
robots.txt et sitemap.xml.

Usage (depuis la racine du dépôt) :
    python3 source/build.py

Les données viennent de Google, lues par tools/maj_google.py :
    data/contenu.json  ← le Google Doc (textes du site)
    data/infos.json    ← le Google Sheet, onglet « Infos » (coordonnées, mentions légales)
    data/agenda.json   ← l'agenda Google (fermetures, salons, rendez-vous publics)
"""
import datetime
import hashlib
import html
import json
import re
import unicodedata
from pathlib import Path

VERSION = "1.0.0"
DATE = "9 décembre 2026"      # date affichée en pied de page avec la version

RACINE = Path(__file__).resolve().parent.parent
SOURCE = RACINE / "source"
DATA = RACINE / "data"
ICONES = RACINE / "icons"
NAVY, JAUNE = "#0e1d40", "#f7c600"
HEBERGEUR = "GitHub Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, États-Unis"

JOURS = ("lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche")
MOIS = ("janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre")
MOIS_COURT = ("janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc.")

# Icônes des cartes, choisies d'après les mots du titre (le premier motif trouvé l'emporte)
ICONES_PRESTATIONS = [(r"pl[âa]tr|cloison|plaque", "platre"), (r"isol|doublage", "isolation"), (r"plafond", "plafond"),
                      (r"coordin|artisan|partenaire", "coordination"), (r"r[ée]nov|peinture|am[ée]nag", "renovation")]
ICONES_ATOUTS = [(r"exp[ée]rience|m[ée]tier", "experience"), (r"confiance", "confiance"), (r"r[ée]seau|partenaire", "reseau"),
                 (r"organis|soign", "organisation"), (r"bien fait|finition|go[ûu]t", "finition")]
# Pièces de la maison dessinée → carte de prestation correspondante
PIECES = {"isolation": r"isol", "cloisons": r"cloison|pl[âa]tr", "plafond": r"plafond",
          "coordination": r"coordin|artisan", "renovation": r"r[ée]nov"}
NAV = {"texte": ("presentation", "Présentation"), "cartes": ("prestations", "Prestations"),
       "atouts": ("atouts", "Nos atouts"), "etapes": ("demarche", "Démarche")}
LEAD, FERME = ' class="lead"', ' class="ferme"'
FOND = {"texte": "", "cartes": " soft", "atouts": " dark", "etapes": ""}

STATS = """<script>
  window.goatcounter = Object.assign(window.goatcounter || {}, {path: function (p) {
    return (matchMedia("(display-mode: standalone)").matches || navigator.standalone ? "/app" : "") + p;
  }});
</script>
<script data-goatcounter="https://%s.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>"""


def esc(texte):
    return html.escape(str(texte), quote=True)


def slug(texte):
    t = "".join(c for c in unicodedata.normalize("NFD", texte.lower()) if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")[:48].strip("-")


def charger(nom, defaut):
    f = DATA / nom
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else defaut


def icone(titre, table, defaut="outils"):
    for motif, nom in table:
        if re.search(motif, titre, re.I):
            return nom
    return defaut


def svg_icone(nom):
    return f'<span class="ico" aria-hidden="true"><svg><use href="#i-{nom}"/></svg></span>'


def tel_international(tel):
    chiffres = re.sub(r"\D", "", tel)
    if chiffres.startswith("0") and len(chiffres) == 10:
        return "+33" + chiffres[1:]
    return ("+" if tel.strip().startswith("+") else "") + chiffres


# ---------------------------------------------------------------- dates de l'agenda

def date_fr(d, annee_courante, jour_semaine=True):
    texte = f"{JOURS[d.weekday()] + ' ' if jour_semaine else ''}{d.day}{'er' if d.day == 1 else ''} {MOIS[d.month - 1]}"
    return texte + (f" {d.year}" if d.year != annee_courante else "")


def heure_fr(t):
    return f"{t.hour} h" + (f" {t.minute:02d}" if t.minute else "")


def evenement(e, aujourdhui):
    """→ (premier jour, dernier jour, texte des dates)."""
    if e["journee"]:
        d0, d1 = datetime.date.fromisoformat(e["debut"]), datetime.date.fromisoformat(e["fin"])
        heures = ""
    else:
        t0, t1 = datetime.datetime.fromisoformat(e["debut"]), datetime.datetime.fromisoformat(e["fin"])
        d0, d1 = t0.date(), t1.date()
        heures = f", {heure_fr(t0)} – {heure_fr(t1)}" if d0 == d1 else ""
    an = aujourdhui.year
    if d0 <= aujourdhui <= d1 and d1 > d0:
        texte = f"jusqu’au {date_fr(d1, an)}"
    elif d0 == d1:
        texte = date_fr(d0, an) + heures
    else:
        texte = f"du {date_fr(d0, an)} au {date_fr(d1, an)}"
    return d0, d1, texte


# ---------------------------------------------------------------- parties de la page

APPAREIL = ('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8.5A1.5 1.5 0 0 1 4.5 7h2.6l1.6-2.2h6.6L16.9 7h2.6A1.5 1.5 0 0 1 21 8.5v9'
            'A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z"/><circle cx="12" cy="13" r="3.6"/></svg>')


def realisations_html(reals, cartes, liens, nom):
    """Rubrique « Nos réalisations » : les chantiers du dossier Drive « Photos de référence »."""
    if not reals:
        corps = (f'<div class="real-vide">{APPAREIL}<div><h3>Les photos de nos chantiers arrivent</h3>'
                 '<p>Nous ajoutons ici nos réalisations, au fil des chantiers. En attendant, demandez-nous des photos de travaux '
                 'proches de votre projet : nous vous les montrerons volontiers.</p>'
                 '<p class="acts"><a class="btn btn-y" href="#contact">Présenter mon projet</a>'
                 '<a class="btn btn-o" href="tel:{{tel_lien}}" data-stat="appel/realisations">'
                 '<svg aria-hidden="true"><use href="#i-tel"/></svg>{{telephone}}</a></p></div></div>')
        return ('<section class="band" id="realisations">\n  <div class="wrap"><h2>Nos réalisations</h2>'
                + corps + '</div>\n</section>\n')
    cartes_li, donnees = [], []
    for i, r in enumerate(reals):
        # la prestation, reconnue aux mots du titre et du texte (« isolation », « cloison », « plafond »…)
        icone_r = icone(r["titre"] + " " + r.get("texte", ""), ICONES_PRESTATIONS, "")
        prestation = next((c for c in cartes if icone_r and icone(c, ICONES_PRESTATIONS) == icone_r), "")
        p = r["photos"][0]
        (l1, h1), (l2, h2) = p["tailles"]
        n = len(r["photos"]) + (1 if r.get("avant") else 0)
        meta = " · ".join(x for x in (r.get("commune"), r.get("quand")) if x)
        cartes_li.append(
            f'<li class="real"><button class="real-b" type="button" data-real="{i}" '
            f'aria-label="{esc(r["titre"])} : voir {"les " + str(n) + " photos" if n > 1 else "la photo"}">'
            f'<img src="realisations/{p["id"]}-800.jpg" srcset="realisations/{p["id"]}-800.jpg {l1}w, realisations/{p["id"]}-1600.jpg {l2}w" '
            f'sizes="(max-width: 700px) 92vw, (max-width: 1100px) 46vw, 400px" width="{l1}" height="{h1}" alt="" loading="lazy" decoding="async">'
            + ('<span class="real-ap">Avant / après</span>' if r.get("avant") else "")
            + f'<span class="real-n">{APPAREIL}{n} photo{"s" if n > 1 else ""}</span></button>'
            f'<div class="real-t">'
            + (f'<a class="real-tag" href="#{liens[prestation]}">{esc(prestation)}</a>' if prestation else "")
            + f'<h3>{esc(r["titre"])}</h3>' + (f'<p class="real-m">{esc(meta)}</p>' if meta else "")
            + (f'<p class="real-x">{esc(r["texte"])}</p>' if r.get("texte") else "") + '</div></li>')
        donnees.append({"titre": r["titre"], "prestation": prestation, "commune": r.get("commune", ""), "quand": r.get("quand", ""),
                        "texte": r.get("texte", ""), "avant": ({k: r["avant"][k] for k in ("id", "tailles")} if r.get("avant") else None),
                        "photos": [{k: x[k] for k in ("id", "tailles")} for x in r["photos"]]})
    data = json.dumps(donnees, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    return ('<section class="band" id="realisations">\n  <div class="wrap"><h2>Nos réalisations</h2>'
            f'<p class="sub">Quelques chantiers de {esc(nom)}, en photos. Touchez une photo pour l’agrandir'
            + (" et comparer l’avant et l’après" if any(r.get("avant") for r in reals) else "") + '.</p>'
            f'<ul class="reals">{"".join(cartes_li)}</ul></div>\n'
            f'<script type="application/json" id="reals-data">{data}</script>\n</section>\n')


def partie_html(p, ident, nom, liens):
    titre = esc(p["titre"])
    fond = FOND.get(p["genre"], "")
    intro = "".join(f'<p class="sub">{esc(t)}</p>' for t in p.get("intro", []))
    if p["genre"] == "cartes":
        cartes = []
        for c in p["items"]:
            liste = "".join(f"<li>{esc(t)}</li>" for t in c["points"])
            textes = "".join(f"<p>{esc(t)}</p>" for t in c["textes"])
            cartes.append(f'<article class="card" id="{liens[c["titre"]]}">{svg_icone(icone(c["titre"], ICONES_PRESTATIONS))}'
                          f'<h3>{esc(c["titre"])}</h3>{"<ul>" + liste + "</ul>" if liste else ""}{textes}</article>')
        if len(cartes) % 3 == 2:          # la grille de trois colonnes se termine par un appel
            cartes.append('<div class="card call"><h3>Un projet, une question ?</h3>'
                          '<p>Appelez-nous, ou présentez-nous votre projet en quelques lignes.</p>'
                          '<a class="btn btn-y" href="tel:{{tel_lien}}" data-stat="appel/prestations">'
                          '<svg aria-hidden="true"><use href="#i-tel"/></svg>{{telephone}}</a>'
                          '<a href="#contact">Présenter mon projet</a></div>')
        corps = f'<h2>{titre}</h2>{intro}<div class="cards">{"".join(cartes)}</div>'
    elif p["genre"] == "atouts":
        items = "".join(f'<li>{svg_icone(icone(a["titre"], ICONES_ATOUTS, "experience"))}<h3>{esc(a["titre"])}</h3>'
                        f'<p>{esc(a["texte"])}</p></li>' for a in p["items"])
        corps = f'<h2>{titre}</h2>{intro}<ul class="feats">{items}</ul>'
    elif p["genre"] == "etapes":
        items = "".join(f'<li><span class="num" aria-hidden="true">{i}</span><h3>{esc(e["titre"])}</h3>'
                        + "".join(f"<p>{esc(t)}</p>" for t in e["textes"]) + "</li>"
                        for i, e in enumerate(p["items"], 1))
        corps = f'<h2>{titre}</h2>{intro}<ol class="steps">{items}</ol>'
    else:
        textes = list(p.get("textes", []))
        citation = ""
        if len(textes) >= 3 and len(textes[-1]) <= 160:     # la dernière phrase courte, mise en valeur
            citation = f"<blockquote>{esc(textes.pop())}</blockquote>"
        points = "".join(f"<li>{esc(t)}</li>" for t in p.get("points", []))
        corps = (f'<div class="pres"><div class="pres-t"><h2>{titre}</h2>{citation}</div><div class="pres-x">'
                 + "".join(f"<p>{esc(t)}</p>" for t in p.get("intro", []) + textes)
                 + (f'<ul class="perks" style="margin-top:1rem">{points}</ul>' if points else "") + "</div></div>")
    return f'<section class="band{fond}" id="{ident}">\n  <div class="wrap">{corps}</div>\n</section>\n'


def assembler():
    contenu = charger("contenu.json", {"parties": []})
    infos = charger("infos.json", {})
    agenda = charger("agenda.json", {"evenements": []})
    reals = charger("realisations.json", {"realisations": []}).get("realisations", [])
    reglages = json.loads((SOURCE / "reglages.json").read_text(encoding="utf-8"))
    site = (reglages.get("site") or "").strip()
    if site and not site.endswith("/"):
        site += "/"
    aujourdhui = datetime.date.today()

    nom = infos.get("nom") or "Ni Isoplaq"
    slogan = infos.get("slogan") or "Plâtrerie · Isolation · Rénovation"
    telephone = infos.get("telephone") or ""
    email = infos.get("email") or ""
    tel = tel_international(telephone)

    def nommer(t):                 # le nom de l'entreprise garde son écriture dans les titres en minuscules
        return re.sub(re.escape(nom), nom, t, flags=re.I)

    parties = contenu.get("parties", [])
    for p in parties:
        p["titre"] = nommer(p["titre"])
        for it in p.get("items", []):
            it["titre"] = nommer(it["titre"])
    accueil = parties[0] if parties and parties[0]["genre"] == "accueil" else {"titre": nom, "textes": []}
    autres = [p for p in parties if p["genre"] != "accueil"]

    # identifiants des rubriques et des cartes
    nav, vus, liens = [], set(), {}
    for p in autres:
        ident, etiquette = NAV.get(p["genre"], (slug(p["titre"]), p["titre"]))
        if ident in vus:
            ident, etiquette = slug(p["titre"]) or f"partie-{len(vus)}", p["titre"]
        vus.add(ident)
        p["_id"] = ident
        nav.append((ident, etiquette))
        for it in p.get("items", []) if p["genre"] == "cartes" else []:
            liens[it["titre"]] = "p-" + slug(it["titre"])
    # « Nos réalisations » prend place juste après les prestations
    apres = next((k + 1 for k, (i, _) in enumerate(nav) if i == "prestations"), min(1, len(nav)))
    nav.insert(apres, ("realisations", "Nos réalisations"))
    # « Mon projet » mène à « Parlons de votre projet » : la demande, son suivi et le devis ;
    # « Contact » au cadre « Nous joindre » (téléphone, adresse, horaires)
    nav += [("contact", "Mon projet"), ("joindre", "Contact"), ("appli", "Application")]
    cartes = [it["titre"] for p in autres if p["genre"] == "cartes" for it in p["items"]]
    repli = next((p["_id"] for p in autres if p["genre"] == "cartes"), "contact")

    def lien_piece(motif):
        return next((liens[t] for t in cartes if re.search(motif, t, re.I)), repli)

    # accueil
    textes = accueil.get("textes", [])
    accueil_html = "".join(f'      <p{LEAD if i == 0 else ""}>{esc(t)}</p>\n' for i, t in enumerate(textes))

    # agenda : prochaines dates, et bandeau pour une fermeture qui approche
    a_venir = []
    for e in agenda.get("evenements", []):
        d0, d1, quand = evenement(e, aujourdhui)
        if d1 >= aujourdhui:
            a_venir.append((d0, d1, quand, e))
    exemple = " (exemple)" if agenda.get("exemple") else ""
    alerte = ""
    for d0, d1, quand, e in a_venir:
        if e["fermeture"] and d0 <= aujourdhui + datetime.timedelta(days=30):
            alerte = f'<p class="alerte" role="status">{esc(e["titre"])}, {esc(quand)}.{exemple}</p>'
            break
    agenda_html = ""
    if a_venir:
        lignes = []
        for d0, d1, quand, e in a_venir[:4]:
            jour = max(d0, aujourdhui) if e["fermeture"] else d0
            details = " · ".join(x for x in (quand[0].upper() + quand[1:], e["lieu"]) if x)
            lignes.append(f'<li{FERME if e["fermeture"] else ""}><span class="cal" aria-hidden="true">'
                          f'<span>{MOIS_COURT[jour.month - 1]}</span><b>{jour.day}</b></span><div>'
                          f'<strong>{esc(e["titre"])}</strong><p>{esc(details)}</p>'
                          + (f'<p>{esc(e["texte"])}</p>' if e["texte"] else "") + "</div></li>")
        note = '<p class="note">Dates d’exemple : elles seront remplacées par celles de l’agenda Google.</p>' if exemple else ""
        agenda_html = f'        <div class="agenda"><h3>À noter</h3><ul>{"".join(lignes)}</ul>{note}</div>'

    # coordonnées et mentions légales
    coord = []
    if email:
        coord.append(f'<li><b>E-mail</b><a href="mailto:{esc(email)}">{esc(email)}</a></li>')
    for cle_, libelle in (("adresse", "Adresse"), ("zone", "Zone d’intervention"), ("horaires", "Horaires")):
        if infos.get(cle_):
            coord.append(f"<li><b>{libelle}</b>{esc(infos[cle_])}</li>")
    legal = []
    for cle_, libelle in (("raison_sociale", "Raison sociale"), ("forme", "Forme juridique"), ("rcs", "Immatriculation"),
                          ("siret", "SIRET"), ("adresse", "Siège"), ("tva", "TVA intracommunautaire"),
                          ("assurance", "Assurance décennale"), ("mediateur", "Médiateur de la consommation"),
                          ("directeur", "Directeur de la publication")):
        valeur = infos.get(cle_)
        if cle_ == "siret" and not valeur and infos.get("rcs"):
            continue                       # le numéro RCS suffit : le SIRET n'est montré que s'il est donné
        legal.append(f"<dt>{libelle}</dt>" + (f"<dd>{esc(valeur)}</dd>" if valeur else '<dd class="todo">À compléter</dd>'))
    legal.append(f"<dt>Téléphone</dt><dd>{esc(telephone)}</dd>")
    if email:
        legal.append(f'<dt>E-mail</dt><dd><a href="mailto:{esc(email)}">{esc(email)}</a></dd>')
    legal.append(f"<dt>Hébergeur</dt><dd>{esc(HEBERGEUR)}</dd>")

    # Envoi des demandes : direct au programme Google de l'entreprise (avec documents) s'il est installé,
    # sinon par la messagerie du visiteur (les documents s'ajoutent alors en pièces jointes dans sa messagerie)
    formulaire = (reglages.get("programme_google") or "").strip()
    if formulaire and not formulaire.startswith("https://script.google.com/macros/s/"):
        print(f"ATTENTION : l'adresse du programme Google ne ressemble pas à celle d'un Apps Script : {formulaire}")
    if not email:
        print("ATTENTION : pas d'adresse e-mail de l'entreprise (Sheet, ligne « E-mail »).")
    if formulaire:
        envoi = ['<button class="btn btn-y" type="button" data-envoi="direct" data-stat="demande/envoi">Envoyer ma demande</button>']
        note_docs = "Photos des pièces, plans, devis ou diagnostics : ils nous aident à étudier votre projet. " \
                    "Pour chaque document, indiquez ce qu’il représente. Jusqu’à 10 documents, 20 Mo en tout."
        sous_titre = ("Appelez-nous, ou présentez votre projet ci-dessous en y joignant vos photos, plans ou documents : "
                      "ils nous aideront à l’étudier.")
        note_envoi = f"Votre demande et vos documents sont envoyés directement à {esc(nom)}, uniquement pour étudier votre projet et vous répondre."
        donnees = (f"Ce site ne dépose pas de cookie. Les demandes envoyées avec le formulaire, et leurs documents, sont transmises à "
                   f"{esc(nom)} et conservées dans son espace Google (Gmail et Google Drive), uniquement pour étudier votre projet "
                   f"et vous répondre. Pour les consulter ou les faire supprimer, écrivez à {esc(email or 'l’entreprise')}.")
        donnees += (" Après l’envoi, la référence et l’adresse e-mail de votre demande restent dans votre navigateur, "
                    "pour vous montrer votre devis dès qu’il est prêt.")
        suivi = ('    <div class="suivi" id="suivi" aria-live="polite" hidden></div>\n'
                 '    <details class="retrouver" id="retrouver"><summary>Vous avez déjà fait une demande ? Retrouvez votre devis</summary>\n'
                 '      <div class="retrouver-c">\n'
                 '        <div class="f"><label for="r-ref">Référence de la demande</label><input id="r-ref" placeholder="NI-261210-K7QM" '
                 'autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="20"></div>\n'
                 '        <div class="f"><label for="r-email">Adresse e-mail de la demande</label><input id="r-email" type="email" '
                 'autocomplete="email" inputmode="email"></div>\n'
                 '        <button class="btn btn-o" type="button" id="r-ok">Rechercher</button>\n'
                 '        <p class="note" id="r-msg" role="status">Votre référence est dans l’e-mail de confirmation de votre demande.</p>\n'
                 '      </div>\n    </details>')
    else:
        suivi = ""
        envoi = ['<button class="btn btn-y" type="button" data-envoi="email" data-stat="demande/email">Envoyer par e-mail</button>']
        note_docs = "Photos des pièces, plans, devis ou diagnostics : ils nous aident à étudier votre projet. " \
                    "Pour chaque document, indiquez ce qu’il représente : votre messagerie s’ouvrira avec votre demande " \
                    "et la liste de vos documents, et vous les y joindrez avant d’envoyer."
        sous_titre = "Appelez-nous, ou décrivez votre projet ci-dessous : votre demande s’ouvre dans votre messagerie, prête à envoyer."
        note_envoi = "Rien n’est enregistré sur ce site : votre message part de votre propre messagerie."
        donnees = ("Ce site n’enregistre aucune donnée personnelle et ne dépose pas de cookie. "
                   "Le formulaire prépare un e-mail que vous envoyez vous-même depuis votre messagerie.")
    docs = (f'          <p class="note">{note_docs}</p>\n'
            '          <div class="lines" id="doc-lines"></div>\n'
            '          <button type="button" class="add-line" id="doc-add">+ Ajouter un document</button>\n'
            '          <p class="note" id="files-tot" role="status" hidden></p>')
    donnees += (" Le code postal que vous tapez est envoyé au service public geo.api.gouv.fr, "
                "uniquement pour proposer les communes correspondantes.")
    chips = "".join(f'<label class="chip"><input type="checkbox" name="travaux" value="{esc(t)}"><span>{esc(t)}</span></label>'
                    for t in cartes + ["Autre"])

    # référencement : description et fiche « entreprise » pour les moteurs de recherche
    description = f"{nom} : {', '.join(cartes).lower()}." if cartes else f"{nom} · {slogan}"
    if textes:
        description += " " + textes[0]
    description = description[:300]
    fiche = {"@context": "https://schema.org", "@type": "HomeAndConstructionBusiness", "name": nom, "slogan": slogan,
             "description": description, "telephone": tel}
    if email:
        fiche["email"] = email
    if infos.get("adresse"):
        fiche["address"] = infos["adresse"]
    if infos.get("raison_sociale"):
        fiche["legalName"] = infos["raison_sociale"]
    if infos.get("zone"):
        fiche["areaServed"] = infos["zone"]
    if site:
        fiche.update(url=site, image=site + "icons/icon-512.png")
    if cartes:
        fiche["makesOffer"] = [{"@type": "Offer", "itemOffered": {"@type": "Service", "name": t}} for t in cartes]
    jsonld = '<script type="application/ld+json">' + json.dumps(fiche, ensure_ascii=False).replace("<", "\\u003c") + "</script>"

    goat = (reglages.get("goatcounter") or "").strip()
    premier, _, reste = nom.partition(" ")
    logo_html = esc(premier.upper()) + (f" <span>{esc(reste.upper())}</span>" if reste else "")

    def logo_svg(fichier):
        s = (SOURCE / "assets" / fichier).read_text(encoding="utf-8")
        s = re.sub(r"<title>.*?</title>", "", s).replace('role="img"', 'aria-hidden="true"')
        return s

    parties_html = [partie_html(p, p["_id"], nom, liens) for p in autres]
    rang = next((k + 1 for k, p in enumerate(autres) if p["genre"] == "cartes"), min(1, len(autres)))
    parties_html.insert(rang, realisations_html(reals, cartes, liens, nom))
    parties_html = "".join(parties_html)

    page = (SOURCE / "template.html").read_text(encoding="utf-8")
    # l'empreinte du programme du site : elle change avec le modèle ou l'assemblage, pas avec les textes venus de Google ;
    # une page restée ouverte la compare à celle du site en ligne, pour se recharger après une mise à jour
    code = hashlib.sha256((SOURCE / "template.html").read_bytes() + Path(__file__).read_bytes()).hexdigest()[:12]
    blocs = {
        "ALERTE": alerte, "NAV": "\n".join(f'      <a href="#{i}">{esc(t)}</a>' for i, t in nav),
        "ACCUEIL": accueil_html, "PARTIES": parties_html,
        "CHIPS": chips, "ENVOI": "\n".join(envoi), "DOCS": docs, "SOUS_TITRE_CONTACT": sous_titre,
        "NOTE_ENVOI": note_envoi, "SUIVI": suivi, "DONNEES": donnees, "COORD": "\n".join(coord), "AGENDA": agenda_html,
        "ENVOI_DEST": f'<a href="mailto:{esc(email)}">{esc(email)}</a>' if email else "notre adresse e-mail",
        "PIED_EMAIL": f' · <a href="mailto:{esc(email)}">{esc(email)}</a>' if email else "",
        "PIED_NAV": "\n".join(f'        <li><a href="#{i}">{esc(t)}</a></li>' for i, t in nav),
        "LEGAL": "\n".join(legal), "JSONLD": jsonld, "STATS": STATS % goat if goat else "",
        "PIED_STATS": " Les visites sont comptées de façon anonyme, sans cookie (GoatCounter)." if goat else "",
        "CANONICAL": f'<link rel="canonical" href="{esc(site)}">\n<meta property="og:url" content="{esc(site)}">' if site else "",
    }
    for cle_, valeur in blocs.items():
        page = page.replace(f"<!--@{cle_}-->", valeur)
    valeurs = {
        "nom": esc(nom), "slogan": esc(slogan), "telephone": esc(telephone), "tel_lien": esc(tel),
        "titre_accueil": esc(nommer(accueil["titre"]) or nom), "description": esc(description), "logo_html": logo_html,
        "image_partage": esc((site or "") + "icons/icon-512.png"), "version": VERSION, "date": DATE, "code": code,
        "annee": str(aujourdhui.year), "android_svg": logo_svg("android.svg"), "apple_svg": logo_svg("apple.svg"),
        "site_json": json.dumps({"tel": tel, "email": email, "envoi": formulaire}, ensure_ascii=False).replace("<", "\\u003c"),
        **{f"lien_{piece}": lien_piece(motif) for piece, motif in PIECES.items()},
    }
    for cle_, valeur in valeurs.items():
        page = page.replace("{{" + cle_ + "}}", valeur)
    reste_ = re.findall(r"\{\{\w+\}\}|<!--@\w+-->", page)
    if reste_:
        raise SystemExit(f"Marques non remplacées dans le modèle : {sorted(set(reste_))}")
    (RACINE / "index.html").write_text(page, encoding="utf-8")

    # l'espace chantier : une page à part, réservée à l'entreprise (code d'accès vérifié par le programme Google)
    chantier = (SOURCE / "chantier.html").read_text(encoding="utf-8")
    for cle_, valeur in {"nom": esc(nom), "logo_html": logo_html,
                         "programme_json": json.dumps(formulaire, ensure_ascii=False).replace("<", "\\u003c")}.items():
        chantier = chantier.replace("{{" + cle_ + "}}", valeur)
    reste_ = re.findall(r"\{\{\w+\}\}", chantier)
    if reste_:
        raise SystemExit(f"Marques non remplacées dans chantier.html : {sorted(set(reste_))}")
    (RACINE / "chantier.html").write_text(chantier, encoding="utf-8")
    return nom, slogan, description, site


# ---------------------------------------------------------------- application installable

def icones():
    """Icônes de l'application : le toit du logo sur fond bleu nuit, ou source/assets/logo.png s'il existe."""
    from PIL import Image, ImageDraw          # pip install -r source/requirements.txt
    ICONES.mkdir(exist_ok=True)
    logo = SOURCE / "assets" / "logo.png"

    def dessin(taille, part):
        k = 4                                   # dessin agrandi puis réduit, pour des bords lisses
        S = taille * k
        if logo.exists():
            img = Image.new("RGB", (S, S), "#ffffff")
            im = Image.open(logo).convert("RGBA")
            im.thumbnail((int(S * part), int(S * part)), Image.LANCZOS)
            img.paste(im, ((S - im.width) // 2, (S - im.height) // 2), im)
            return img.resize((taille, taille), Image.LANCZOS)
        img = Image.new("RGB", (S, S), NAVY)
        d = ImageDraw.Draw(img)
        u = S * part / 64                       # le logo est dessiné sur une grille de 64
        o = (S - 64 * u) / 2

        def p(x, y):
            return (o + x * u, o + y * u)
        d.rectangle([p(14, 10), p(21, 24)], fill="#ffffff")
        d.line([p(6, 34), p(32, 12), p(58, 34)], fill=JAUNE, width=round(7 * u), joint="curve")
        for x, y in ((25, 30), (33, 30), (25, 38), (33, 38)):
            d.rectangle([p(x, y), p(x + 6, y + 6)], fill="#ffffff")
        bez = [(12, 52), (26, 46), (40, 46), (54, 50)]      # la courbe sous la maison : C 26 46, 40 46, 54 50
        courbe = [p(*[(1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * e
                      for a, b, c, e in zip(*bez)]) for t in (i / 40 for i in range(41))]
        d.line(courbe, fill=JAUNE, width=round(4 * u), joint="curve")
        return img.resize((taille, taille), Image.LANCZOS)

    dessin(192, .86).save(ICONES / "icon-192.png")
    dessin(512, .86).save(ICONES / "icon-512.png")
    dessin(512, .62).save(ICONES / "icon-maskable-512.png")
    dessin(180, .80).save(ICONES / "apple-touch-icon.png")
    dessin(32, 1.0).save(ICONES / "favicon-32.png")


def application(nom, slogan, description):
    manifeste = {
        "id": "./", "name": f"{nom} · {slogan}", "short_name": nom, "description": description,
        "lang": "fr", "dir": "ltr", "start_url": "./index.html", "scope": "./", "display": "standalone",
        "background_color": "#ffffff", "theme_color": NAVY,
        "icons": [{"src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
                  {"src": "icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
                  {"src": "icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}],
    }
    (RACINE / "manifest.webmanifest").write_text(json.dumps(manifeste, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    cache = slug(nom) + "-" + VERSION
    (RACINE / "sw.js").write_text(f"""/* Service worker de {nom}, version {VERSION} */
const CACHE = "{cache}";
const SHELL = ["./", "./index.html", "./manifest.webmanifest",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png"];

self.addEventListener("install", (event) => {{
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
}});

self.addEventListener("activate", (event) => {{
  event.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))));
  self.clients.claim();
}});

self.addEventListener("fetch", (event) => {{
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  // Toujours demander la dernière version au serveur ; la copie en cache ne sert que sans réseau
  const reseau = request.mode === "navigate" ? fetch(request.url, {{ cache: "no-cache" }}) : fetch(request, {{ cache: "no-cache" }});
  event.respondWith(
    reseau
      .then((response) => {{
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy));
        return response;
      }})
      .catch(() => caches.match(request).then((hit) => hit || caches.match("./index.html")))
  );
}});
""", encoding="utf-8")


def referencement(site):
    robots = "User-agent: *\nAllow: /\nDisallow: /chantier.html\n" + (f"Sitemap: {site}sitemap.xml\n" if site else "")
    (RACINE / "robots.txt").write_text(robots, encoding="utf-8")
    plan = RACINE / "sitemap.xml"
    if site:
        plan.write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                        f"  <url><loc>{esc(site)}</loc></url>\n</urlset>\n", encoding="utf-8")
    elif plan.exists():
        plan.unlink()


def main():
    nom, slogan, description, site = assembler()
    icones()
    application(nom, slogan, description)
    referencement(site)
    print(f"Site assemblé : index.html, chantier.html, manifest.webmanifest, sw.js, icons/ (version {VERSION})")


if __name__ == "__main__":
    main()
