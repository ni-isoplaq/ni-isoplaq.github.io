# Site de Ni Isoplaq · Plâtrerie · Isolation · Rénovation

Site internet d’une seule page, publié avec GitHub Pages, qui s’installe aussi comme une application
sur Android et iPhone. Son contenu vient de trois documents Google, relus toutes les heures par un robot :

| Source Google | Ce qu’elle remplit sur le site |
|---|---|
| **Google Doc** « Textes du site » | tous les textes : accueil, présentation, prestations, atouts, démarche |
| **Google Sheet**, onglet « Infos » | nom, slogan, téléphone, e-mail, adresse, zone, horaires, mentions légales |
| **Agenda Google** | le bloc « À noter » (salons, rendez-vous publics) et le bandeau jaune des fermetures |

## Contenu du dépôt

- `index.html`, `manifest.webmanifest`, `sw.js`, `icons/`, `robots.txt` : le site et l’application, **produits par
  `source/build.py`** ; ne pas les modifier à la main.
- `data/contenu.json`, `data/infos.json`, `data/agenda.json` : ce que le robot a lu chez Google.
- `tools/maj_google.py` : le robot qui lit le Doc, le Sheet et l’agenda.
- `.github/workflows/maj-google.yml` : lance le robot toutes les heures, réassemble le site et l’enregistre s’il a changé.
- `source/template.html` : la mise en page (styles, maison dessinée, formulaire, installation de l’application).
- `source/build.py` : assemble le site ; la version et sa date (`VERSION`, `DATE`) s’affichent en pied de page.
- `source/reglages.json` : les liens des documents Google, l’adresse du site, les statistiques.
- `source/exemples/` : un Doc, un Sheet et un agenda d’exemple, pour essayer sans réseau.

## Relier les documents Google

1. **Google Doc** : Partager → Accès général → « Tous les utilisateurs qui ont le lien », rôle **Lecteur**.
   Copier le lien dans `source/reglages.json`, champ `"doc"`.
2. **Google Sheet** : même partage. Un onglet nommé **Infos**, colonne A le nom du champ, colonne B sa valeur :

   | Champ | Valeur |
   |---|---|
   | Nom | Ni Isoplaq |
   | Slogan | Plâtrerie · Isolation · Rénovation |
   | Téléphone | 06 13 70 88 12 |
   | E-mail | … |
   | Adresse | … |
   | Zone d’intervention | … |
   | Horaires | … |
   | Raison sociale, Forme juridique, SIRET, Assurance décennale, Directeur de la publication | … (mentions légales) |

   Une valeur vide n’est pas affichée (les mentions légales vides affichent « À compléter »). Lien dans `"sheet"`.
3. **Agenda Google** : de préférence un agenda à part, réservé au site (ex. « Site internet »). Paramètres de
   l’agenda → Intégrer l’agenda → **Adresse secrète au format iCal**. La copier dans un secret du dépôt GitHub
   nommé `AGENDA_ICS` (Settings → Secrets and variables → Actions → New repository secret) : elle ne sera pas publiée.
   - un événement dont le titre commence par « Fermé », « Fermeture », « Congés » ou « Vacances » affiche un
     bandeau jaune en haut du site, 30 jours avant et jusqu’à la fin de la fermeture ;
   - les autres événements des six prochains mois apparaissent dans « À noter » (titre, date, lieu, description) ;
   - un événement marqué « Privé » n’est jamais affiché.

Puis enregistrer `source/reglages.json` : le robot démarre aussitôt.

## Écrire le Google Doc

Le robot reconnaît la forme du document actuel :

- les parties sont séparées par une ligne `⸻` (ou `---`) ;
- un titre est écrit **EN CAPITALES** ; le site l’affiche en minuscules (« NOS PRESTATIONS » → « Nos prestations ») ;
- la **première partie** est l’accueil : son titre est le grand titre du site, la phrase suivante est mise en avant ;
- une partie avec des sous-titres en capitales (et des listes à puces) devient une grille de **cartes**
  (« Nos prestations ») ; chaque carte a son icône, choisie d’après son titre ;
- une partie avec des lignes numérotées `1. TITRE` devient une **démarche en étapes** ;
- une partie faite de lignes courtes sans point final, suivies chacune d’un paragraphe, devient une liste
  d’**atouts** (« Pourquoi nous faire confiance ? ») ;
- toute autre partie est un **texte** ; sa dernière phrase, si elle est courte, est mise en valeur.

Une partie ajoutée au document apparaît sur le site, avec son lien dans le menu. La première ligne du document
(« PROPOSITION DE CONTENU… ») est ignorée quand elle est suivie directement du titre de l’accueil.

## Mettre à jour à la main, essayer

    pip install -r tools/requirements.txt -r source/requirements.txt
    python3 tools/maj_google.py              # lit Google (ou --exemples pour les fichiers d’exemple)
    python3 source/build.py                  # assemble le site

Sur GitHub, onglet Actions → « Mise à jour depuis Google » → **Run workflow** lance la mise à jour sans attendre.
Si une source ne peut pas être lue (partage oublié, lien faux), le site garde la version précédente et GitHub
envoie un e-mail d’échec ; le détail est à l’étape « Lire Google ».
GitHub met en pause les robots d’un dépôt resté 60 jours sans changement : il prévient par e-mail, et le bouton
« Enable workflow » de l’onglet Actions les relance.

## Publier sur GitHub Pages

1. Créer le dépôt public **`NOM-DU-COMPTE.github.io`** sur le compte GitHub de l’entreprise et y envoyer ces fichiers.
2. Settings → Pages → Build and deployment : « Deploy from a branch », branche `main`, dossier `/ (root)`.
3. Mettre l’adresse du site dans `source/reglages.json`, champ `"site"` (ex. `https://NOM-DU-COMPTE.github.io/`) :
   elle sert aux moteurs de recherche (`sitemap.xml`) et aux aperçus de lien.

Un nom de domaine (ex. `ni-isoplaq.fr`) peut ensuite remplacer cette adresse : Settings → Pages → Custom domain.

## Logo et icônes

Les icônes de l’application reprennent le toit du logo sur fond bleu nuit. Pour utiliser le vrai logo, déposer
`source/assets/logo.png` (fond transparent ou blanc) puis assembler le site : les icônes sont refaites à partir de lui.

## Formulaire et données personnelles

Le formulaire « Parlons de votre projet » n’envoie rien au site : il prépare un e-mail adressé à l’entreprise
(ligne « E-mail » du Sheet), que le visiteur envoie lui-même depuis sa messagerie. Le visiteur donne obligatoirement
son nom, son téléphone, son adresse e-mail, le code postal et la commune des travaux, et quelques mots sur son projet.
Ce qu’il a tapé reste dans son navigateur tant qu’il n’a pas envoyé. Le site ne dépose aucun cookie.

Le code postal tapé est envoyé au service public [geo.api.gouv.fr](https://geo.api.gouv.fr) pour proposer les
communes qui le portent. Si ce service ne répond pas (pas de réseau, panne), la commune se tape à la main.

## Statistiques (facultatif)

Les visites peuvent être comptées avec [GoatCounter](https://www.goatcounter.com),
sans cookie : mettre le code du site dans `source/reglages.json`, champ `"goatcounter"`. Les appels et les demandes
sont comptés à part (`appel/…`, `demande/…`).
