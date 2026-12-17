# Site de Ni Isoplaq · Plâtrerie · Isolation · Rénovation

Site internet d’une seule page, publié avec GitHub Pages, qui s’installe aussi comme une application
sur Android et iPhone. Son contenu vient de trois documents Google, relus toutes les heures par un robot :

| Source Google | Ce qu’elle remplit sur le site |
|---|---|
| **Google Doc** « Textes du site » | tous les textes : accueil, présentation, prestations, atouts, démarche |
| **Google Sheet**, onglet « Infos » | nom, slogan, téléphone, e-mail, adresse, zone, horaires, mentions légales |
| **Agenda Google** | le bloc « À noter » (salons, rendez-vous publics) et le bandeau jaune des fermetures |
| **Dossier Google Drive** « Photos de référence » | la rubrique « Nos réalisations » (photos des chantiers, avant / après) |

## Contenu du dépôt

- `index.html`, `chantier.html`, `manifest.webmanifest`, `sw.js`, `icons/`, `robots.txt` : le site, l’espace
  chantier et l’application, **produits par `source/build.py`** ; ne pas les modifier à la main.
- `data/contenu.json`, `data/infos.json`, `data/agenda.json`, `data/realisations.json` : ce que le robot a lu chez Google.
- `realisations/` : les photos des chantiers, allégées par le robot ; ne pas les modifier à la main.
- `vendor/pdfjs/` : PDF.js (Mozilla, licence Apache 2.0), pour afficher les devis dans la page.
- `tools/maj_google.py` : le robot qui lit le Doc, le Sheet et l’agenda.
- `tools/apps-script/Code.gs` : le programme Google de l’entreprise : il reçoit les demandes du formulaire et leurs
  documents, et donne au robot les photos du dossier « Photos de référence ».
- `.github/workflows/maj-google.yml` : lance le robot toutes les heures, réassemble le site et l’enregistre s’il a changé.
- `source/template.html` : la mise en page (styles, maison dessinée, formulaire, installation de l’application).
- `source/chantier.html` : la page de l’espace chantier (réunions de chantier, réception des travaux, levée des réserves,
  factures), réservée à l’entreprise.
- `source/build.py` : assemble le site ; la version et sa date (`VERSION`, `DATE`) s’affichent en pied de page.
- `source/reglages.json` : les liens des documents Google, l’adresse du site, l’adresse du programme Google
  (`"programme_google"`), les statistiques.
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
   | Adresse | 3 rue Joachim du Bellay, 31100 Toulouse |
   | Zone d’intervention | … |
   | Horaires | … |
   | Raison sociale | NI ISOPLAQ |
   | Forme juridique | Société par actions simplifiée à associé unique (SASU), au capital de 3 000 € |
   | Immatriculation | 818 817 843 R.C.S. Toulouse |
   | TVA intracommunautaire | FR30 818 817 843 |
   | SIRET, Assurance décennale, Médiateur de la consommation | … (mentions légales) |
   | Directeur de la publication | Aissam Nihou, président |

   Une valeur vide n’est pas affichée (les mentions légales vides affichent « À compléter » ; le SIRET n’est montré que
   s’il est donné, le numéro RCS suffisant). Lien dans `"sheet"`. Tant que le Sheet n’est pas relié, ces informations
   sont dans `data/infos.json` (le modèle de l’onglet est dans `source/exemples/infos.csv`).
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

Le visiteur donne obligatoirement son nom, son téléphone, son adresse e-mail, le code postal et la commune des
travaux, et quelques mots sur son projet. Il peut ajouter des **documents** (photos, plans, devis, diagnostics),
une ligne par document : ce que le document représente, puis le fichier (bouton « + Ajouter un document »,
10 documents et 20 Mo au plus ; les grandes photos sont allégées dans le navigateur avant l’envoi).
Ce qu’il a tapé reste dans son navigateur tant qu’il n’a pas envoyé. Le site ne dépose aucun cookie.

Chaque demande reçoit une **référence unique**, de la forme `NI-261210-K7QM` (date de la demande, puis 4 signes
tirés au hasard, sans 0, O, 1, I ni L pour qu’elle se dicte au téléphone sans erreur). C’est la clé de tous les
échanges qui suivent avec le client : elle s’affiche au client quand il envoie sa demande, ouvre l’objet de
l’e-mail reçu (on la retrouve donc avec la recherche de Gmail) et, en envoi direct, elle est la première colonne
du tableau des demandes, le début du nom du dossier Drive et figure dans l’accusé de réception envoyé au client.
Elle reste la même tant que la demande n’est pas envoyée (même si le visiteur recharge la page) ; « Faire une
autre demande » en crée une nouvelle.

Deux façons d’envoyer, selon `source/reglages.json`, champ `"programme_google"` :

- **vide** : le bouton « Envoyer par e-mail » ouvre la messagerie du visiteur avec sa demande, adressée à l’entreprise
  (ligne « E-mail » du Sheet), et la liste de ses documents ; il les joint lui-même avant d’envoyer ;
- **adresse d’un programme Google** (voir ci-dessous) : le bouton « Envoyer ma demande » envoie tout directement,
  documents compris ; l’entreprise reçoit un e-mail avec les pièces jointes. Si l’envoi échoue, le visiteur peut
  encore passer par sa messagerie.

Le code postal tapé est envoyé au service public [geo.api.gouv.fr](https://geo.api.gouv.fr) pour proposer les
communes qui le portent. Si ce service ne répond pas (pas de réseau, panne), la commune se tape à la main.

## Le programme Google : demandes, documents et photos des réalisations

Le programme `tools/apps-script/Code.gs` reçoit les demandes du site dans le compte Google de l’entreprise.
Pour chaque demande, il :

- range les documents dans un dossier Google Drive « Demandes du site » › `référence - nom - commune` ;
- ajoute une ligne au tableau « Demandes du site » : référence, date, **statut** (liste à choisir : nouvelle demande,
  client contacté, visite prévue, devis envoyé, devis accepté, travaux en cours, terminé, sans suite), puis la demande ;
- envoie un e-mail à ni.isoplaq@gmail.com, référence en tête de l’objet, documents joints (au-delà de 15 Mo,
  l’e-mail donne leurs liens Drive). Répondre à cet e-mail répond directement au client ;
- envoie au client un accusé de réception avec sa référence ; il peut y répondre pour envoyer d’autres documents.
  (Pour ne pas l’envoyer : `ACCUSE_RECEPTION = false` en haut du programme.)

Une demande renvoyée deux fois, après une coupure de réseau, n’est enregistrée qu’une fois.

À faire une seule fois, **connecté avec le compte ni.isoplaq@gmail.com** :

1. Ouvrir [script.google.com](https://script.google.com) › **Nouveau projet**. Le renommer « Demandes du site ».
2. Remplacer tout le contenu de `Code.gs` par celui de `tools/apps-script/Code.gs`, puis **Enregistrer**.
3. Choisir la fonction `installer` dans la liste en haut, puis **Exécuter**. Google demande l’autorisation :
   **Examiner les autorisations** › choisir le compte › **Paramètres avancés** › **Accéder à Demandes du site
   (non sécurisé)** › **Autoriser**. (« Non sécurisé » veut seulement dire que Google n’a pas relu ce petit
   programme personnel.) Le programme demande à lire et ranger les fichiers Drive, remplir le tableau, envoyer des
   e-mails, lire les Google Docs (les textes des réalisations), lire et classer les e-mails de Gmail (les libellés
   par demande), lancer des tâches automatiques et se connecter à un
   service externe (le téléchargement de pdf-lib, pour le tampon des devis signés). Il crée le dossier « Photos de référence » s’il
   n’existe pas encore. Un e-mail « la réception des demandes est prête » arrive dans la boîte.
4. **Déployer** › **Nouveau déploiement** › roue dentée › **Application Web** :
   *Exécuter en tant que* **Moi**, *Qui peut accéder* **Tout le monde** › **Déployer**.
5. Copier l’**URL de l’application Web** (elle se termine par `/exec`) et la mettre dans `source/reglages.json`,
   champ `"programme_google"`. Le site se réassemble tout seul : le formulaire passe à l’envoi direct, et la rubrique
   « Nos réalisations » se remplit avec les photos du dossier « Photos de référence ».

Pour mettre à jour le programme : recopier `tools/apps-script/Code.gs` dans le projet et enregistrer, relancer
`installer` (il retrouve le dossier et le tableau existants, et met en place les tâches automatiques), puis
**Déployer** › **Gérer les déploiements** › crayon › *Version* **Nouvelle version** › **Déployer** ; l’adresse `/exec`
ne change pas.

### Gmail : un libellé par demande

Dans la boîte ni.isoplaq@gmail.com, chaque demande a son **libellé**, au même nom que son dossier Drive, rangé sous un
libellé **« Demandes du site »** : « Demandes du site › NI-261210-K7QM - Jean Dupont - Balma ». **Chaque minute**
(tâche « nouveauxEmails »), le programme classe les e-mails qui viennent d’arriver ou de partir, et crée le libellé
d’une nouvelle demande dès son premier e-mail :

- ceux qui citent la **référence** de la demande, dans l’objet ou le texte : les e-mails du site (nouvelle demande,
  accusé de réception, devis, codes, procès-verbaux, comptes rendus, factures), les réponses, un artisan qui la cite ;
- ceux **échangés avec l’adresse e-mail du client**, même sans référence ; un client qui a fait plusieurs demandes
  avec la même adresse : la plus récente.

Comme dans un dossier, un e-mail rangé **quitte la boîte de réception** : on le retrouve dans son libellé. Une réponse
du client ramène la conversation dans la boîte de réception, et elle est rangée de nouveau dans la minute (le libellé
passe en rouge, voir plus bas). Les e-mails qui ne concernent aucune demande restent dans la boîte de réception. Un
e-mail n’en sort jamais sans son libellé. Pour garder aussi les e-mails rangés dans la boîte de réception :
`ARCHIVER_RANGES = false`.

Une minute sans nouvel e-mail ne coûte qu’une recherche dans Gmail (moins d’une seconde), bien en dessous de ce que
Google permet chaque jour. Toutes les 10 minutes (avec la tâche « prevenirDevis »), un passage complet reprend la
dernière demi-heure, au cas où un e-mail aurait été manqué, et range les e-mails reçus ou envoyés avant la mise en
place : demande par demande, deux minutes à chaque passage, chaque demande reprenant là où elle s’était arrêtée. Un
ancien e-mail resté sans libellé (sorti de la corbeille après coup, par exemple) : lancer **`reclasserEmails`** depuis
l’éditeur, et tous les anciens e-mails sont repassés, au fil des passages suivants. Le
libellé garde le nom du dossier au moment de sa création : un dossier renommé ensuite garde son ancien libellé (le
renommer à la main dans Gmail, au besoin). Une demande d’essai faite avec l’adresse de l’entreprise n’est classée que
par sa référence. Pour arrêter le classement : `CLASSER_GMAIL = false` en haut de la partie Gmail du programme (la
tâche de chaque minute s’enlève alors d’elle-même).

**Les nouveautés en rouge.** Un libellé est **rouge** tant qu’il contient au moins un e-mail **non lu**, et le libellé
« Demandes du site » aussi, pour le voir même quand il est replié. C’est vérifié chaque minute : un nouvel e-mail le
fait passer en rouge ; une fois tout ouvert, il reprend sa couleur normale. Un e-mail remis à la main en « Non lu »
(comme pense-bête) le fait repasser en rouge. Un e-mail déjà lu sur le téléphone avant d’être rangé ne colore rien.
Les e-mails que le site envoie à l’entreprise (nouvelle demande, devis accepté, rétractation…) partent de la boîte
elle-même et Gmail les marque comme lus : à leur arrivée, ils sont remis en « non lu ». Les couleurs passent par le
**service avancé Gmail** : dans l’éditeur du programme, à gauche, **Services** › **+** › **Gmail API** › **Ajouter**
(sans lui, le classement marche, sans couleurs). Pour ne plus colorer : `COLORER_LIBELLES = false`.

À la mise à jour qui l’ajoute, Google doit autoriser l’accès à Gmail **avant** le prochain passage de la tâche : juste
après avoir enregistré le programme, choisir la fonction **`classerEmails`** dans la liste, **Exécuter**, puis
**Autoriser** (comme à l’installation) ; elle met en place la tâche de chaque minute, crée tout de suite les libellés
et commence le rangement. Si Google bloque l’autorisation (« Cette appli est bloquée »), le faire dans une fenêtre de
navigation privée, connecté **seulement** avec ni.isoplaq@gmail.com, et cocher **Tout sélectionner** sur l’écran des
accès.

## Devis : le client le retrouve dans « Mon projet »

Chaque demande a son dossier dans Google Drive, « Demandes du site » › `NI-… - Nom - Commune` (lien dans l’e-mail
reçu et dans la colonne « Dossier » du tableau). **Pour donner un devis au client : le déposer dans ce dossier, avec
un nom qui commence par « Devis »** (`Devis NI-261210-K7QM.pdf`). PDF de préférence ; un Google Doc ou un Google Sheet
est changé en PDF ; une photo s’affiche aussi. Pour une nouvelle version, déposer un autre fichier « Devis… » : le
plus récent est montré en premier, les autres restent dans « Versions précédentes ».

Sur le site, rubrique « Mon projet » du menu, qui mène à « Parlons de votre projet » (le formulaire) ; « Contact » mène au cadre « Nous joindre » :

- le navigateur qui a envoyé la demande garde sa référence et son adresse e-mail ; quand un devis existe, un
  **bouton jaune « Voir mon devis »** apparaît (et une pastille jaune sur « Mon projet », dans le menu et sur le bouton du bas de l’écran du téléphone) ;
  sans devis, la demande s’affiche avec « votre devis apparaîtra ici dès qu’il sera prêt » ;
- depuis un autre appareil : « Vous avez déjà fait une demande ? Retrouvez votre devis », avec la référence et
  l’adresse e-mail de la demande. Le lien de l’accusé de réception (`…/?ref=NI-…#contact`) remplit la référence ;
- le devis s’ouvre dans une page que l’on ferme d’une croix (ou Échap) : chaque page du PDF s’affiche (avec
  [PDF.js](https://github.com/mozilla/pdf.js), rangé dans `vendor/pdfjs/`), **Télécharger**, ou **Recevoir par
  e-mail**, toujours à l’adresse de la demande, jamais à une autre (5 envois par heure au plus).

**Le client est aussi prévenu par e-mail** : 5 à 15 minutes après le dépôt, il reçoit « Votre devis est prêt », le
devis en pièce jointe et le lien vers « Mon projet » (« nouvelle version de votre devis » pour un devis suivant), et le
statut de la demande passe à « Devis envoyé » dans le tableau. **Le tableau garde aussi le lien du devis** : la
colonne « Devis » (ajoutée au bout du tableau par `installer`, ou au premier devis) reçoit le nom du fichier et sa date
d’envoi, « Devis cuisine.pdf · envoyé au client le 11/12/2026 à 14h32 » ; un clic ouvre le devis (pour un devis
suivant, la case montre la dernière version). Les 5 premières minutes laissent le temps de corriger
une erreur (mauvais fichier, mauvais dossier). **Un brouillon ne doit donc pas s’appeler « Devis… »** : nommez-le
autrement (« Brouillon … ») et renommez-le quand il est prêt. Ce sont les tâches automatiques du programme Google
(« prevenirDevis », toutes les 10 minutes, mise en place par `installer`) ; pour ne plus prévenir les clients :
`ALERTE_DEVIS = false` en haut du programme (la colonne « Devis » reçoit encore le lien, « déposé le … »). Les e-mails envoyés restent dans « Messages envoyés » de Gmail.

**Les remarques du client** : sous le devis affiché, une zone « Une remarque, une question sur ce devis ? » (le bouton
« Faire une remarque » y mène). Le client écrit et envoie ; alors :

- Ni Isoplaq reçoit un e-mail « NI-… · Remarques de … sur son devis », avec le texte, le nom du devis concerné et le
  lien du dossier. **Répondre à cet e-mail répond au client** ;
- dans le tableau, la colonne « Remarques » reçoit le texte, daté (les remarques suivantes s’ajoutent dessous), et le
  statut passe à « Remarques du client » ;
- sur le site, « Mon projet » montre au client que ses remarques sont bien reçues.

Si les remarques changent le devis : déposez la nouvelle version dans le même dossier, avec un nom qui commence par
« Devis » (« Devis cuisine v2.pdf »). Le client la reçoit par e-mail (« nouvelle version de votre devis »), elle
s’affiche en premier dans « Mon projet » (les autres dans « Versions précédentes ») et le statut revient à « Devis
envoyé ». 5 envois de remarques par heure au plus pour une demande, 3 000 caractères chacun.

### Acceptation du devis en ligne, et rétractation

Sous la **dernière version** du devis, le client trouve « Accepter ce devis » (aussi un bouton en bas de la page) :

1. il coche « J’ai lu ce devis et je l’accepte : bon pour accord », écrit ses nom et prénom, son téléphone et son
   adresse postale (pré-remplis avec ceux de la demande, sauf la rue), et peut demander que les travaux commencent
   avant la fin du délai de rétractation ;
2. il reçoit un **code à 6 chiffres** à l’adresse e-mail de sa demande (valable 15 minutes, 5 essais, 5 codes par
   heure au plus) et le saisit : c’est la preuve que c’est bien lui.

Le programme Google, alors :

- range dans le dossier de la demande une **copie exacte** du devis présenté (« Accepté (copie exacte) - Devis… ») et
  un **« Certificat d’acceptation »** en PDF : document accepté et son **empreinte SHA-256** (la moindre modification
  du document donnerait une autre empreinte), nom, téléphone et adresse saisis, adresse e-mail vérifiée par le code,
  date et heure, choix sur le début des travaux, fin du délai de rétractation, navigateur du client ;
- passe le statut à « Devis accepté » et remplit la colonne « Acceptation » (date, fin du délai, lien du certificat) ;
- environ une minute après (tâche « preparerDocuments »), établit le **devis signé** (« Accepté - Devis… ») : sur sa
  dernière page, en bas à droite, un **tampon « BON POUR ACCORD »** (date et heure de l’acceptation, nom et prénom,
  e-mail, téléphone, adresse postale et, à la fin, la date limite de rétractation), et une page **« Acceptation du
  devis »** ajoutée à la fin (mêmes informations, droit de rétractation et façon de l’exercer, empreinte du devis
  présenté) ;
- envoie le devis signé et le certificat **par e-mail au client** (avec l’information sur la rétractation et le
  formulaire de rétractation, pré-rempli avec son nom et son adresse) **et à Ni Isoplaq**.

Le tampon est fait avec [pdf-lib](https://pdf-lib.js.org) (bibliothèque libre, licence MIT), téléchargée à chaque fois
et exécutée seulement si son empreinte est la bonne (`PDFLIB_SHA256`). Un devis en PDF, ou en photo (JPEG, PNG), reçoit
le tampon ; un devis dans un autre format (Word…), un PDF protégé par mot de passe, ou pdf-lib indisponible deux fois
de suite (nouvel essai 10 minutes plus tard, avec « prevenirDevis ») : le devis est envoyé tel qu’il a été présenté, et
l’e-mail à Ni Isoplaq le signale. Pour que le tampon ne cache rien, laisser un peu de place en bas à droite de la
dernière page du devis (par exemple la case « Bon pour accord » habituelle).

Dans « Mon projet », le client voit « Devis accepté le … », son **devis signé**, son **certificat** et le bouton
**« Me rétracter »**, affiché jusqu’au dernier jour du délai inclus, puis retiré. Le délai : 14 jours, le jour de
l’acceptation ne compte pas, prolongé au premier jour ouvrable s’il finit un samedi, un dimanche ou un jour férié
(article L221-19 du Code de la consommation) ; le programme Google le vérifie aussi. Une rétractation range un
« Rétractation - … » en PDF (accusé de réception) dans le dossier, l’envoie au client et à Ni Isoplaq, et passe le
statut à « Rétractation ». Elle ne demande pas de code : se rétracter doit rester simple, et l’e-mail d’accusé de
réception prévient le client tout de suite.

À faire et à vérifier :

- le devis lui-même doit porter les mentions obligatoires (SIRET, assurance décennale : assureur et zone couverte,
  détail et prix HT/TTC, TVA, durée de validité, conditions de paiement, médiateur de la consommation) et l’information
  sur le droit de rétractation ;
- c’est une **signature électronique simple** (articles 1366 et 1367 du Code civil) : en cas de litige, la copie
  figée, le certificat et les e-mails servent de preuve. Faire relire le texte d’acceptation et les conditions par un
  professionnel du droit (CAPEB, FFB, avocat).

Le programme Google ne montre un devis qu’avec la référence **et** l’adresse e-mail de la demande ; après 10 essais
manqués sur une référence, elle est bloquée une heure.

## Espace chantier : réunions de chantier, réception des travaux, levée des réserves, procès-verbaux, factures

Une page réservée à l’entreprise, à ouvrir sur le téléphone : **https://ni-isoplaq.github.io/chantier.html**
(elle n’est pas dans le menu du site pour les visiteurs, et les moteurs de recherche ne la lisent pas). Sur un
appareil où le code d’accès a été saisi, avec « Rester connecté », le menu du site affiche « Chantier » (en jaune),
qui y mène ; « Se déconnecter » le retire. Sur iPhone, l’application installée garde sa propre mémoire, séparée de
Safari : « Chantier » apparaît là où le code a été saisi. Pour saisir le code dans l’application (qui n’a pas de barre
d’adresse) : toucher **5 fois de suite le logo**, en haut à gauche, ouvre l’espace chantier. Elle demande le **code d’accès**
envoyé par e-mail à l’entreprise quand on lance `installer` (« Espace chantier »). « Rester connecté » le garde sur
le téléphone. Pour changer de code (téléphone perdu, code transmis par erreur) : dans l’éditeur Apps Script, lancer
`nouvelleCleChantier` : le nouveau code arrive par e-mail, l’ancien ne marche plus. Le code n’est écrit nulle part
dans le site ni dans ce dépôt (il est dans les propriétés du programme Google). Après 100 essais manqués en une heure,
l’espace est fermé une heure.

Sur le chantier, avec le client :

1. choisir le projet (liste « En cours » : devis accepté, réunions de chantier, réception à faire ou réserves à lever ;
   « Tous » pour les autres, un devis signé sur papier ou un chantier terminé par exemple) ;
2. **Réception des travaux** : date, représentant de l’entreprise (gardé pour la fois suivante), adresse du chantier
   (celle de l’acceptation du devis) ;
3. **Ajouter une réserve** pour chaque défaut : la pièce, ce qui doit être repris, des **photos** (« Prendre une
   photo » ouvre l’appareil photo ; les photos sont réduites sur le téléphone avant l’envoi) et des **documents PDF** ;
   puis la **date limite de levée des réserves** (30 jours proposés). Sans réserve, c’est une réception sans réserves.
   Tout s’enregistre seul ; sans réseau, la saisie reste sur le téléphone et part au retour de la connexion ;
4. **Faire signer le procès-verbal au client** : le client relit le résumé sur le téléphone, coche la déclaration
   (« J’ai visité les travaux avec l’entreprise et je les accepte, avec les réserves ci-dessus / sans réserves »),
   indique ses nom et prénom, reçoit un **code à 6 chiffres** à l’adresse e-mail de sa demande et le saisit.
   Une réception modifiée après l’envoi du code demande un nouveau code.

Le programme Google, alors : statut « Réception avec réserves » (ou « Terminé » sans réserves), colonne « Réception »
du tableau ; une minute après (tâche « preparerDocuments »), le **« PV de réception - référence.pdf »** : parties,
travaux, réception prononcée contradictoirement (article 1792-6 du Code civil), réserves numérotées **avec leurs
photos**, date limite de levée, dates de fin des garanties (parfait achèvement 1 an, bon fonctionnement 2 ans,
décennale 10 ans), signatures (nom, date, adresse e-mail vérifiée par le code), empreinte SHA-256 du contenu signé. Il
est rangé dans le dossier de la demande (photos et documents dans son sous-dossier « Chantier ») et envoyé **par
e-mail au client et à Ni Isoplaq**. Le client le retrouve dans « Mon projet » (« Travaux réceptionnés le … », bouton
« Procès-verbal de réception »). Si pdf-lib est indisponible deux fois, le procès-verbal est établi sans les photos.

### La visite de levée des réserves

Sur un chantier réceptionné avec réserves, chaque réserve est « À lever » ou « Levée ». Une fois les travaux de
reprise faits, à la visite avec le client :

1. dans « Levée des réserves », sous la réception : date de la visite, représentant de l’entreprise ;
2. pour chaque réserve reprise, cocher **« Travaux de reprise faits »**, décrire les **travaux réalisés** et ajouter
   des **photos après travaux** (ou des PDF). Tout s’enregistre seul, comme pour la réception, même sans réseau ;
3. **Faire valider la levée par le client** : pour chaque réserve, le client voit la description, les photos de la
   réception et celles d’après travaux, et répond **« Je valide la levée »** ou **« Je ne valide pas »** (il dit
   alors pourquoi). Il coche la déclaration, indique ses nom et prénom et saisit le **code à 6 chiffres** reçu par
   e-mail. Pour changer une réponse après l’envoi du code : « Modifier les réponses », puis un nouveau code.

Une réserve validée passe « Levée » ; une réserve non validée reste à lever, avec la remarque du client, pour une
visite suivante (autant de visites que nécessaire). Chaque visite donne un **« PV de levée des réserves - référence -
visite n.pdf »** : les réserves présentées avec leurs photos avant / après, la réponse du client, le bilan (ce qui
reste à lever), le rappel des garanties (elles courent toujours depuis la réception), les signatures et l’empreinte
SHA-256. Il est rangé dans le dossier de la demande et envoyé par e-mail au client et à Ni Isoplaq ; le client le
retrouve dans « Mon projet » (« PV de levée des réserves »). Quand toutes les réserves sont levées, le statut passe à
« Terminé » et « Mon projet » annonce que les travaux sont terminés.

**Rappels** (avec « prevenirDevis », toutes les 10 minutes) : un e-mail à Ni Isoplaq 3 jours avant la date limite de
levée s’il reste des réserves, et un autre le lendemain de cette date si elles ne sont toujours pas levées, avec le
lien vers le chantier.

À vérifier : l’assurance décennale imprimée sur les procès-verbaux est celle de `ASSURANCE_DECENNALE`, en haut de
`Code.gs` (QBE, contrat CUBE n° 0085269/19297, attestation valable jusqu’au 31/12/2026) : la mettre à jour à chaque
nouvelle attestation, ainsi que la ligne « Assurance décennale » des mentions légales (`data/infos.json`, ou l’onglet
« Infos » du Sheet une fois relié). Faire relire les procès-verbaux par un professionnel (CAPEB, FFB, avocat).

### Les réunions de chantier et leurs comptes rendus

Pendant les travaux, sur la page du projet, la carte **« Réunions de chantier »** : le nombre de réunions, la
prochaine, les **points encore à faire** (avec qui doit les faire et pour quand), et le bouton **« Nouvelle réunion de
chantier »** (« Reprendre la réunion en cours » si une saisie n’est pas finie). La réunion a sa propre page
(adresse `chantier.html#référence/reunion`) :

1. date, représentant de l’entreprise, présents (repris de la réunion précédente), adresse du chantier, **avancement
   des travaux** ;
2. **points à faire des réunions précédentes** : cocher « Fait » ceux qui sont faits, avec un commentaire si besoin
   (« Plan reçu, il manque la hauteur des suspensions ») ; un point non coché reste à faire ;
3. **Ajouter un point** pour chaque sujet vu : la pièce ou le sujet, ce qui a été vu ou décidé, des **photos** et des
   **PDF** (plans, fiches techniques), et, s’il y a quelque chose à faire, **« À faire par »** (l’entreprise, le
   client, un autre artisan) et **« Pour le »** ;
4. la date de la **prochaine réunion** (facultatif) ;
5. **Envoyer le compte rendu** (le téléphone demande confirmation : une fois envoyé, il ne se modifie plus).
   « Supprimer cette réunion » efface une saisie commencée (les photos restent dans le dossier Drive).

Tout s’enregistre seul, même sans réseau, comme pour la réception. Le programme Google, alors : statut « Travaux en
cours » (s’il en était encore au devis), colonne **« Chantier »** du tableau (nombre de réunions, dernière, prochaine,
lien vers le dernier compte rendu), et une minute après, le **« Compte rendu de chantier - référence - réunion n.pdf »** :
les parties, l’avancement, le suivi des points précédents (FAIT / EN COURS, avec le commentaire), les points de la
réunion avec leurs photos et « À faire par … pour le … », la prochaine réunion. Il est rangé dans le dossier de la
demande et envoyé **par e-mail au client et à Ni Isoplaq** (l’e-mail au client liste ce qui est à faire) ; une demande
sans adresse e-mail : il n’est envoyé qu’à Ni Isoplaq, qui le transmet. Pas de signature : le client répond à
l’e-mail s’il a une remarque. Il retrouve les comptes rendus dans « Mon projet » (« Travaux en cours : 2 réunions de
chantier… », « Comptes rendus de chantier : Réunion n° 2 du … »).

### Le journal du chantier

Sur la page du projet, juste sous la carte « Réunions de chantier » (avant la réception et les factures), **un bloc par événement**, le plus récent en haut (et ouvert) : chaque réunion de chantier
(présents, avancement, suivi des points, points avec photos et état « À faire », « En retard » ou « Fait · réunion n° … »,
prochaine réunion, compte rendu en PDF), la réception (signature, réserves, procès-verbal), chaque visite de levée des
réserves (pour chaque réserve : travaux réalisés, photos après travaux, levée validée ou non et la remarque du client,
procès-verbal de levée), chaque facture envoyée. Toucher un bloc le déplie ou le replie ; ses photos arrivent quand
on l’ouvre.

### Les factures

Les factures se font à part (logiciel de facturation, Google Docs…) et s’enregistrent **à la main dans le dossier
Drive de la demande**, avec un nom qui commence par **« Facture »** (« Facture 2027-012 acompte.pdf »), comme les devis
commencent par « Devis ». Sont proposés : les PDF, les Google Docs et les Google Sheets (envoyés en PDF) ; un fichier
Word ou Excel est signalé « à enregistrer en PDF ». Une seule facture pour le projet, ou plusieurs au fil des travaux
(acompte, situation, solde) : chacune s’envoie quand on veut, de deux façons.

- **Une facture seule** : sur la page du projet, carte **« Factures »**, cocher **« Envoyer une facture au client »**,
  choisir la facture (**la plus récente est proposée d’office**), puis **« Envoyer la facture »** (le téléphone demande
  confirmation, et prévient si elle a déjà été envoyée).
- **Avec un compte rendu ou un procès-verbal** : cocher **« Joindre une facture »** dans la réunion de chantier, la
  réception ou la visite de levée des réserves, et choisir la facture (la plus récente d’office). Elle part, en pièce
  jointe, avec l’e-mail du compte rendu ou du procès-verbal ; le client voit, au moment de signer, qu’elle sera envoyée
  avec. Une facture n’est jamais signée par le client : elle ne change pas le contenu signé.

Une facture déposée pendant que la page est ouverte : « Actualiser la liste ». Le programme Google, à l’envoi : une
**copie en PDF** de la facture, exactement celle envoyée, dans le sous-dossier **« Factures envoyées »** du dossier de
la demande (avec son empreinte SHA-256 dans sa description) ; l’e-mail au client (« Veuillez trouver ci-joint notre
facture… ») et la copie à Ni Isoplaq ; la colonne **« Factures »** du tableau (combien, la dernière, lien vers sa
copie). Le statut ne change pas. Le client retrouve ses factures dans « Mon projet » (« Vos factures : … », la plus
récente d’abord ; une facture envoyée deux fois, corrigée par exemple, n’y figure qu’une fois, dans sa dernière
version). Sur la page du projet, la carte « Factures » liste celles envoyées (date, avec quel document) et le journal
du chantier en garde la trace.

## Nos réalisations : le dossier « Photos de référence »

La rubrique « Nos réalisations » montre les photos du dossier Google Drive **« Photos de référence »** du compte
ni.isoplaq@gmail.com. Le programme Google (ci-dessus) le trouve par son nom : il n’a pas besoin d’être partagé, et
seules les photos de ce dossier sont lisibles par le site. Le robot les relit toutes les heures.

- **Un sous-dossier par chantier**, nommé `Titre - Commune - mois année`, par exemple
  `Isolation des combles - Balma - mars 2026` (la commune et la date sont facultatives ; sans date, c’est celle où les
  photos ont été prises, si l’appareil l’a enregistrée ; une photo reçue par message l’a souvent perdue, et le chantier
  s’affiche alors sans date). Les chantiers datés s’affichent en premier, du plus récent au plus ancien, puis ceux
  sans date, les derniers déposés dans le dossier en premier.
- **Les photos** du sous-dossier, dans l’ordre de leur nom (`01 …`, `02 …` pour choisir l’ordre) ; la première sert
  de couverture. JPEG, PNG ou HEIC (iPhone). 12 photos au plus par chantier, 30 chantiers au plus.
- **Avant / après** : une photo dont le nom commence par `avant` (`Avant.jpg`) est comparée, avec un curseur à faire
  glisser, à la première photo du chantier.
- **Le texte** : un Google Doc posé dans le sous-dossier (n’importe quel nom), ou la description du sous-dossier.
- La prestation (isolation, cloisons, faux plafond…) est reconnue aux mots du titre et du texte.
- Une photo posée directement dans « Photos de référence », hors sous-dossier, est une réalisation à elle seule,
  titrée d’après son nom.
- Pour retirer une photo ou un chantier du site : le retirer du dossier.

Le robot tourne chaque photo dans le bon sens, la réduit (1600 et 800 pixels) et retire ses données cachées (lieu GPS,
appareil) avant de la publier. Pensez à ne pas montrer de visages, de plaques ou d’adresses sans l’accord des clients.
Tant que le dossier est vide, la rubrique invite à demander des photos de chantiers proches du projet.

## Statistiques (facultatif)

Les visites peuvent être comptées avec [GoatCounter](https://www.goatcounter.com),
sans cookie : mettre le code du site dans `source/reglages.json`, champ `"goatcounter"`. Les appels et les demandes
sont comptés à part (`appel/…`, `demande/…`).
