/**
 * Ni Isoplaq · programme Google du site : demandes et leurs documents, photos des réalisations.
 *
 * À installer une seule fois, depuis le compte Google de l'entreprise (ni.isoplaq@gmail.com) :
 * la marche à suivre est dans le README du dépôt, partie « Le programme Google : demandes, documents et photos des réalisations ».
 *
 * Chaque demande porte une référence unique, NI-AAMMJJ-XXXX : la clé de tous les échanges qui suivront
 * avec le client (appels, e-mails, devis, chantier). Pour chaque demande envoyée depuis le site, ce programme :
 *   1. range les documents joints dans un dossier Google Drive à part (« Demandes du site » › référence et nom) ;
 *   2. ajoute une ligne à la feuille Google « Demandes du site », la référence en première colonne ;
 *   3. envoie un e-mail à l'entreprise, avec les documents en pièces jointes (ou leurs liens s'ils sont lourds).
 *      Répondre à cet e-mail répond directement au client ;
 *   4. envoie au client un accusé de réception qui lui rappelle sa référence.
 * Une demande renvoyée deux fois (coupure réseau pendant l'envoi) n'est enregistrée qu'une fois.
 *
 * Il donne aussi au robot du site les photos du dossier Google Drive « Photos de référence », pour la rubrique
 * « Nos réalisations » : chaque sous-dossier est un chantier (« Salle de bain - Balma - mars 2026 »), avec ses
 * photos ; une photo dont le nom commence par « avant » sert à la comparaison avant / après ; un Google Doc
 * posé dans le sous-dossier (ou la description du sous-dossier) en donne le texte. Une photo posée directement
 * dans « Photos de référence » est une réalisation à elle seule. Seules les photos de ce dossier sont lisibles.
 *
 * Devis : un fichier dont le nom commence par « Devis », posé dans le dossier Drive d'une demande, apparaît au client
 * sur le site (rubrique « Mon projet », bouton jaune « Voir mon devis »). Le client le voit, le télécharge ou se
 * l'envoie par e-mail, seulement avec la référence ET l'adresse e-mail de sa demande ; l'e-mail part toujours à
 * l'adresse de la demande, jamais à une autre. Quelques minutes après le dépôt d'un devis, le client le reçoit aussi
 * par e-mail (« Votre devis est prêt ») et, dans le tableau, le statut passe à « Devis envoyé » et la colonne
 * « Devis » reçoit le lien du devis avec sa date d'envoi : c'est la tâche « prevenirDevis », lancée toutes les
 * 10 minutes par Google (installer() la met en place).
 *
 * Remarques : sous son devis, le client peut écrire ses remarques et les envoyer. L'entreprise les reçoit par e-mail
 * (répondre répond au client), elles s'ajoutent à la colonne « Remarques » du tableau et le statut passe à
 * « Remarques du client ». Un nouveau devis déposé ensuite est envoyé au client comme « nouvelle version », et le
 * statut revient à « Devis envoyé ».
 *
 * Acceptation : le client accepte la dernière version de son devis sur le site (case « bon pour accord », ses nom,
 * téléphone et adresse postale, et un code à 6 chiffres reçu à l'adresse e-mail de la demande). Le programme garde une
 * copie exacte du devis présenté (« Accepté (copie exacte) - Devis… »), son empreinte SHA-256 et un « Certificat
 * d'acceptation » en PDF dans le dossier de la demande ; le statut passe à « Devis accepté » et la colonne « Acceptation »
 * reçoit le lien du certificat. Une minute plus tard, la tâche « preparerDocuments » établit le devis signé (« Accepté -
 * Devis… ») : un tampon « BON POUR ACCORD » sur sa dernière page (date et heure, nom, e-mail, téléphone, adresse, fin du
 * délai de rétractation) et une page « Acceptation du devis » à la fin. Elle l'envoie par e-mail, avec le certificat, au
 * client et à l'entreprise. Le tampon utilise la bibliothèque libre pdf-lib, téléchargée à chaque fois et vérifiée par son
 * empreinte (PDFLIB_SHA256) : si elle manque, ou si le devis n'est pas un PDF ou une image, le devis est envoyé sans tampon.
 * Rétractation : 14 jours (le jour de l'acceptation ne compte pas, prolongé au premier jour ouvrable
 * s'il finit un samedi, un dimanche ou un jour férié), avec le bouton « Me rétracter » du site : accusé de réception
 * en PDF et par e-mail, statut « Rétractation ».
 *
 * Espace chantier (chantier.html, réservé à l'entreprise, protégé par le code d'accès que installer() envoie par e-mail) :
 * sur le chantier, avec le client, la réception des travaux. Les réserves (pièce, description, photos, documents PDF),
 * la date limite de levée ; le client signe le procès-verbal de réception avec un code reçu par e-mail. Le procès-verbal
 * en PDF (« PV de réception - référence.pdf », avec ou sans réserves, photos comprises) est établi une minute après par
 * la tâche « preparerDocuments », rangé dans le dossier de la demande et envoyé au client et à l'entreprise ; statut
 * « Réception avec réserves » ou « Terminé », colonne « Réception ». Le client le retrouve dans « Mon projet ».
 * Levée des réserves, dans l'espace chantier : l'entreprise marque les réserves reprises (travaux réalisés, photos après
 * travaux) ; le client, avec elle, valide ou non chaque levée et confirme avec un code reçu par e-mail. Chaque visite
 * donne un « PV de levée des réserves » (photos avant et après), envoyé au client et à l'entreprise ; une réserve non
 * validée reste ouverte. Toutes levées : statut « Terminé ». prevenirDevis rappelle à l'entreprise, par e-mail, les
 * réserves encore ouvertes 3 jours avant la date limite de levée, puis le lendemain de cette date.
 * Réunions de chantier : l'entreprise note l'avancement, les points (à faire par qui, pour quand) et le suivi des points
 * des réunions précédentes ; le compte rendu en PDF est envoyé au client et à l'entreprise, colonne « Chantier ».
 * Factures : un fichier dont le nom commence par « Facture » (PDF, Google Docs ou Sheets), posé dans le dossier Drive de la
 * demande, peut être envoyé au client depuis l'espace chantier, seul ou joint à un compte rendu ou à un procès-verbal
 * (la plus récente est proposée d'abord). La copie envoyée, en PDF, est rangée dans le sous-dossier « Factures envoyées » ;
 * le client la retrouve dans « Mon projet » ; colonne « Factures ».
 * Gmail : chaque demande a son libellé, au nom de son dossier Drive, sous « Demandes du site » ; les e-mails qui citent sa
 * référence ou sont échangés avec le client y sont classés chaque minute (tâche nouveauxEmails), avec un passage complet
 * toutes les 10 minutes (classerEmails_, avec prevenirDevis) ; rangé, un e-mail quitte la boîte de réception, comme
 * dans un dossier (ARCHIVER_RANGES). Un libellé est rouge tant qu'il contient un e-mail non lu (service avancé
 * « Gmail » à ajouter dans l'éditeur).
 * Photos et documents des réserves : dossier « Chantier » de la demande ; données : NOM_DONNEES_CHANTIER.
 */

const DESTINATAIRE = "ni.isoplaq@gmail.com";       // qui reçoit les demandes
const NOM = "Ni Isoplaq";
const SITE = "https://ni-isoplaq.github.io/";
const TELEPHONE = "06 13 70 88 12";
const ALERTE_DEVIS = true;                         // false : ne pas écrire au client quand un devis est déposé
const ATTENTE_DEVIS = 5;                           // minutes d'attente après le dépôt, pour corriger une erreur de fichier
const MAX_FICHIERS = 10;
const MAX_TOTAL = 25 * 1024 * 1024;                 // au-delà, la demande est refusée (le site limite déjà à 20 Mo)
const MAX_PIECES_JOINTES = 15 * 1024 * 1024;        // au-delà, l'e-mail donne les liens Drive au lieu des pièces jointes
const ACCUSE_RECEPTION = true;                     // false : ne pas écrire au client
const PREFIXE = "NI";
const SIGNES = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";    // ni 0, O, 1, I, L : une référence se dicte sans erreur
const FORME_REFERENCE = /^NI-\d{6}-[2-9A-HJKMNP-Z]{4}$/;
const STATUTS = ["Nouvelle demande", "Client contacté", "Visite prévue", "Devis envoyé", "Remarques du client", "Devis accepté", "Rétractation", "Travaux en cours", "Réception avec réserves", "Terminé", "Sans suite"];
const ADRESSE = "3 rue Joachim du Bellay, 31100 Toulouse";   // adresse postale : elle figure sur le formulaire de rétractation
const IDENTITE = "NI ISOPLAQ · SASU au capital de 3 000 € · 818 817 843 R.C.S. Toulouse · " + ADRESSE;  // en tête des certificats
// pdf-lib 1.17.1 (licence MIT), pour le tampon du devis signé : rien n'est exécuté si l'empreinte du fichier téléchargé n'est pas celle-ci
const PDFLIB_URLS = ["https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js", "https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js"];
const PDFLIB_SHA256 = "0f9a5cad07941f0826586c94e089d89b918c46e5c17cf2d5a3c6f666e3bc694f";
const MAX_REMARQUE = 3000;
// Assurance décennale, telle qu'elle doit figurer sur le procès-verbal de réception : « Assureur · contrat n° … · zone couverte »
const ASSURANCE_DECENNALE = "QBE Europe SA/NV, Tour CBX, 1 passerelle des Reflets, 92400 Courbevoie (par APRIL Partenaires) · contrat CUBE Entreprises de construction n° 0085269/19297 · travaux réalisés en France métropolitaine et dans les départements d'outre-mer";
const MAX_RESERVES = 60, MAX_FICHIERS_RESERVE = 12, MAX_POINTS = 60;
const NOM_DONNEES_CHANTIER = "Chantier - données du site (ne pas modifier).json";                          // caractères, pour les remarques du client sur son devis
const DOSSIER_PHOTOS = "Photos de référence";      // le dossier Drive des réalisations, trouvé par son nom
const INTERDITS = /\.(exe|bat|cmd|com|scr|msi|vbs|js|jar|apk|ps1|sh)$/i;
const COLONNES = ["Référence", "Date", "Statut", "Nom", "Téléphone", "E-mail", "Code postal", "Commune", "Quand", "Travaux", "Projet", "Documents", "Dossier"];

/* ---------- Installation : à lancer une fois depuis l'éditeur (bouton « Exécuter ») ---------- */
function installer() {
  const reglages = PropertiesService.getScriptProperties();
  let dossier = trouver_(() => DriveApp.getFolderById(reglages.getProperty("DOSSIER")));
  if (!dossier) {
    dossier = DriveApp.createFolder("Demandes du site");
    reglages.setProperty("DOSSIER", dossier.getId());
  }
  let classeur = trouver_(() => SpreadsheetApp.openById(reglages.getProperty("FEUILLE")));
  if (!classeur) {
    classeur = SpreadsheetApp.create("Demandes du site");
    DriveApp.getFileById(classeur.getId()).moveTo(dossier);
    reglages.setProperty("FEUILLE", classeur.getId());
  }
  const photos = dossierPhotos_() || DriveApp.createFolder(DOSSIER_PHOTOS);
  reglages.setProperty("PHOTOS", photos.getId());
  const feuille = classeur.getSheets()[0];
  if (feuille.getLastRow() === 0) {
    feuille.appendRow(COLONNES);
    feuille.getRange(1, 1, 1, COLONNES.length).setFontWeight("bold").setBackground("#0e1d40").setFontColor("#f7c600");
    feuille.setFrozenRows(1);
    feuille.setColumnWidth(1, 140);
    feuille.setColumnWidth(11, 380);
    feuille.setColumnWidth(12, 320);
  }
  colonne_(feuille, "Devis", 300);                 // les colonnes « Devis » et « Remarques », ajoutées aussi
  colonne_(feuille, "Remarques", 420);             // à un tableau déjà commencé
  colonne_(feuille, "Acceptation", 360);
  colonne_(feuille, "Réception", 360);
  const cleChantier = reglages.getProperty("CLE_CHANTIER") || creerCleChantier_();
  // Statut de chaque demande : une liste à choisir, pour suivre le projet
  feuille.getRange("C2:C").setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUTS, true).build());
  // Toutes les 10 minutes : prévenir les clients dont le devis vient d'être déposé
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === "prevenirDevis")) {
    ScriptApp.newTrigger("prevenirDevis").timeBased().everyMinutes(10).create();
  }
  minuteurGmail_();                               // chaque minute : les nouveaux e-mails rangés dans le libellé de leur demande
  MailApp.sendEmail({
    to: DESTINATAIRE,
    name: NOM + " · site",
    subject: "Site " + NOM + " : la réception des demandes est prête",
    body: "Bonjour,\n\nLa réception des demandes du site est installée.\n\n" +
          "Dossier des documents : " + dossier.getUrl() + "\n" +
          "Tableau des demandes : " + classeur.getUrl() + "\n" +
          "Photos des réalisations (« " + DOSSIER_PHOTOS + " ») : " + photos.getUrl() + "\n\n" +
          "Devis : déposez-le dans le dossier de la demande, avec un nom qui commence par « Devis ». " +
          "Le client le reçoit par e-mail quelques minutes plus tard, et le voit sur le site.\n\n" +
          "Espace chantier (réception des travaux, procès-verbal) : " + SITE + "chantier.html\n" +
          "Code d'accès : " + cleChantier + " (à garder pour vous ; pour le changer, lancer nouvelleCleChantier).\n\n" +
          "Dernière étape : Déployer › Nouveau déploiement › Application Web (voir le README)."
  });
  Logger.log("Dossier : " + dossier.getUrl());
  Logger.log("Tableau : " + classeur.getUrl());
  Logger.log("Photos des réalisations : " + photos.getUrl() + " (" + realisations_().realisations.length + " réalisation(s) trouvée(s))");
  Logger.log("Un e-mail de confirmation a été envoyé à " + DESTINATAIRE + ".");
  Logger.log("Prévenir les clients de leur devis : toutes les 10 minutes" + (ALERTE_DEVIS ? "." : " (désactivé : ALERTE_DEVIS = false)."));
  try {
    chargerPdfLib_();
    Logger.log("Tampon « Bon pour accord » des devis acceptés : prêt (pdf-lib téléchargée et vérifiée).");
  } catch (err) {
    Logger.log("Tampon des devis acceptés : " + err.message + ". Les devis acceptés seront envoyés sans tampon.");
  }
}

/* ---------- Lectures du robot du site : la liste des réalisations, puis chaque photo ---------- */
function doGet(e) {
  const quoi = (e && e.parameter && e.parameter.quoi) || "";
  try {
    if (quoi === "realisations") return json_(realisations_());
    if (quoi === "photo") return json_(photo_(String(e.parameter.id || "")));
    return json_({ ok: true, service: "Site " + NOM });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, erreur: String((err && err.message) || err) });
  }
}

function dossierPhotos_() {
  const reglages = PropertiesService.getScriptProperties();
  const connu = trouver_(() => DriveApp.getFolderById(reglages.getProperty("PHOTOS")));
  if (connu && !connu.isTrashed()) return connu;
  const trouves = DriveApp.getFoldersByName(DOSSIER_PHOTOS);
  while (trouves.hasNext()) {
    const d = trouves.next();
    if (!d.isTrashed()) { reglages.setProperty("PHOTOS", d.getId()); return d; }
  }
  return null;
}

function realisations_() {
  const racine = dossierPhotos_();
  if (!racine) return { ok: true, dossier: false, realisations: [] };
  const liste = [];
  const lire = dossier => {
    const photos = [];
    let texte = "";
    const fichiers = dossier.getFiles();
    while (fichiers.hasNext()) {
      const f = fichiers.next();
      if (f.isTrashed()) continue;
      const type = f.getMimeType();
      if (/^image\//.test(type)) {
        photos.push({ id: f.getId(), nom: f.getName(), type: type, taille: f.getSize(),
                      maj: f.getLastUpdated().toISOString(), cree: f.getDateCreated().toISOString(),
                      description: f.getDescription() || "" });
      } else if (type === MimeType.GOOGLE_DOCS && !texte) {
        texte = trouver_(() => DocumentApp.openById(f.getId()).getBody().getText()) || "";
      }
    }
    return { photos: photos, texte: texte };
  };
  const racineLue = lire(racine);
  racineLue.photos.forEach(p => liste.push({ titre: p.nom, description: p.description, photos: [p] }));
  const sousDossiers = racine.getFolders();
  while (sousDossiers.hasNext()) {
    const d = sousDossiers.next();
    if (d.isTrashed()) continue;
    const lu = lire(d);
    if (lu.photos.length) liste.push({ titre: d.getName(), description: lu.texte || d.getDescription() || "", photos: lu.photos });
  }
  return { ok: true, realisations: liste };
}

function photo_(id) {
  const racine = dossierPhotos_();
  const f = racine && trouver_(() => DriveApp.getFileById(id));
  if (!f || f.isTrashed() || !/^image\//.test(f.getMimeType())) return { ok: false, erreur: "Photo introuvable." };
  // seulement une photo de « Photos de référence » ou de l'un de ses sous-dossiers
  let permise = false;
  const parents = f.getParents();
  while (parents.hasNext() && !permise) {
    const p = parents.next();
    if (p.getId() === racine.getId()) permise = true;
    const grandsParents = p.getParents();
    while (grandsParents.hasNext() && !permise) permise = grandsParents.next().getId() === racine.getId();
  }
  if (!permise) return { ok: false, erreur: "Photo introuvable." };
  return { ok: true, type: f.getMimeType(), donnees: Utilities.base64Encode(f.getBlob().getBytes()) };
}

/* ---------- Réception d'une demande ---------- */
function doPost(e) {
  const verrou = LockService.getScriptLock();
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (typeof d.action === "string" && d.action.indexOf("chantier-") === 0) return json_(actionChantier_(d));   // l'entreprise, sur le chantier
    if (d.action) return json_(actionDevis_(d));                 // le client consulte son devis
    if (d.site) return json_({ ok: true });                     // champ piège rempli : un robot, on ignore sans le dire
    const nom = texte_(d.nom, 120), tel = texte_(d.tel, 40), email = texte_(d.email, 160);
    const cp = texte_(d.cp, 5), commune = texte_(d.commune, 120), quand = texte_(d.quand, 60);
    const travaux = (Array.isArray(d.travaux) ? d.travaux : []).map(t => texte_(t, 80)).filter(String).slice(0, 12);
    const projet = texte_(d.message, 5000);
    if (!nom || !tel || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || !/^\d{5}$/.test(cp) || !projet) {
      return json_({ ok: false, erreur: "Demande incomplète." });
    }

    const fichiers = (Array.isArray(d.fichiers) ? d.fichiers : []).slice(0, MAX_FICHIERS);
    let total = 0;
    const pieces = fichiers.map((f, i) => {
      const nomFichier = propre_(texte_(f.nom, 120)) || "document-" + (i + 1);
      if (INTERDITS.test(nomFichier)) throw new Error("Type de fichier refusé : " + nomFichier);
      const octets = Utilities.base64Decode(String(f.donnees || ""));
      total += octets.length;
      if (total > MAX_TOTAL) throw new Error("Documents trop lourds.");
      const description = texte_(f.description, 160) || "Document " + (i + 1);
      const titre = String(i + 1).padStart(2, "0") + " - " + propre_(description).slice(0, 60) + " - " + nomFichier;
      return { description, nomFichier, blob: Utilities.newBlob(octets, texte_(f.type, 100) || "application/octet-stream", titre) };
    });

    verrou.waitLock(20000);
    const reglages = PropertiesService.getScriptProperties();
    const racine = DriveApp.getFolderById(reglages.getProperty("DOSSIER"));
    const feuille = SpreadsheetApp.openById(reglages.getProperty("FEUILLE")).getSheets()[0];
    const quandRecu = new Date();

    // La référence : celle du site si elle est libre ; la même demande renvoyée n'est pas enregistrée deux fois
    const dejaPrises = {};
    if (feuille.getLastRow() > 1) {
      feuille.getRange(2, 1, feuille.getLastRow() - 1, COLONNES.indexOf("E-mail") + 1).getValues()
        .forEach(l => { dejaPrises[l[0]] = String(l[COLONNES.indexOf("E-mail")]).toLowerCase(); });
    }
    let reference = texte_(d.reference, 20).toUpperCase();
    if (FORME_REFERENCE.test(reference) && dejaPrises[reference] === email.toLowerCase()) {
      return json_({ ok: true, reference: reference, deja: true });
    }
    while (!FORME_REFERENCE.test(reference) || reference in dejaPrises) reference = nouvelleReference_(quandRecu);

    // 1. Un dossier pour cette demande : ses documents, et plus tard le devis
    const dossier = racine.createFolder(reference + " - " + propre_(nom) + " - " + propre_(commune || cp));
    const enregistres = pieces.map(p => {
      const fichier = dossier.createFile(p.blob);
      return { description: p.description, nomFichier: p.nomFichier, url: fichier.getUrl(), blob: p.blob };
    });

    // 2. Une ligne dans le tableau des demandes, la référence en premier
    feuille.appendRow([
      reference, quandRecu, STATUTS[0], nom, "'" + tel, email, "'" + cp, commune, quand, travaux.join(", "), projet,
      enregistres.map((f, i) => (i + 1) + ". " + f.description + " : " + f.nomFichier).join("\n"),
      dossier.getUrl()
    ].map(sansFormule_));
    verrou.releaseLock();

    // 3. L'e-mail à l'entreprise : répondre à cet e-mail répond au client
    const lourd = total > MAX_PIECES_JOINTES;
    const lignesDocs = enregistres.map((f, i) => (i + 1) + ". " + f.description + " : " + f.nomFichier + (lourd ? "\n   " + f.url : ""));
    const le = Utilities.formatDate(quandRecu, "Europe/Paris", "dd/MM/yyyy à HH'h'mm");
    const corps = [
      "Nouvelle demande reçue par le site, le " + le + ".",
      "",
      "Référence : " + reference,
      "Nom : " + nom,
      "Téléphone : " + tel,
      "E-mail : " + email,
      "Commune des travaux : " + commune + " (" + cp + ")",
      "Quand : " + quand,
      "Travaux : " + (travaux.join(", ") || "non précisé"),
      "",
      "Projet :",
      projet
    ];
    if (enregistres.length) {
      corps.push("", "Documents (" + enregistres.length + ")" + (lourd ? ", trop lourds pour être joints : les voici dans Google Drive" : ", joints à cet e-mail") + " :");
      corps.push.apply(corps, lignesDocs);
    }
    corps.push("", "Dossier de la demande : " + dossier.getUrl(),
               "Pour le devis : déposez-le dans ce dossier, avec un nom qui commence par « Devis » (PDF de préférence).",
               "Le client pourra alors le voir sur le site, rubrique « Mon projet », avec sa référence.");
    MailApp.sendEmail({
      to: DESTINATAIRE,
      replyTo: email,
      name: NOM + " · site",
      subject: reference + " · Demande de " + nom + " · " + (travaux.join(", ") || "travaux") + " · " + (commune || cp),
      body: corps.join("\n"),
      attachments: lourd ? [] : enregistres.map(f => f.blob)
    });

    // 4. L'accusé de réception au client, avec sa référence
    if (ACCUSE_RECEPTION) {
      MailApp.sendEmail({
        to: email,
        replyTo: DESTINATAIRE,
        name: NOM,
        subject: NOM + " · votre demande " + reference + " est bien reçue",
        body: [
          "Bonjour " + nom + ",",
          "",
          "Nous avons bien reçu votre demande du " + le + (enregistres.length ? ", avec " + enregistres.length + " document" + (enregistres.length > 1 ? "s" : "") : "") + ".",
          "Nous l’étudions et revenons vers vous par téléphone ou par e-mail.",
          "",
          "Votre référence : " + reference,
          "Merci de la rappeler à chaque échange avec nous : elle nous permet de retrouver votre projet.",
          "Pour compléter votre demande ou nous envoyer d’autres documents, répondez simplement à cet e-mail.",
          "",
          "Quand votre devis sera prêt, nous vous l’enverrons par e-mail. Vous pourrez aussi le voir et le télécharger",
          "sur notre site, rubrique « Mon projet », avec cette référence et votre adresse e-mail :",
          SITE + "?ref=" + reference + "#contact",
          "",
          "Votre demande :",
          "Commune des travaux : " + commune + " (" + cp + ")",
          "Travaux : " + (travaux.join(", ") || "non précisé"),
          "Quand : " + quand,
          "",
          projet,
          "",
          "À bientôt,",
          NOM
        ].join("\n")
      });
    }
    return json_({ ok: true, reference: reference, documents: enregistres.length });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, erreur: String((err && err.message) || err) });
  } finally {
    try { verrou.releaseLock(); } catch (e) {}
  }
}

/* ---------- Devis : le client le retrouve sur le site avec sa référence et son adresse e-mail ---------- */
function actionDevis_(d) {
  if (d.action === "devis") {                       // quels devis pour les demandes de ce navigateur ?
    const demandes = (Array.isArray(d.demandes) ? d.demandes : []).slice(0, 5);
    return { ok: true, demandes: demandes.map(x => {
      const reference = texte_(x.reference, 20).toUpperCase();
      const dem = demande_(reference, texte_(x.email, 160));
      if (!dem) return { reference: reference, inconnue: true };
      const dossier = dossierDemande_(reference, dem.dossier);
      const devis = dossier ? devisDe_(dossier).map(f => ({ id: f.getId(), nom: f.getName(), maj: f.getLastUpdated().toISOString() })) : [];
      // des remarques envoyées après le dernier devis : le site montre qu'elles sont bien reçues
      const remarque = PropertiesService.getScriptProperties().getProperty("remarque:" + reference);
      return { reference: reference, date: dem.date, devis: devis,
               remarque: remarque && devis.length && remarque > devis[0].maj ? remarque : "",
               acceptation: acceptationPublique_(lireAcceptation_(reference)), chantier: chantierPublic_(reference),
               contact: devis.length ? { nom: dem.nom, tel: dem.tel, cp: dem.cp, commune: dem.commune } : null };   // pour pré-remplir l'acceptation
    }) };
  }
  const reference = texte_(d.reference, 20).toUpperCase();
  const dem = demande_(reference, texte_(d.email, 160));
  if (!dem) return { ok: false, erreur: "Référence ou adresse e-mail inconnue." };
  const dossier = dossierDemande_(reference, dem.dossier);
  if (!dossier) return { ok: false, erreur: "Ce devis n'est plus disponible." };
  if (d.action === "retractation") return retractation_(reference, dem, dossier, d);
  const tous = devisDe_(dossier);
  if (d.action === "acceptation-code" || d.action === "acceptation") return acceptation_(reference, dem, dossier, tous, d);
  // un devis du dossier, un document de l'acceptation (devis signé, certificat, accusé de rétractation), le procès-verbal de réception
  const id = String(d.id || ""), a = lireAcceptation_(reference), c = chantierPublic_(reference);
  let fichier = tous.filter(f => f.getId() === id)[0], genre = "devis";
  if (!fichier && id && ((a && [a.copieId, a.certificatId, a.retractationId].indexOf(id) >= 0) || (c && ((c.reception && c.reception.pvId === id) || c.levees.some(v => v.pvId === id) || (c.reunions || []).some(x => x.pvId === id) || (c.factures || []).some(f => f.id === id))))) {
    fichier = trouver_(() => DriveApp.getFileById(id));
    if (fichier && fichier.isTrashed()) fichier = null;
    genre = a && id === a.copieId ? "signe" : a && id === a.certificatId ? "certificat" : a && id === a.retractationId ? "retractation" :
            c.reception && c.reception.pvId === id ? "pv" : c.levees.some(v => v.pvId === id) ? "pvl" : (c.reunions || []).some(x => x.pvId === id) ? "cr" : "facture";
  }
  if (!fichier) return { ok: false, erreur: "Ce devis n'est plus disponible." };
  if (d.action === "devis-remarque" && genre !== "devis") return { ok: false, erreur: "Les remarques portent sur un devis." };
  if (d.action === "devis-remarque") return remarque_(reference, dem, fichier, dossier, texte_(d.texte, MAX_REMARQUE));
  const doc = documentDevis_(fichier, reference);
  if (d.action === "devis-fichier") {
    return { ok: true, nom: doc.getName(), type: doc.getContentType(), donnees: Utilities.base64Encode(doc.getBytes()) };
  }
  if (d.action === "devis-email") {
    if (dejaTrop_("envois:" + reference, 5)) return { ok: false, erreur: "Le devis vous a déjà été envoyé plusieurs fois : regardez votre boîte de réception (et les indésirables)." };
    MailApp.sendEmail({
      to: dem.email,
      replyTo: DESTINATAIRE,
      name: NOM,
      subject: NOM + " · " + { devis: "votre devis", signe: "votre devis accepté", certificat: "certificat d'acceptation de votre devis",
                               retractation: "accusé de réception de votre rétractation", pv: "procès-verbal de réception de vos travaux",
                               pvl: "procès-verbal de levée des réserves", cr: "compte rendu de réunion de chantier",
                               facture: "votre facture « " + doc.getName().replace(/\.pdf$/i, "") + " »" }[genre] + ", demande " + reference,
      body: ["Bonjour " + dem.nom + ",", "", { devis: "Voici votre devis", signe: "Voici votre devis accepté", certificat: "Voici le certificat d'acceptation de votre devis",
                                              retractation: "Voici l'accusé de réception de votre rétractation",
                                              pv: "Voici le procès-verbal de réception de vos travaux",
                                              pvl: "Voici le procès-verbal de levée des réserves de vos travaux",
                                              cr: "Voici le compte rendu de réunion de chantier « " + doc.getName().replace(/\.pdf$/i, "") + " »",
                                              facture: "Voici notre facture « " + doc.getName().replace(/\.pdf$/i, "") + " »" }[genre] +
             ", pour votre demande " + reference + ".",
             "Pour toute question, répondez simplement à cet e-mail, ou appelez-nous en rappelant votre référence.",
             "", "À bientôt,", NOM].join("\n"),
      attachments: [doc]
    });
    return { ok: true, email: dem.email };
  }
  return { ok: false, erreur: "Action inconnue." };
}

/* ---------- Les remarques du client sur son devis : e-mail à l'entreprise, colonne « Remarques », statut ---------- */
function remarque_(reference, dem, fichier, dossier, texte) {
  if (texte.length < 3) return { ok: false, erreur: "Écrivez vos remarques avant de les envoyer." };
  if (dejaTrop_("remarques:" + reference, 5) || dejaTrop_("remarques", 100)) {
    return { ok: false, erreur: "Vous nous avez déjà envoyé plusieurs remarques : nous vous répondons au plus vite. Si c'est urgent, appelez-nous au " + TELEPHONE + "." };
  }
  const maintenant = new Date();
  const le = Utilities.formatDate(maintenant, "Europe/Paris", "dd/MM/yyyy 'à' HH'h'mm");
  const reglages = PropertiesService.getScriptProperties();
  // 1. l'e-mail à l'entreprise : répondre à cet e-mail répond au client
  MailApp.sendEmail({
    to: DESTINATAIRE,
    replyTo: dem.email,
    name: NOM + " · site",
    subject: reference + " · Remarques de " + dem.nom + " sur son devis",
    body: [
      dem.nom + " a envoyé des remarques sur son devis « " + fichier.getName() + " », le " + le + " (demande " + reference + ") :",
      "",
      texte,
      "",
      "Pour lui répondre : répondez simplement à cet e-mail (il part à " + dem.email + ").",
      "Pour un nouveau devis : déposez-le dans le dossier de la demande, avec un nom qui commence par « Devis ».",
      "Le client le recevra par e-mail quelques minutes après, et le verra sur le site, rubrique « Mon projet ».",
      "",
      "Dossier de la demande : " + dossier.getUrl()
    ].join("\n")
  });
  reglages.setProperty("remarque:" + reference, maintenant.toISOString());
  // 2. le tableau : les remarques s'ajoutent à la colonne « Remarques », le statut passe à « Remarques du client »
  const verrou = LockService.getScriptLock();
  try {
    verrou.waitLock(10000);
    const feuille = SpreadsheetApp.openById(reglages.getProperty("FEUILLE")).getSheets()[0];
    if (String(feuille.getRange(dem.ligne, 1).getValue()).toUpperCase() === reference) {   // la ligne n'a pas bougé
      const cellule = feuille.getRange(dem.ligne, colonne_(feuille, "Remarques", 420));
      const avant = String(cellule.getValue() || "");
      const ajout = le + " · sur « " + fichier.getName() + " » :\n" + texte;
      cellule.setValue(sansFormule_(((avant ? avant + "\n\n" : "") + ajout).slice(-45000)));
      const statut = COLONNES.indexOf("Statut") + 1;
      if (STATUTS.indexOf(String(feuille.getRange(dem.ligne, statut).getValue())) <= STATUTS.indexOf("Remarques du client")) {
        feuille.getRange(dem.ligne, statut).setValue("Remarques du client");
      }
    }
  } catch (err) {
    console.error("Remarques " + reference + " : " + err);                                // l'e-mail est parti : c'est l'essentiel
  } finally {
    verrou.releaseLock();
  }
  return { ok: true, date: maintenant.toISOString() };
}

/* ---------- Acceptation du devis : case « bon pour accord », nom, téléphone, adresse, code reçu par e-mail ; copie et certificat ---------- */
function acceptation_(reference, dem, dossier, tous, d) {
  const dernier = tous[0], reglages = PropertiesService.getScriptProperties();
  if (!dernier || dernier.getId() !== String(d.id || "")) return { ok: false, erreur: "Ce devis a été remplacé par une nouvelle version : rechargez la page pour la voir avant de l'accepter." };
  if (String(d.maj || "") !== dernier.getLastUpdated().toISOString()) return { ok: false, erreur: "Ce devis vient d'être modifié : rechargez la page pour voir sa dernière version avant de l'accepter." };
  const deja = lireAcceptation_(reference);
  if (deja && !deja.retracte && deja.devisId === dernier.getId()) return { ok: true, acceptation: acceptationPublique_(deja) };
  // une page du site ouverte avant la dernière mise à jour n'a pas les cases téléphone et adresse : la recharger
  if (d.formulaire !== 2) return { ok: false, recharger: true, erreur: "Le site a été mis à jour pendant que la page était ouverte : rechargez la page (ou fermez et rouvrez l'application), puis recommencez l'acceptation du devis." };
  const cache = CacheService.getScriptCache(), cle = "code:" + reference;

  if (d.action === "acceptation-code") {             // 1. le code à 6 chiffres, envoyé à l'adresse e-mail de la demande
    if (dejaTrop_("codes:" + reference, 5) || dejaTrop_("codes", 100)) return { ok: false, erreur: "Trop de codes demandés : réessayez dans une heure, ou appelez-nous au " + TELEPHONE + "." };
    const code = nouveauCode_();
    cache.put(cle, JSON.stringify({ code: code, id: dernier.getId(), essais: 0, envoye: new Date().toISOString(), expire: Date.now() + 15 * 60000 }), 15 * 60);
    MailApp.sendEmail({
      to: dem.email,
      replyTo: DESTINATAIRE,
      name: NOM,
      subject: NOM + " · votre code pour accepter le devis (demande " + reference + ")",
      body: ["Bonjour " + dem.nom + ",", "",
             "Votre code pour accepter le devis « " + dernier.getName() + " » : " + code.slice(0, 3) + " " + code.slice(3),
             "Il est valable 15 minutes.", "",
             "Si vous n'avez pas demandé ce code, ignorez cet e-mail : rien n'est accepté sans lui.", "",
             NOM + " · " + TELEPHONE].join("\n")
    });
    return { ok: true, email: dem.email };
  }

  // 2. l'acceptation : le bon code, la case cochée, le nom
  const attendu = JSON.parse(cache.get(cle) || "null");
  if (!attendu || attendu.expire < Date.now() || attendu.id !== dernier.getId()) return { ok: false, nouveauCode: true, erreur: "Ce code n'est plus valable : demandez-en un nouveau." };
  if (String(d.code || "").replace(/\D/g, "") !== attendu.code) {
    attendu.essais++;
    if (attendu.essais >= 5) { cache.remove(cle); return { ok: false, nouveauCode: true, erreur: "Code incorrect 5 fois : demandez un nouveau code." }; }
    cache.put(cle, JSON.stringify(attendu), Math.max(1, Math.round((attendu.expire - Date.now()) / 1000)));
    return { ok: false, erreur: "Code incorrect : vérifiez-le dans l'e-mail reçu (encore " + (5 - attendu.essais) + " essai" + (attendu.essais < 4 ? "s" : "") + ")." };
  }
  const nom = texte_(d.nom, 120).replace(/\s+/g, " ");
  if (d.accord !== true || nom.length < 2) return { ok: false, erreur: "Cochez « J'accepte ce devis » et indiquez vos nom et prénom." };
  const tel = texte_(d.tel, 30).replace(/\s+/g, " "), rue = texte_(d.rue, 160).replace(/\s+/g, " ");
  const cp = texte_(d.cp, 10).replace(/\s+/g, ""), commune = texte_(d.commune, 80).replace(/\s+/g, " ");
  const chiffres = tel.replace(/\D/g, "").length;
  if (chiffres < 9 || chiffres > 15) return { ok: false, erreur: "Indiquez votre numéro de téléphone." };
  if (rue.length < 5 || !/^\d{5}$/.test(cp) || commune.length < 2) return { ok: false, erreur: "Indiquez votre adresse postale complète : numéro et rue, code postal (5 chiffres) et commune." };
  cache.remove(cle);
  const verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    const encore = lireAcceptation_(reference);       // deux clics en même temps : une seule acceptation
    if (encore && !encore.retracte && encore.devisId === dernier.getId()) return { ok: true, acceptation: acceptationPublique_(encore) };
    const maintenant = new Date();
    const doc = documentDevis_(dernier, reference), octets = doc.getBytes();
    const extension = (/\.[A-Za-z0-9]{2,5}$/.exec(doc.getName()) || [".pdf"])[0];
    const a = {
      id: Utilities.getUuid(), date: maintenant.toISOString(), devisId: dernier.getId(), devisNom: dernier.getName(),
      empreinte: hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, octets)), taille: octets.length,
      nom: nom, email: dem.email, tel: tel, adresse: rue + ", " + cp + " " + commune, nomDemande: dem.nom,
      codeEnvoye: attendu.envoye, anticipe: d.anticipe === true, fin: finRetractation_(maintenant), navigateur: texte_(d.navigateur, 300),
      dossierId: dossier.getId(), tampon: "attente"
    };
    // la copie exacte du devis présenté (son nom ne commence pas par « Devis » : ce n'est pas un nouveau devis) ;
    // le devis signé, avec le tampon, est établi juste après par la tâche preparerDocuments, à partir de cette copie
    const copie = dossier.createFile(Utilities.newBlob(octets, doc.getContentType(), "Accepté (copie exacte) - " + dernier.getName().replace(/\.[A-Za-z0-9]{2,5}$/, "") + extension));
    copie.setDescription("Devis présenté et accepté le " + quand_(maintenant) + " par " + nom + " (" + dem.email + "), sans tampon. Empreinte SHA-256 : " + a.empreinte);
    a.originalId = a.copieId = copie.getId();
    const certificat = dossier.createFile(pdf_("Certificat d'acceptation - " + reference + ".pdf", certificatHtml_(reference, a)));
    a.certificatId = certificat.getId();
    reglages.setProperty("acceptation:" + reference, JSON.stringify(a));
    programmerDocuments_();                           // dans une minute environ ; sinon, au plus tard avec prevenirDevis (10 minutes)
    majTableau_(reference, "Devis accepté", s => STATUTS.indexOf(s) < STATUTS.indexOf("Devis accepté") || s === "Rétractation",
                "Accepté le " + quand_(maintenant) + " · rétractation jusqu'au " + Utilities.formatDate(new Date(a.fin + "T12:00:00Z"), "UTC", "dd/MM/yyyy"), certificat.getUrl());
    console.log("Devis " + a.devisNom + " accepté (" + reference + ")");
    return { ok: true, acceptation: acceptationPublique_(a) };
  } finally {
    verrou.releaseLock();
  }
}

/* ---------- Rétractation : bouton « Me rétracter » du site, pendant 14 jours ---------- */
function retractation_(reference, dem, dossier, d) {
  const verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    const a = lireAcceptation_(reference);
    if (!a) return { ok: false, erreur: "Aucun devis accepté pour cette demande." };
    if (a.retracte) return { ok: true, acceptation: acceptationPublique_(a) };
    const maintenant = new Date();
    if (Utilities.formatDate(maintenant, "Europe/Paris", "yyyy-MM-dd") > a.fin) return { ok: false, erreur: "Le délai de rétractation s'est terminé le " + jourLong_(a.fin) + "." };
    a.retracte = maintenant.toISOString();
    a.motif = texte_(d.motif, 1000);
    const recu = dossier.createFile(pdf_("Rétractation - " + reference + ".pdf", retractationHtml_(reference, a)));
    a.retractationId = recu.getId();
    PropertiesService.getScriptProperties().setProperty("acceptation:" + reference, JSON.stringify(a));
    envoyer_({
      to: dem.email, replyTo: DESTINATAIRE, name: NOM, attachments: [recu.getBlob()],
      subject: NOM + " · accusé de réception de votre rétractation (demande " + reference + ")",
      body: ["Bonjour " + dem.nom + ",", "",
             "Nous avons bien reçu, le " + quand_(maintenant) + ", votre rétractation : votre acceptation du devis « " + a.devisNom + " » du " + quand_(new Date(a.date)) + " est annulée.",
             "Si vous nous avez versé un paiement, il vous sera remboursé au plus tard 14 jours après cette date.",
             a.anticipe ? "Vous aviez demandé que les travaux commencent avant la fin du délai : les travaux déjà réalisés restent à payer, en proportion du devis." : null,
             "L'accusé de réception est joint à cet e-mail.", "",
             "Si vous n'êtes pas à l'origine de cette rétractation, appelez-nous vite au " + TELEPHONE + ".", "",
             "À bientôt,", NOM].filter(l => l !== null).join("\n")
    });
    envoyer_({
      to: DESTINATAIRE, replyTo: dem.email, name: NOM + " · site", attachments: [recu.getBlob()],
      subject: reference + " · Rétractation de " + dem.nom,
      body: [dem.nom + " s'est rétracté le " + quand_(maintenant) + " : son acceptation du devis « " + a.devisNom + " » (" + quand_(new Date(a.date)) + ") est annulée.",
             a.motif ? "Motif indiqué : " + a.motif : "Aucun motif indiqué (il n'est pas obligatoire).",
             "Un paiement déjà reçu est à rembourser au plus tard 14 jours après la rétractation.", "",
             "Dossier de la demande : " + dossier.getUrl()].join("\n")
    });
    majTableau_(reference, "Rétractation", () => true,
                "Rétracté le " + quand_(maintenant) + " (accepté le " + Utilities.formatDate(new Date(a.date), "Europe/Paris", "dd/MM/yyyy") + ")", recu.getUrl());
    console.log("Rétractation " + reference);
    return { ok: true, acceptation: acceptationPublique_(a) };
  } finally {
    verrou.releaseLock();
  }
}

function nouveauCode_() {                             // 6 chiffres, pour signer (devis, procès-verbal)
  return String(parseInt(Utilities.getUuid().replace(/-/g, "").slice(0, 12), 16) % 1000000).padStart(6, "0");
}
function lireAcceptation_(reference) {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty("acceptation:" + reference) || "null"); } catch (e) { return null; }
}
function acceptationPublique_(a) {                  // ce que le site montre au client
  return a ? { date: a.date, devisId: a.devisId, devisNom: a.devisNom, copieId: a.copieId, certificatId: a.certificatId, fin: a.fin,
               anticipe: !!a.anticipe, retracte: a.retracte || "", retractationId: a.retractationId || "",
               tampon: a.tampon === "attente" || a.tampon === "en cours" ? "attente" : "" } : null;
}
function majTableau_(reference, statut, changer, texte, lien, titre) {   // statut, et colonne « Acceptation » (ou titre) de la demande
  try {
    const feuille = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty("FEUILLE")).getSheets()[0];
    const n = feuille.getLastRow() - 1;
    const k = n > 0 ? feuille.getRange(2, 1, n, 1).getValues().findIndex(l => String(l[0]).toUpperCase() === reference) : -1;
    if (k < 0) return;
    const cs = COLONNES.indexOf("Statut") + 1;
    if (changer(String(feuille.getRange(k + 2, cs).getValue()))) feuille.getRange(k + 2, cs).setValue(statut);
    feuille.getRange(k + 2, colonne_(feuille, titre || "Acceptation", 360))
      .setRichTextValue(SpreadsheetApp.newRichTextValue().setText(texte).setLinkUrl(lien).build());
  } catch (err) {
    console.error("Tableau " + reference + " : " + err);
  }
}
function envoyer_(message) {                         // un e-mail qui ne part pas n'annule pas l'acceptation : elle est enregistrée
  try { MailApp.sendEmail(message); } catch (err) { console.error("E-mail à " + message.to + " : " + err); }
}

// Fin du délai de rétractation (article L221-19 du Code de la consommation) : le jour de l'acceptation ne compte pas,
// 14 jours, et le délai finissant un samedi, un dimanche ou un jour férié est prolongé au premier jour ouvrable suivant.
function finRetractation_(date) {
  const j = Utilities.formatDate(date, "Europe/Paris", "yyyy-MM-dd").split("-").map(Number);
  let fin = new Date(Date.UTC(j[0], j[1] - 1, j[2] + 14));
  while (fin.getUTCDay() === 0 || fin.getUTCDay() === 6 || ferie_(fin)) fin = new Date(fin.getTime() + 86400000);
  return fin.toISOString().slice(0, 10);              // dernier jour inclus, heure de Paris
}
function ferie_(jour) {                               // jours fériés en France métropolitaine
  if (["01-01", "05-01", "05-08", "07-14", "08-15", "11-01", "11-11", "12-25"].indexOf(jour.toISOString().slice(5, 10)) >= 0) return true;
  const an = jour.getUTCFullYear(), a = an % 19, b = Math.floor(an / 100), c = an % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const paques = Date.UTC(an, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
  return [1, 39, 50].some(x => paques + x * 86400000 === jour.getTime());   // lundi de Pâques, Ascension, lundi de Pentecôte
}
function jourLong_(iso) {                             // « lundi 28 décembre 2026 »
  const d = new Date(iso + "T12:00:00Z");
  return ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"][d.getUTCDay()] + " " + d.getUTCDate() + " " +
    ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"][d.getUTCMonth()] + " " + d.getUTCFullYear();
}
function quand_(date) { return Utilities.formatDate(date, "Europe/Paris", "dd/MM/yyyy 'à' HH'h'mm"); }
function hex_(octets) { return octets.map(o => ((o + 256) % 256).toString(16).padStart(2, "0")).join(""); }
function html_(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function pdf_(nom, html) { return Utilities.newBlob(html, MimeType.HTML, "document.html").getAs(MimeType.PDF).setName(nom); }

function formulaireRetractation_(reference, a) {     // le modèle de l'annexe à l'article R221-1 du Code de la consommation
  return ["Formulaire de rétractation",
          "(à compléter et renvoyer seulement si vous souhaitez vous rétracter)",
          "À l'attention de " + NOM + (ADRESSE ? ", " + ADRESSE : "") + ", " + DESTINATAIRE + " :",
          "Je vous notifie par la présente ma rétractation du contrat portant sur la prestation de services ci-dessous :",
          "- devis « " + a.devisNom + " », demande " + reference + ", accepté le " + Utilities.formatDate(new Date(a.date), "Europe/Paris", "dd/MM/yyyy"),
          "- nom du consommateur : " + (a.nom || ""), "- adresse du consommateur : " + (a.adresse || ""),
          "- signature du consommateur (seulement pour un formulaire envoyé sur papier) :", "- date :"].join("\n");
}
function pageHtml_(titre, lignes, pied) {
  return '<html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;font-size:11pt;color:#111;margin:28px}' +
    'h1{font-size:17pt;color:#0e1d40;margin:0 0 4px}.s{color:#555;margin:0 0 18px}table{border-collapse:collapse;width:100%}' +
    'td{border:1px solid #ccc;padding:7px 9px;vertical-align:top}td:first-child{width:32%;background:#f3f4f7;font-weight:bold}' +
    '.m{font-family:monospace;font-size:9.5pt;word-break:break-all}.p{color:#555;font-size:9pt;margin-top:16px}</style></head><body>' +
    "<h1>" + html_(titre) + "</h1><p class=\"s\">" + html_(IDENTITE) + "<br>" + html_(SITE + " · " + DESTINATAIRE + " · " + TELEPHONE) + "</p><table>" +
    lignes.map(l => "<tr><td>" + html_(l[0]) + '</td><td class="' + (l[2] || "") + '">' + html_(l[1]).replace(/\n/g, "<br>") + "</td></tr>").join("") +
    "</table><p class=\"p\">" + html_(pied) + "</p></body></html>";
}
function certificatHtml_(reference, a) {
  const le = new Date(a.date);
  return pageHtml_("Certificat d'acceptation de devis", [
    ["Demande", reference],
    ["Document présenté et accepté", a.devisNom + " (" + a.taille + " octets)"],
    ["Empreinte SHA-256 du document présenté", a.empreinte, "m"],
    ["Déclaration du client", "J'ai lu ce devis et je l'accepte : bon pour accord."],
    ["Nom indiqué par le client", a.nom],
    ["Téléphone indiqué", a.tel || "non demandé"],
    ["Adresse postale indiquée", a.adresse || "non demandée"],
    ["Adresse e-mail vérifiée", a.email + "\nvérifiée par un code à usage unique envoyé à cette adresse le " + quand_(new Date(a.codeEnvoye)) + " et saisi sur le site"],
    ["Date et heure de l'acceptation", Utilities.formatDate(le, "Europe/Paris", "dd/MM/yyyy 'à' HH:mm:ss") + " (heure de Paris)\n" + a.date + " (UTC)"],
    ["Début des travaux avant la fin du délai de rétractation", a.anticipe ? "Demandé par le client : « Je demande que les travaux commencent avant la fin du délai de rétractation. Si je me rétracte ensuite, je paierai les travaux déjà réalisés. »" : "Non demandé"],
    ["Droit de rétractation", "14 jours, jusqu'au " + jourLong_(a.fin) + " inclus"],
    ["Navigateur du client", a.navigateur || "non communiqué", "m"],
    ["Identifiant de l'acceptation", a.id, "m"]
  ], "Certificat établi automatiquement par le site de " + NOM + " au moment de l'acceptation ; il a été envoyé par e-mail au client et à " + NOM +
     ". L'empreinte SHA-256 identifie le document présenté et accepté : la moindre modification du document donnerait une autre empreinte. " +
     "Le devis signé (avec le tampon « Bon pour accord » et une page « Acceptation du devis ») est établi à partir de ce document.");
}
function retractationHtml_(reference, a) {
  return pageHtml_("Accusé de réception de rétractation", [
    ["Demande", reference],
    ["Devis concerné", a.devisNom + "\naccepté le " + quand_(new Date(a.date))],
    ["Empreinte SHA-256 du devis accepté", a.empreinte, "m"],
    ["Rétractation reçue le", Utilities.formatDate(new Date(a.retracte), "Europe/Paris", "dd/MM/yyyy 'à' HH:mm:ss") + " (heure de Paris), avec le bouton « Me rétracter » du site"],
    ["Client", [a.nom, a.email, a.tel, a.adresse].filter(Boolean).join("\n")],
    ["Motif", a.motif || "Aucun (il n'est pas obligatoire)"],
    ["Conséquence", "L'acceptation du devis est annulée. Un paiement déjà versé est remboursé au plus tard 14 jours après la rétractation." +
                    (a.anticipe ? " Le client avait demandé un début des travaux avant la fin du délai : les travaux déjà réalisés restent dus, en proportion du devis." : "")]
  ], "Accusé de réception établi automatiquement par le site de " + NOM + " et envoyé par e-mail au client et à " + NOM + ".");
}

/* ---------- Le devis signé : tampon « BON POUR ACCORD » et page « Acceptation du devis », puis les e-mails ----------
   pdf-lib travaille avec des promesses, qu'une réponse au site ne peut pas attendre : le tampon est fait par une tâche
   à part, lancée une minute après l'acceptation (et reprise par prevenirDevis si elle n'a pas pu se faire). */
const TACHES_DOCUMENTS = ["preparerDocuments", "tamponnerDevis"];
async function preparerDocuments() {                  // le devis signé (tampon) et le procès-verbal de réception en attente
  ScriptApp.getProjectTriggers().forEach(t => { if (TACHES_DOCUMENTS.indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
  try { await tamponnerEnAttente_(); } catch (err) { console.error("Tampons : " + err); }
  try { await pvEnAttente_(); } catch (err) { console.error("Procès-verbaux : " + err); }
}
async function tamponnerDevis() { await preparerDocuments(); }   // l'ancien nom de la tâche, pour une tâche déjà programmée
function programmerDocuments_() {
  try {
    if (!ScriptApp.getProjectTriggers().some(t => TACHES_DOCUMENTS.indexOf(t.getHandlerFunction()) >= 0)) {
      ScriptApp.newTrigger("preparerDocuments").timeBased().after(15 * 1000).create();
    }
  } catch (err) {
    console.error("Tâche preparerDocuments : " + err);
  }
}
async function tamponnerEnAttente_() {
  const cles = PropertiesService.getScriptProperties().getKeys().filter(k => k.indexOf("acceptation:") === 0);
  let PDFLib = null, faits = 0;
  for (const cle of cles) {
    if (faits >= 5) break;                                  // le reste à la prochaine fois : une tâche Google dure 6 minutes au plus
    const reference = cle.slice("acceptation:".length);
    const a = reserverTampon_(reference);
    if (!a) continue;
    faits++;
    let fichier = null, erreur = "", definitif = a.tamponEssais >= 3;
    try {
      if (definitif) throw new Error("trois essais sans succès");
      PDFLib = PDFLib || chargerPdfLib_();
      fichier = await tamponner_(PDFLib, reference, a);
    } catch (err) {
      erreur = String(err && err.message || err);
      definitif = definitif || !!(err && err.definitif) || a.tamponEssais >= 2;   // un document illisible : inutile de réessayer
      console.error("Tampon " + reference + " : " + erreur);
    }
    finirTampon_(reference, a, fichier, erreur, definitif);
  }
}
function reserverTampon_(reference) {                // une acceptation dont le tampon attend : elle est prise, sous verrou
  const verrou = LockService.getScriptLock();
  if (!verrou.tryLock(20000)) return null;
  try {
    const a = lireAcceptation_(reference);
    if (!a || !(a.tampon === "attente" || (a.tampon === "en cours" && Date.now() - new Date(a.tamponDepuis) > 15 * 60000))) return null;
    a.tampon = "en cours";
    a.tamponDepuis = new Date().toISOString();
    a.tamponEssais = (a.tamponEssais || 0) + 1;
    PropertiesService.getScriptProperties().setProperty("acceptation:" + reference, JSON.stringify(a));
    return a;
  } finally {
    verrou.releaseLock();
  }
}
async function tamponner_(PDFLib, reference, a) {     // le devis signé, rangé à côté de la copie exacte ; renvoie le fichier Drive
  const original = DriveApp.getFileById(a.originalId), blob = original.getBlob();
  if (original.getSize() > 15 * 1024 * 1024) throw Object.assign(new Error("devis trop lourd pour le tampon"), { definitif: true });
  const date = new Date(a.date);
  const sortie = await tamponPdf_(PDFLib, new Uint8Array(blob.getBytes()), blob.getContentType(), {
    reference: reference, devisNom: a.devisNom, quand: quand_(date), nom: a.nom, email: a.email, tel: a.tel, adresse: a.adresse,
    fin: Utilities.formatDate(new Date(a.fin + "T12:00:00Z"), "UTC", "dd/MM/yyyy"), finLong: jourLong_(a.fin), anticipe: a.anticipe,
    empreinte: a.empreinte, id: a.id, entreprise: IDENTITE, site: SITE.replace(/^https:\/\//, "").replace(/\/$/, ""),
    contact: DESTINATAIRE + " · " + TELEPHONE, emailEntreprise: DESTINATAIRE, adresseEntreprise: ADRESSE
  }).catch(err => { throw Object.assign(new Error("devis illisible pour le tampon (" + (err && err.message || err) + ")"), { definitif: true }); });
  const octets = Array.from(new Int8Array(sortie.buffer, sortie.byteOffset, sortie.byteLength));
  const nom = "Accepté - " + a.devisNom.replace(/\.[A-Za-z0-9]{2,5}$/, "") + ".pdf";
  const signe = DriveApp.getFolderById(a.dossierId).createFile(Utilities.newBlob(octets, MimeType.PDF, nom));
  signe.setDescription("Devis signé : accepté le " + quand_(date) + " par " + a.nom + " (" + a.email + "), avec le tampon « Bon pour accord ». " +
                       "Empreinte SHA-256 du devis présenté, avant le tampon : " + a.empreinte);
  return signe;
}
function finirTampon_(reference, a, fichier, erreur, definitif) {
  const verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  let encore;
  try {
    encore = lireAcceptation_(reference);
    if (!encore || encore.id !== a.id) return;           // une autre acceptation l'a remplacée entre-temps
    if (fichier) { encore.copieId = fichier.getId(); encore.tampon = "fait"; }
    else encore.tampon = definitif ? "sans" : "attente";    // pdf-lib indisponible un moment : nouvel essai avec prevenirDevis
    if (erreur) encore.tamponErreur = erreur.slice(0, 300);
    const aEnvoyer = encore.tampon !== "attente" && !encore.envoye && !encore.retracte;
    if (aEnvoyer) encore.envoye = new Date().toISOString();
    PropertiesService.getScriptProperties().setProperty("acceptation:" + reference, JSON.stringify(encore));
    if (!aEnvoyer) return;
  } finally {
    verrou.releaseLock();
  }
  envoyerAcceptation_(reference, encore);
}
function envoyerAcceptation_(reference, a) {          // au client et à l'entreprise : le devis signé et le certificat
  const date = new Date(a.date), dossier = trouver_(() => DriveApp.getFolderById(a.dossierId));
  const pieces = [DriveApp.getFileById(a.copieId).getBlob(), DriveApp.getFileById(a.certificatId).getBlob()];
  const sansTampon = a.tampon !== "fait";
  envoyer_({
    to: a.email, replyTo: DESTINATAIRE, name: NOM, attachments: pieces,
    subject: NOM + " · devis accepté (demande " + reference + ")",
    body: ["Bonjour " + (a.nomDemande || a.nom) + ",", "",
           "Nous avons bien reçu votre acceptation du devis « " + a.devisNom + " », le " + quand_(date) + " (demande " + reference + ").",
           "Vous trouverez en pièces jointes le devis " + (sansTampon ? "accepté" : "signé, avec le tampon « Bon pour accord »") +
           ", et le certificat d'acceptation. Ils restent aussi sur notre site, rubrique « Mon projet » :",
           SITE + "?ref=" + reference + "#contact", "",
           "Droit de rétractation : vous pouvez vous rétracter, sans motif ni frais, jusqu'au " + jourLong_(a.fin) + " inclus :",
           "avec le bouton « Me rétracter » de « Mon projet », ou en nous envoyant une déclaration claire par e-mail (" + DESTINATAIRE + ") ou par courrier, par exemple avec le formulaire ci-dessous.",
           a.anticipe ? "Vous avez demandé que les travaux commencent avant la fin de ce délai : si vous vous rétractez ensuite, les travaux déjà réalisés resteront à payer."
                      : "Les travaux ne commenceront pas avant la fin de ce délai.",
           "", formulaireRetractation_(reference, a), "", "À bientôt,", NOM].join("\n")
  });
  envoyer_({
    to: DESTINATAIRE, replyTo: a.email, name: NOM + " · site", attachments: pieces,
    subject: reference + " · Devis accepté par " + (a.nomDemande || a.nom),
    body: [(a.nomDemande || a.nom) + " a accepté le devis « " + a.devisNom + " », le " + quand_(date) + " (demande " + reference + ").",
           "Nom indiqué : " + a.nom + " · adresse e-mail vérifiée par code : " + a.email,
           "Téléphone : " + (a.tel || "-") + " · adresse postale : " + (a.adresse || "-"), "",
           "Rétractation possible jusqu'au " + jourLong_(a.fin) + " inclus.",
           a.anticipe ? "Le client DEMANDE que les travaux commencent avant la fin du délai de rétractation."
                      : "Le client n'a pas demandé de début anticipé : pas de travaux avant la fin du délai de rétractation.", "",
           sansTampon ? "Le tampon n'a pas pu être ajouté (" + (a.tamponErreur || "raison inconnue") + ") : le devis accepté est joint tel qu'il a été présenté."
                      : "Le devis signé (avec le tampon « Bon pour accord ») et le certificat sont joints. Ils sont rangés, avec la copie exacte du devis présenté, dans le dossier de la demande :",
           dossier ? dossier.getUrl() : ""].join("\n")
  });
  console.log("Devis " + a.devisNom + " accepté (" + reference + ") : e-mails envoyés" + (sansTampon ? ", sans tampon" : ", avec le tampon"));
}
function chargerPdfLib_() {                           // pdf-lib, téléchargée puis vérifiée par son empreinte avant d'être exécutée
  if (globalThis.PDFLib) return globalThis.PDFLib;
  if (typeof globalThis.setTimeout !== "function") globalThis.setTimeout = f => { f(); return 0; };   // pdf-lib en a besoin ; Google ne l'a pas
  let raison = "";
  for (const url of PDFLIB_URLS) {
    try {
      const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
      if (r.getResponseCode() !== 200) { raison = "réponse " + r.getResponseCode(); continue; }
      if (hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, r.getContent())) !== PDFLIB_SHA256) { raison = "empreinte inattendue"; continue; }
      (0, eval)(r.getContentText("UTF-8"));
      if (globalThis.PDFLib) return globalThis.PDFLib;
    } catch (err) {
      raison = String(err && err.message || err);
    }
  }
  throw new Error("pdf-lib indisponible (" + raison + ")");
}
// Le dessin du tampon et de la page « Acceptation du devis » : seulement pdf-lib et du JavaScript, rien de propre à Google.
async function tamponPdf_(PDFLib, octets, type, t) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  let doc;
  if (/^image\/(jpeg|png)$/.test(type)) {                  // un devis en photo : une page à sa taille
    doc = await PDFDocument.create();
    const image = type === "image/png" ? await doc.embedPng(octets) : await doc.embedJpg(octets);
    const echelle = Math.min(1, 595.28 / image.width, 841.89 / image.height);
    const page = doc.addPage([image.width * echelle, image.height * echelle]);
    page.drawImage(image, { x: 0, y: 0, width: image.width * echelle, height: image.height * echelle });
  } else {
    doc = await PDFDocument.load(octets, { ignoreEncryption: true, updateMetadata: false });
    if (doc.isEncrypted) throw new Error("PDF protégé : le tampon ne peut pas y être ajouté");
  }
  const police = await doc.embedFont(StandardFonts.Helvetica), gras = await doc.embedFont(StandardFonts.HelveticaBold);
  const encre = rgb(0.1, 0.27, 0.62), noir = rgb(0.1, 0.1, 0.12), gris = rgb(0.38, 0.4, 0.45);
  const propre = s => String(s == null ? "" : s).replace(/[\u2028\u2029\r\n\t]+/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/g, "?");        // ce que les polices standard savent écrire
  const largeur = (s, f, z) => f.widthOfTextAtSize(propre(s), z);
  const couper = (s, f, z, max) => {                           // un texte en lignes de largeur max
    const lignes = [];
    for (const para of String(s).split("\n")) {
      let ligne = "";
      for (const mot of para.split(/\s+/)) {
        const essai = ligne ? ligne + " " + mot : mot;
        if (largeur(essai, f, z) <= max || !ligne) ligne = essai; else { lignes.push(ligne); ligne = mot; }
      }
      lignes.push(ligne);
    }
    return lignes;
  };
  const raccourcir = (s, f, z, max) => { s = propre(s); while (s.length > 3 && largeur(s, f, z) > max) s = s.slice(0, -2) + "…"; return s.replace(/……$/, "…"); };

  // 1. le tampon, en bas à droite de la dernière page du devis
  const lignesTampon = [
    [gras, 12, "BON POUR ACCORD"],
    [police, 8, "Accepté en ligne le " + t.quand],
    [gras, 8.5, t.nom],
    [police, 8, t.email + " · " + t.tel],
    [police, 8, t.adresse],
    [gras, 8, "Rétractation possible jusqu'au " + t.fin + " inclus"],
    [police, 6.5, "Réf. " + t.reference + " · e-mail vérifié par code"]
  ];
  const pages = doc.getPages(), derniere = pages[pages.length - 1];
  const cadre = derniere.getCropBox(), angle = ((derniere.getRotation().angle % 360) + 360) % 360;
  function tampon(page, x, y, maxi) {                       // x, y : coin en bas à gauche ; renvoie la hauteur
    const marge = 9, interligne = 1.32;
    const l = Math.min(maxi, Math.max(...lignesTampon.map(([f, z, s]) => largeur(s, f, z))) + 2 * marge);
    const h = lignesTampon.reduce((a, [, z]) => a + z * interligne, 0) + 2 * marge - 2;
    page.drawRectangle({ x, y, width: l, height: h, color: rgb(1, 1, 1), opacity: 0.82 });      // lisible sur un fond chargé
    page.drawRectangle({ x, y, width: l, height: h, color: encre, opacity: 0.06, borderColor: encre, borderWidth: 1.6, borderOpacity: 0.9 });
    page.drawRectangle({ x: x + 3, y: y + 3, width: l - 6, height: h - 6, borderColor: encre, borderWidth: 0.5, borderOpacity: 0.9 });
    let yy = y + h - marge - lignesTampon[0][1] + 1;
    lignesTampon.forEach(([f, z, s], i) => {
      const texte = raccourcir(s, f, z, l - 2 * marge);
      page.drawText(texte, { x: x + (l - largeur(texte, f, z)) / 2, y: yy, size: z, font: f, color: encre, opacity: 0.95 });
      if (i + 1 < lignesTampon.length) yy -= lignesTampon[i + 1][1] * interligne + (i === 0 ? 2 : 0);
    });
    return { l, h };
  }
  if (angle === 0) {                                          // page tournée : le tampon irait de travers, seule la page d'acceptation est ajoutée
    const maxi = Math.min(300, cadre.width - 40);
    const essai = Math.min(maxi, Math.max(...lignesTampon.map(([f, z, s]) => largeur(s, f, z))) + 18);
    tampon(derniere, cadre.x + cadre.width - essai - 28, cadre.y + 56, maxi);   // au-dessus du pied de page
  }

  // 2. la page « Acceptation du devis », à la fin
  const P = doc.addPage([595.28, 841.89]), G = 56, L = 595.28 - 2 * G;
  let y = 841.89 - 64;
  const ecrire = (s, f, z, c, options = {}) => {
    for (const ligne of couper(propre(s), f, z, options.max || L)) {
      P.drawText(ligne, { x: (options.x || G), y, size: z, font: f, color: c || noir });
      y -= z * 1.4;
    }
  };
  ecrire("ACCEPTATION DU DEVIS", gras, 18, encre);
  y -= 2;
  ecrire(t.entreprise, police, 8.5, gris);
  ecrire(t.site + " · " + t.contact, police, 8.5, gris);
  y -= 14;
  const haut = y;
  const { h } = tampon(P, G + L - 250, haut - 112, 250);      // le tampon, en haut à droite
  const rangees = [
    ["Devis", t.devisNom], ["Demande", t.reference], ["Accepté le", t.quand + " (heure de Paris)"],
    ["Par", t.nom], ["E-mail", t.email + " (vérifié par un code envoyé à cette adresse)"], ["Téléphone", t.tel], ["Adresse", t.adresse]
  ];
  for (const [k, v] of rangees) {
    const debut = y;
    P.drawText(propre(k), { x: G, y, size: 9.5, font: gras, color: gris });
    ecrire(v, police, 10, noir, { x: G + 78, max: L - 78 - (y > haut - h - 10 ? 262 : 0) });
    y = Math.min(y, debut - 15);
  }
  y = Math.min(y, haut - h) - 16;
  ecrire("Déclaration du client", gras, 11.5, encre);
  ecrire("« J'ai lu ce devis et je l'accepte : bon pour accord. »", police, 10.5);
  y -= 4;
  ecrire(t.anticipe ? "Le client a demandé que les travaux commencent avant la fin du délai de rétractation. S'il se rétracte ensuite, les travaux déjà réalisés restent dus, en proportion du devis."
                    : "Le client n'a pas demandé que les travaux commencent avant la fin du délai de rétractation : ils ne commenceront pas avant.", police, 10);
  y -= 14;
  ecrire("Droit de rétractation", gras, 11.5, encre);
  ecrire("Le client dispose de 14 jours pour se rétracter, sans motif ni frais : jusqu'au " + t.finLong + " inclus.", gras, 10.5);
  ecrire("Pour l'exercer : bouton « Me rétracter » de la rubrique « Mon projet » sur " + t.site + " (avec la référence " + t.reference +
         "), ou une déclaration claire envoyée par e-mail à " + t.emailEntreprise + (t.adresseEntreprise ? " ou par courrier au " + t.adresseEntreprise : "") +
         ". Un formulaire de rétractation est joint à l'e-mail de confirmation de l'acceptation. En cas de rétractation, un paiement déjà versé est remboursé au plus tard 14 jours après.", police, 10);
  y -= 14;
  ecrire("Preuve de l'acceptation", gras, 11.5, encre);
  ecrire("Les pages qui précèdent sont le devis présenté au client et accepté, auquel ce tampon et cette page ont été ajoutés. Empreinte SHA-256 du devis présenté :", police, 9.5);
  ecrire(t.empreinte, police, 8, gris);
  ecrire("Certificat d'acceptation n° " + t.id + ", envoyé par e-mail au client et à l'entreprise, et conservé dans le dossier de la demande.", police, 9.5);
  doc.setTitle(propre("Devis accepté - " + t.devisNom));
  doc.setSubject(propre("Devis accepté le " + t.quand + " par " + t.nom + " (demande " + t.reference + ")"));
  doc.setProducer("Site " + t.site);
  return await doc.save();
}

/* ======================= Espace chantier : réception des travaux et procès-verbal ======================= *
 * Une page du site réservée à l'entreprise (chantier.html), protégée par un code d'accès (CLE_CHANTIER, créé par
 * installer et envoyé par e-mail à l'entreprise). Sur le chantier, avec le client : la réception des travaux, ses
 * réserves (pièce, description, photos, documents), la date limite de levée ; puis le client signe le procès-verbal
 * avec un code reçu par e-mail. Le procès-verbal en PDF est établi une minute après (tâche preparerDocuments), envoyé
 * au client et à l'entreprise, rangé dans le dossier de la demande ; le client le retrouve dans « Mon projet ».
 * Les données du chantier sont dans le dossier de la demande (NOM_DONNEES_CHANTIER), les photos dans « Chantier ». */
function creerCleChantier_() {
  const hex = Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
  let cle = "";
  for (let i = 0; i < 12; i++) cle += SIGNES.charAt(parseInt(hex.substr(i * 2, 2), 16) % SIGNES.length);
  cle = cle.slice(0, 4) + "-" + cle.slice(4, 8) + "-" + cle.slice(8);
  PropertiesService.getScriptProperties().setProperty("CLE_CHANTIER", cle);
  return cle;
}
function nouvelleCleChantier() {                      // à lancer depuis l'éditeur pour changer le code d'accès (l'ancien ne marche plus)
  const cle = creerCleChantier_();
  MailApp.sendEmail({
    to: DESTINATAIRE, name: NOM + " · site", subject: "Espace chantier : nouveau code d'accès",
    body: "Le code d'accès de l'espace chantier a changé : " + cle + "\n\nEspace chantier : " + SITE + "chantier.html\n\n" +
          "L'ancien code ne fonctionne plus : sur chaque téléphone, entrez le nouveau."
  });
  Logger.log("Nouveau code d'accès envoyé à " + DESTINATAIRE + ".");
}
function entreprise_(d) {                             // le bon code d'accès ; 100 essais manqués par heure au plus
  const cle = PropertiesService.getScriptProperties().getProperty("CLE_CHANTIER");
  if (!cle || dejaTrop_("chantier-echecs", 100, true)) return false;
  const donne = String(d.cle || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (donne && donne === cle.replace(/-/g, "")) return true;
  dejaTrop_("chantier-echecs", 100);
  return false;
}

function actionChantier_(d) {
  if (!entreprise_(d)) return { ok: false, connexion: true, erreur: "Code d'accès incorrect." };
  if (d.action === "chantier-connexion") return { ok: true, entreprise: NOM };
  if (d.action === "chantier-projets") return projetsChantier_();
  const reference = texte_(d.reference, 20).toUpperCase();
  const dem = demandeParReference_(reference);
  if (!dem) return { ok: false, erreur: "Demande introuvable." };
  const dossier = dossierDemande_(reference, dem.dossier);
  if (!dossier) return { ok: false, erreur: "Le dossier Drive de cette demande est introuvable." };
  if (d.action === "chantier-projet") return { ok: true, projet: projet_(reference, dem, dossier) };
  if (d.action === "chantier-fichier-envoi") return envoiFichierChantier_(reference, dossier, d);
  if (d.action === "chantier-vignettes") return vignettesChantier_(reference, dossier, d.ids);
  if (d.action === "chantier-reception") return enregistrerReception_(reference, dossier, d.reception);
  if (d.action === "chantier-reception-code") return codeReception_(reference, dem, dossier);
  if (d.action === "chantier-reception-signer") return signerReception_(reference, dem, dossier, d);
  if (d.action === "chantier-levee") return enregistrerLevee_(reference, dossier, d.levee);
  if (d.action === "chantier-levee-code") return codeLevee_(reference, dem, dossier, d.choix);
  if (d.action === "chantier-levee-signer") return signerLevee_(reference, dem, dossier, d);
  if (d.action === "chantier-reunion") return enregistrerReunion_(reference, dossier, d.reunion);
  if (d.action === "chantier-reunion-envoyer") return envoyerReunion_(reference, dem, dossier, d.reunion);
  if (d.action === "chantier-reunion-abandonner") return abandonnerReunion_(reference, dossier);
  if (d.action === "chantier-factures") return { ok: true, facturesDossier: facturesDossier_(dossier) };
  if (d.action === "chantier-facture-envoyer") return envoyerFacture_(reference, dem, dossier, d.id);
  return { ok: false, erreur: "Action inconnue." };
}

function demandeParReference_(reference) {           // pour l'entreprise : la demande, avec sa seule référence
  if (!FORME_REFERENCE.test(reference)) return null;
  const feuille = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty("FEUILLE")).getSheets()[0];
  const n = feuille.getLastRow() - 1;
  const lignes = n > 0 ? feuille.getRange(2, 1, n, COLONNES.length).getValues() : [];
  const k = lignes.findIndex(l => String(l[0]).toUpperCase() === reference);
  return k < 0 ? null : ligneDemande_(lignes[k], k);
}
function lireJson_(texte) { try { return JSON.parse(texte || "null"); } catch (e) { return null; } }

function projetsChantier_() {                         // les demandes, la plus récente d'abord, avec devis accepté et réception
  const feuille = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty("FEUILLE")).getSheets()[0];
  const n = feuille.getLastRow() - 1;
  const lignes = n > 0 ? feuille.getRange(2, 1, n, COLONNES.length).getValues() : [];
  const props = PropertiesService.getScriptProperties().getProperties();
  const projets = lignes.map((l, k) => {
    const dem = ligneDemande_(l, k);
    if (!FORME_REFERENCE.test(dem.reference)) return null;
    const a = lireJson_(props["acceptation:" + dem.reference]), c = lireJson_(props["chantier:" + dem.reference]);
    return { reference: dem.reference, date: dem.date, nom: dem.nom, commune: dem.commune, cp: dem.cp, statut: dem.statut,
             devis: a && !a.retracte ? { nom: a.devisNom, date: a.date } : null,
             reception: c && c.reception ? Object.assign({ visites: (c.levees || []).length }, c.reception) : null,
             reunions: c && ((c.reunions || []).length || c.reunion) ? { n: (c.reunions || []).length, brouillon: !!c.reunion, prochaine: c.prochaine || "",
                                                                       derniere: (c.reunions || []).length ? c.reunions[c.reunions.length - 1].date : "" } : null,
             factures: c ? (c.factures || []).map(f => f.source).filter((s, k, t) => t.indexOf(s) === k).length : 0 };
  }).filter(Boolean).reverse().slice(0, 400);
  return { ok: true, projets: projets };
}

function projet_(reference, dem, dossier) {
  const c = lireChantier_(reference, dossier).donnees, a = lireAcceptation_(reference), r = c.reception;
  const lien = id => { const f = id && trouver_(() => DriveApp.getFileById(id)); return f ? f.getUrl() : ""; };
  return { reference: reference, nom: dem.nom, email: dem.email, tel: dem.tel, cp: dem.cp, commune: dem.commune, statut: dem.statut,
           date: dem.date, dossierUrl: dossier.getUrl(), pvUrl: r ? lien(r.pvId) : "",
           devis: a && !a.retracte ? { nom: a.devisNom, date: a.date, adresse: a.adresse || "", signataire: a.nom, tel: a.tel || "" } : null,
           reception: r, fichiers: c.fichiers, levee: c.levee, levees: c.levees.map(v => Object.assign({ pvUrl: lien(v.pvId) }, v)),
           reunion: c.reunion, reunions: c.reunions.map(x => Object.assign({ pvUrl: lien(x.pvId) }, x)),
           factures: c.factures.map(f => Object.assign({ url: lien(f.copieId) }, f)), facturesDossier: facturesDossier_(dossier) };
}

/* --- les données du chantier : un fichier JSON dans le dossier de la demande, et un résumé dans les propriétés --- */
function lireChantier_(reference, dossier) {
  const resume = lireJson_(PropertiesService.getScriptProperties().getProperty("chantier:" + reference));
  let fichier = resume && resume.fichierId ? trouver_(() => DriveApp.getFileById(resume.fichierId)) : null;
  if (!fichier || fichier.isTrashed()) {
    const trouves = dossier.getFilesByName(NOM_DONNEES_CHANTIER);
    fichier = null;
    while (trouves.hasNext() && !fichier) { const f = trouves.next(); if (!f.isTrashed()) fichier = f; }
  }
  const donnees = (fichier && lireJson_(fichier.getBlob().getDataAsString("UTF-8"))) || {};
  donnees.fichiers = donnees.fichiers || {};
  donnees.reception = donnees.reception || null;
  donnees.levee = donnees.levee || null;               // la visite de levée des réserves en cours de saisie
  donnees.levees = donnees.levees || [];               // les visites validées par le client
  donnees.reunion = donnees.reunion || null;           // la réunion de chantier en cours de saisie
  donnees.reunions = donnees.reunions || [];           // les réunions dont le compte rendu est envoyé
  donnees.factures = donnees.factures || [];           // les factures envoyées au client (copies dans « Factures envoyées »)
  return { fichier: fichier, donnees: donnees };
}
function ecrireChantier_(reference, dossier, lu) {
  const texte = JSON.stringify(lu.donnees);
  if (lu.fichier) lu.fichier.setContent(texte);
  else lu.fichier = dossier.createFile(NOM_DONNEES_CHANTIER, texte, "application/json");
  const r = lu.donnees.reception;
  PropertiesService.getScriptProperties().setProperty("chantier:" + reference, JSON.stringify({
    fichierId: lu.fichier.getId(),
    reception: r ? { etat: r.signee ? "signee" : "brouillon", date: r.date, delai: r.delai || "",
                     reserves: r.reserves.filter(x => x.texte || x.fichiers.length).length,
                     restantes: r.signee ? r.reserves.filter(x => x.etat !== "levee").length : null,
                     pv: r.pv || "", pvId: r.pvId || "", signeLe: r.signee ? r.signee.date : "" } : null,
    levees: lu.donnees.levees.map(v => ({ id: v.id, date: v.date, levees: v.reserves.filter(x => x.accord).length, refus: v.reserves.filter(x => !x.accord).length,
                                          pv: v.pv || "", pvId: v.pvId || "" })),
    levee: lu.donnees.levee ? "brouillon" : "",
    reunions: lu.donnees.reunions.map(x => ({ id: x.id, n: x.n, date: x.date, pv: x.pv || "", pvId: x.pvId || "" })),
    reunion: lu.donnees.reunion ? "brouillon" : "",
    prochaine: (lu.donnees.reunions.length ? lu.donnees.reunions[lu.donnees.reunions.length - 1].prochaine : "") || "",
    factures: lu.donnees.factures.slice(-30).map(f => ({ source: f.source, copieId: f.copieId, nom: f.nom, date: f.date, avec: f.avec }))
  }));
}
function modifierChantier_(reference, dossier, changer) {   // lire, changer, écrire, sous verrou ; changer renvoie false : rien n'est écrit
  const verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    const lu = lireChantier_(reference, dossier);
    if (changer(lu.donnees) !== false) ecrireChantier_(reference, dossier, lu);
    return lu.donnees;
  } finally {
    verrou.releaseLock();
  }
}
function chantierPublic_(reference) {                 // ce que « Mon projet » montre au client : comptes rendus, réception signée, levées de réserves
  const c = lireJson_(PropertiesService.getScriptProperties().getProperty("chantier:" + reference));
  const signee = !!(c && c.reception && c.reception.etat === "signee"), reunions = (c && c.reunions) || [], factures = (c && c.factures) || [];
  if (!signee && !reunions.length && !factures.length) return null;
  const dernieres = factures.filter((f, k) => !factures.slice(k + 1).some(g => g.source === f.source));   // une facture envoyée deux fois : la dernière copie
  const r = c.reception, attente = x => x === "attente" || x === "en cours";
  return { reception: signee ? { date: r.date, reserves: r.reserves, delai: r.delai, signeLe: r.signeLe, restantes: r.restantes == null ? r.reserves : r.restantes,
                                 pvId: attente(r.pv) ? "" : r.pvId, pv: attente(r.pv) ? "attente" : "" } : null,
           levees: signee ? (c.levees || []).map(v => ({ date: v.date, levees: v.levees, refus: v.refus, pvId: attente(v.pv) ? "" : v.pvId, pv: attente(v.pv) ? "attente" : "" })) : [],
           reunions: reunions.map(x => ({ n: x.n, date: x.date, pvId: attente(x.pv) ? "" : x.pvId, pv: attente(x.pv) ? "attente" : "" })),
           prochaine: c.prochaine || "",
           factures: dernieres.reverse().map(f => ({ id: f.copieId, nom: f.nom, date: f.date })) };
}
function sousDossier_(parent, nom) {
  const trouves = parent.getFoldersByName(nom);
  while (trouves.hasNext()) { const d = trouves.next(); if (!d.isTrashed()) return d; }
  return parent.createFolder(nom);
}

/* --- photos et documents des réserves --- */
function envoiFichierChantier_(reference, dossier, d) {
  const type = String(d.type || ""), photo = /^image\/(jpeg|png)$/.test(type);
  if (!photo && type !== "application/pdf") return { ok: false, erreur: "Seules les photos (JPEG, PNG) et les documents PDF sont acceptés." };
  const octets = Utilities.base64Decode(String(d.donnees || ""));
  if (!octets.length || octets.length > 15 * 1024 * 1024) return { ok: false, erreur: "Fichier vide ou trop lourd (15 Mo au plus)." };
  const maintenant = new Date(), chantier = sousDossier_(dossier, "Chantier");
  const extension = photo ? (type === "image/png" ? ".png" : ".jpg") : ".pdf";
  const nom = ({ levee: "Levée ", reunion: "Réunion " }[d.etape] || "Réception ") + Utilities.formatDate(maintenant, "Europe/Paris", "yyyy-MM-dd HH'h'mm ss") + " - " +
              (propre_(texte_(d.nom, 80)).replace(/\.[A-Za-z0-9]{2,5}$/, "") || (photo ? "photo" : "document")) + extension;
  const f = chantier.createFile(Utilities.newBlob(octets, type, nom));
  let vignette = null;
  if (photo && d.vignette) {
    const v = Utilities.base64Decode(String(d.vignette));
    if (v.length && v.length < 800 * 1024) vignette = sousDossier_(chantier, "Vignettes").createFile(Utilities.newBlob(v, "image/jpeg", nom)).getId();
  }
  const info = { nom: nom, type: photo ? "photo" : "document", mime: type, vignette: vignette,
                 empreinte: hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, octets)), taille: octets.length, date: maintenant.toISOString() };
  modifierChantier_(reference, dossier, c => { c.fichiers[f.getId()] = info; });
  return { ok: true, fichier: Object.assign({ id: f.getId() }, info) };
}
function vignettesChantier_(reference, dossier, ids) {   // les petites images des photos, pour les montrer sur le téléphone
  const c = lireChantier_(reference, dossier).donnees, vignettes = {};
  (Array.isArray(ids) ? ids : []).slice(0, 40).map(String).forEach(id => {
    const info = c.fichiers[id];
    if (!info || info.type !== "photo") return;
    const f = trouver_(() => DriveApp.getFileById(info.vignette || id));
    if (f && f.getSize() < 2 * 1024 * 1024) vignettes[id] = Utilities.base64Encode(f.getBlob().getBytes());
  });
  return { ok: true, vignettes: vignettes };
}

/* --- la réception : brouillon, code, signature --- */
function nettoyerReception_(r, fichiers) {
  r = r || {};
  const jour = x => /^\d{4}-\d{2}-\d{2}$/.test(String(x || "")) ? String(x) : "";
  return {
    date: jour(r.date) || Utilities.formatDate(new Date(), "Europe/Paris", "yyyy-MM-dd"),
    representant: texte_(r.representant, 80).replace(/\s+/g, " "), adresse: texte_(r.adresse, 200).replace(/\s+/g, " "), delai: jour(r.delai),
    reserves: (Array.isArray(r.reserves) ? r.reserves : []).slice(0, MAX_RESERVES).map(x => ({
      id: String(x && x.id || "").replace(/[^\w-]/g, "").slice(0, 40) || Utilities.getUuid().slice(0, 8),
      piece: texte_(x && x.piece, 80).replace(/\s+/g, " "), texte: texte_(x && x.texte, 2000),
      fichiers: (Array.isArray(x && x.fichiers) ? x.fichiers : []).map(String).filter(id => fichiers[id]).slice(0, MAX_FICHIERS_RESERVE)
    })),
    facture: idFacture_(r.facture), modifie: new Date().toISOString()
  };
}
function enregistrerReception_(reference, dossier, brouillon) {
  let refus = "";
  const c = modifierChantier_(reference, dossier, c => {
    if (c.reception && c.reception.signee) { refus = "La réception est déjà signée : elle ne peut plus être modifiée."; return false; }
    c.reception = nettoyerReception_(brouillon, c.fichiers);
  });
  return refus ? { ok: false, signee: true, erreur: refus, reception: c.reception } : { ok: true, modifie: c.reception.modifie };
}
function receptionASigner_(reference, dem, c) {      // le contenu signé : un texte, et son empreinte SHA-256
  const r = c.reception;
  if (!r) return { erreur: "Enregistrez d'abord la réception." };
  const reserves = r.reserves.filter(x => x.texte || x.fichiers.length);
  const vide = reserves.findIndex(x => x.texte.length < 3);
  if (vide >= 0) return { erreur: "Décrivez la réserve n° " + (vide + 1) + "." };
  if (!r.representant) return { erreur: "Indiquez qui représente l'entreprise." };
  if (r.adresse.length < 5) return { erreur: "Indiquez l'adresse du chantier." };
  if (reserves.length && (!r.delai || r.delai < r.date)) return { erreur: "Indiquez la date limite de levée des réserves (après la date de réception)." };
  const a = lireAcceptation_(reference);
  const lignes = [
    "PROCÈS-VERBAL DE RÉCEPTION DES TRAVAUX", "Demande : " + reference,
    "Entreprise : " + IDENTITE + ", représentée par " + r.representant,
    "Maître de l'ouvrage : " + dem.nom + " · " + dem.email + (dem.tel ? " · " + dem.tel : ""),
    "Adresse du chantier : " + r.adresse,
    a && !a.retracte ? "Devis accepté : " + a.devisNom + ", le " + quand_(new Date(a.date)) : "Devis : celui de la demande " + reference,
    "Réception prononcée le " + jourLong_(r.date),
    reserves.length ? "Avec " + reserves.length + " réserve(s), à lever au plus tard le " + jourLong_(r.delai) : "Sans réserves"
  ];
  reserves.forEach((x, k) => {
    lignes.push("Réserve n° " + (k + 1) + (x.piece ? " · " + x.piece : "") + " : " + x.texte);
    x.fichiers.forEach(id => lignes.push("  " + c.fichiers[id].nom + " (SHA-256 " + c.fichiers[id].empreinte + ")"));
  });
  const texte = lignes.join("\n");
  return { reserves: reserves.map((x, k) => Object.assign({ n: k + 1, etat: "ouverte" }, x)), texte: texte,
           empreinte: hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texte, Utilities.Charset.UTF_8)) };
}
function codeReception_(reference, dem, dossier) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(dem.email)) return { ok: false, erreur: "La demande n'a pas d'adresse e-mail valable : le client ne peut pas recevoir de code." };
  const c = lireChantier_(reference, dossier).donnees;
  if (c.reception && c.reception.signee) return { ok: true, signee: true, reception: c.reception };
  const p = receptionASigner_(reference, dem, c);
  if (p.erreur) return { ok: false, erreur: p.erreur };
  if (c.reception.facture && !facturesDe_(dossier).factures.some(f => f.getId() === c.reception.facture)) return factureManquante_(dossier);
  if (dejaTrop_("codes-pv:" + reference, 5) || dejaTrop_("codes", 100)) return { ok: false, erreur: "Trop de codes demandés : réessayez dans une heure." };
  const code = nouveauCode_(), n = p.reserves.length;
  CacheService.getScriptCache().put("code-pv:" + reference, JSON.stringify({ code: code, empreinte: p.empreinte, essais: 0,
    envoye: new Date().toISOString(), expire: Date.now() + 15 * 60000 }), 15 * 60);
  MailApp.sendEmail({
    to: dem.email, replyTo: DESTINATAIRE, name: NOM,
    subject: NOM + " · votre code pour signer le procès-verbal de réception des travaux (demande " + reference + ")",
    body: ["Bonjour " + dem.nom + ",", "",
           "Votre code pour signer le procès-verbal de réception de vos travaux (" + (n ? "avec " + n + " réserve" + (n > 1 ? "s" : "") : "sans réserves") + ") : " +
           code.slice(0, 3) + " " + code.slice(3),
           "Il est valable 15 minutes. Saisissez-le vous-même : ne le communiquez à personne, ni par téléphone ni par message.", "",
           "Si vous n'êtes pas en train de réceptionner vos travaux avec " + NOM + ", ignorez cet e-mail : rien n'est signé sans ce code.", "",
           NOM + " · " + TELEPHONE].join("\n")
  });
  return { ok: true, email: dem.email };
}
function controlerCode_(cle, code) {                  // le code à 6 chiffres envoyé par e-mail : 15 minutes, 5 essais
  const cache = CacheService.getScriptCache(), attendu = lireJson_(cache.get(cle));
  if (!attendu || attendu.expire < Date.now()) return { refus: { ok: false, nouveauCode: true, erreur: "Ce code n'est plus valable : demandez-en un nouveau." } };
  if (String(code || "").replace(/\D/g, "") !== attendu.code) {
    attendu.essais++;
    if (attendu.essais >= 5) { cache.remove(cle); return { refus: { ok: false, nouveauCode: true, erreur: "Code incorrect 5 fois : demandez un nouveau code." } }; }
    cache.put(cle, JSON.stringify(attendu), Math.max(1, Math.round((attendu.expire - Date.now()) / 1000)));
    return { refus: { ok: false, erreur: "Code incorrect : vérifiez-le dans l'e-mail reçu (encore " + (5 - attendu.essais) + " essai" + (attendu.essais < 4 ? "s" : "") + ")." } };
  }
  return { attendu: attendu };
}
function signerReception_(reference, dem, dossier, d) {
  const cle = "code-pv:" + reference, k = controlerCode_(cle, d.code);
  if (k.refus) return k.refus;
  const attendu = k.attendu, nom = texte_(d.nom, 120).replace(/\s+/g, " ");
  if (d.accord !== true || nom.length < 2) return { ok: false, erreur: "Le client doit cocher la déclaration et indiquer ses nom et prénom." };
  const verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  let c, facture = null, manquee = false;
  try {
    const lu = lireChantier_(reference, dossier);
    c = lu.donnees;
    if (c.reception && c.reception.signee) return { ok: true, reception: c.reception, factures: c.factures };
    const p = receptionASigner_(reference, dem, c);
    if (p.erreur) return { ok: false, erreur: p.erreur };
    if (p.empreinte !== attendu.empreinte) {
      CacheService.getScriptCache().remove(cle);
      return { ok: false, nouveauCode: true, erreur: "La réception a été modifiée après l'envoi du code : demandez un nouveau code." };
    }
    CacheService.getScriptCache().remove(cle);
    const r = c.reception;
    r.reserves = p.reserves;                          // figées et numérotées
    r.signee = { id: Utilities.getUuid(), date: new Date().toISOString(), nom: nom, email: dem.email, tel: dem.tel,
                 codeEnvoye: attendu.envoye, empreinte: p.empreinte, texte: p.texte, navigateur: texte_(d.navigateur, 300) };
    r.pv = "attente";
    if (r.facture) {                                  // la facture choisie part avec le procès-verbal ; si elle manque, la signature reste valable
      try { facture = copierFacture_(reference, dem, dossier, r.facture, "pv"); } catch (err) { console.error("Facture " + reference + " : " + err); }
      if (facture) c.factures.push(facture); else manquee = true;
    }
    delete r.facture;
    ecrireChantier_(reference, dossier, lu);
    PropertiesService.getScriptProperties().setProperty("pv:" + reference, JSON.stringify({ etat: "attente", essais: 0 }));
  } finally {
    verrou.releaseLock();
  }
  majTableau_(reference, c.reception.reserves.length ? "Réception avec réserves" : "Terminé", s => s !== "Sans suite",
              texteReception_(c, "procès-verbal en préparation"), dossier.getUrl(), "Réception");
  programmerDocuments_();
  if (facture) majFactures_(reference, c);
  console.log("Réception signée (" + reference + ")");
  return { ok: true, reception: c.reception, factures: c.factures,
           avertissement: manquee ? "La facture choisie n'a pas pu être jointe : envoyez-la depuis la carte « Factures »." : "" };
}
function texteReception_(c, fin) {                    // la colonne « Réception » du tableau
  const r = c.reception, n = r.reserves.length, levees = r.reserves.filter(x => x.etat === "levee").length, reste = n - levees;
  const jour = iso => Utilities.formatDate(new Date(iso + "T12:00:00Z"), "UTC", "dd/MM/yyyy"), s = k => k > 1 ? "s" : "";
  const derniere = (c.levees || []).length ? c.levees[c.levees.length - 1] : null;
  let t = "Réception le " + jour(r.date) + " · ";
  if (!n) t += "sans réserves";
  else if (!levees) t += n + " réserve" + s(n) + " à lever avant le " + jour(r.delai);
  else if (!reste) t += (n > 1 ? "les " + n + " réserves sont levées" : "la réserve est levée") + " (visite du " + jour(derniere.date) + ")";
  else t += n + " réserves : " + levees + " levée" + s(levees) + (derniere ? " (visite du " + jour(derniere.date) + ")" : "") + ", " + reste + " à lever avant le " + jour(r.delai);
  return t + (fin ? " · " + fin : "");
}

/* --- la levée des réserves : la visite (brouillon), le code, la validation par le client ---
   Sur une réception signée, l'entreprise marque les réserves reprises (travaux réalisés, photos après travaux).
   Le client les vérifie avec elle et, pour chacune, valide la levée ou non (avec sa remarque) ; il confirme avec un code
   reçu par e-mail. Chaque visite donne un procès-verbal de levée des réserves ; une réserve non validée reste ouverte. */
function jourIso_(x) { return /^\d{4}-\d{2}-\d{2}$/.test(String(x || "")) ? String(x) : ""; }
function nettoyerLevee_(l, c) {
  l = l || {};
  const src = l.reserves && typeof l.reserves === "object" && !Array.isArray(l.reserves) ? l.reserves : {}, reserves = {};
  c.reception.reserves.filter(x => x.etat !== "levee").forEach(x => {
    const y = src[x.id];
    if (!y || typeof y !== "object") return;
    reserves[x.id] = { commentaire: texte_(y.commentaire, 2000),
                       fichiers: (Array.isArray(y.fichiers) ? y.fichiers : []).map(String).filter(id => c.fichiers[id]).slice(0, MAX_FICHIERS_RESERVE) };
  });
  return { date: jourIso_(l.date) || Utilities.formatDate(new Date(), "Europe/Paris", "yyyy-MM-dd"),
           representant: texte_(l.representant, 80).replace(/\s+/g, " "), reserves: reserves, facture: idFacture_(l.facture), modifie: new Date().toISOString() };
}
function enregistrerLevee_(reference, dossier, brouillon) {
  let refus = "";
  const c = modifierChantier_(reference, dossier, c => {
    if (!c.reception || !c.reception.signee) { refus = "La réception des travaux n'est pas encore signée."; return false; }
    if (!c.reception.reserves.some(x => x.etat !== "levee")) { refus = "Toutes les réserves sont déjà levées."; return false; }
    c.levee = nettoyerLevee_(brouillon, c);
  });
  return refus ? { ok: false, erreur: refus } : { ok: true, modifie: c.levee.modifie };
}
function leveeASigner_(reference, dem, c, choix) {    // le contenu validé : un texte, et son empreinte SHA-256
  const r = c.reception, l = c.levee;
  if (!r || !r.signee) return { erreur: "La réception des travaux n'est pas encore signée." };
  if (!l) return { erreur: "Enregistrez d'abord la levée des réserves." };
  const proposees = r.reserves.filter(x => x.etat !== "levee" && l.reserves[x.id]);
  if (!proposees.length) return { erreur: "Marquez au moins une réserve comme levée." };
  const vide = proposees.find(x => l.reserves[x.id].commentaire.length < 3);
  if (vide) return { erreur: "Indiquez les travaux réalisés pour la réserve n° " + vide.n + "." };
  if (!l.representant) return { erreur: "Indiquez qui représente l'entreprise." };
  if (l.date < r.date) return { erreur: "La visite de levée ne peut pas avoir lieu avant la réception." };
  choix = choix && typeof choix === "object" ? choix : {};
  const sansChoix = proposees.find(x => !choix[x.id] || typeof choix[x.id].accord !== "boolean");
  if (sansChoix) return { erreur: "Le client indique, pour chaque réserve, s'il valide sa levée (réserve n° " + sansChoix.n + ")." };
  const reserves = proposees.map(x => ({
    id: x.id, n: x.n, piece: x.piece, texte: x.texte, fichiersReception: x.fichiers.slice(), commentaire: l.reserves[x.id].commentaire,
    fichiers: l.reserves[x.id].fichiers.slice(), accord: choix[x.id].accord, remarque: choix[x.id].accord ? "" : texte_(choix[x.id].remarque, 500)
  }));
  const sans = reserves.find(x => !x.accord && x.remarque.length < 3);
  if (sans) return { erreur: "Le client indique pourquoi il ne valide pas la levée de la réserve n° " + sans.n + "." };
  const lignes = ["PROCÈS-VERBAL DE LEVÉE DES RÉSERVES", "Demande : " + reference,
    "Entreprise : " + IDENTITE + ", représentée par " + l.representant,
    "Maître de l'ouvrage : " + dem.nom + " · " + dem.email + (dem.tel ? " · " + dem.tel : ""),
    "Adresse du chantier : " + r.adresse,
    "Réception des travaux du " + jourLong_(r.date) + ", procès-verbal signé le " + quand_(new Date(r.signee.date)),
    "Visite de levée des réserves du " + jourLong_(l.date)];
  reserves.forEach(x => {
    lignes.push("Réserve n° " + x.n + (x.piece ? " · " + x.piece : "") + " : " + x.texte);
    lignes.push("  Travaux réalisés : " + x.commentaire);
    x.fichiers.forEach(id => lignes.push("  " + c.fichiers[id].nom + " (SHA-256 " + c.fichiers[id].empreinte + ")"));
    lignes.push("  " + (x.accord ? "Levée validée par le maître de l'ouvrage" : "Levée non validée par le maître de l'ouvrage : " + x.remarque));
  });
  const texte = lignes.join("\n");
  return { reserves: reserves, texte: texte, empreinte: hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texte, Utilities.Charset.UTF_8)) };
}
function codeLevee_(reference, dem, dossier, choix) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(dem.email)) return { ok: false, erreur: "La demande n'a pas d'adresse e-mail valable : le client ne peut pas recevoir de code." };
  const c = lireChantier_(reference, dossier).donnees;
  const p = leveeASigner_(reference, dem, c, choix);
  if (p.erreur) return { ok: false, erreur: p.erreur };
  if (c.levee.facture && !facturesDe_(dossier).factures.some(f => f.getId() === c.levee.facture)) return factureManquante_(dossier);
  if (dejaTrop_("codes-pvl:" + reference, 5) || dejaTrop_("codes", 100)) return { ok: false, erreur: "Trop de codes demandés : réessayez dans une heure." };
  const code = nouveauCode_(), n = p.reserves.length, oui = p.reserves.filter(x => x.accord).length, gardes = {};
  p.reserves.forEach(x => { gardes[x.id] = { accord: x.accord, remarque: x.remarque }; });
  CacheService.getScriptCache().put("code-levee:" + reference, JSON.stringify({ code: code, empreinte: p.empreinte, choix: gardes, essais: 0,
    envoye: new Date().toISOString(), expire: Date.now() + 15 * 60000 }), 15 * 60);
  MailApp.sendEmail({
    to: dem.email, replyTo: DESTINATAIRE, name: NOM,
    subject: NOM + " · votre code pour valider la levée des réserves (demande " + reference + ")",
    body: ["Bonjour " + dem.nom + ",", "",
           "Votre code pour valider la levée des réserves de vos travaux (" + (oui === n ? (n > 1 ? "les " + n + " réserves présentées" : "la réserve présentée") + " : levée validée"
             : oui + " levée" + (oui > 1 ? "s" : "") + " validée" + (oui > 1 ? "s" : "") + " sur " + n + " réserves présentées") + ") : " + code.slice(0, 3) + " " + code.slice(3),
           "Il est valable 15 minutes. Saisissez-le vous-même : ne le communiquez à personne, ni par téléphone ni par message.", "",
           "Si vous n'êtes pas en train de vérifier vos travaux avec " + NOM + ", ignorez cet e-mail : rien n'est validé sans ce code.", "",
           NOM + " · " + TELEPHONE].join("\n")
  });
  return { ok: true, email: dem.email };
}
function signerLevee_(reference, dem, dossier, d) {
  const cle = "code-levee:" + reference, k = controlerCode_(cle, d.code);
  if (k.refus) return k.refus;
  const attendu = k.attendu, nom = texte_(d.nom, 120).replace(/\s+/g, " ");
  if (d.accord !== true || nom.length < 2) return { ok: false, erreur: "Le client doit cocher la déclaration et indiquer ses nom et prénom." };
  const verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  let c, v, facture = null, manquee = false;
  try {
    const lu = lireChantier_(reference, dossier);
    c = lu.donnees;
    const p = leveeASigner_(reference, dem, c, attendu.choix);
    if (p.erreur) return { ok: false, erreur: p.erreur };
    if (p.empreinte !== attendu.empreinte) {
      CacheService.getScriptCache().remove(cle);
      return { ok: false, nouveauCode: true, erreur: "La levée des réserves a été modifiée après l'envoi du code : demandez un nouveau code." };
    }
    CacheService.getScriptCache().remove(cle);
    v = { id: Utilities.getUuid(), n: c.levees.length + 1, date: c.levee.date, representant: c.levee.representant, reserves: p.reserves, pv: "attente",
          signee: { id: Utilities.getUuid(), date: new Date().toISOString(), nom: nom, email: dem.email, tel: dem.tel, codeEnvoye: attendu.envoye,
                    empreinte: p.empreinte, texte: p.texte, navigateur: texte_(d.navigateur, 300) } };
    p.reserves.forEach(x => {
      const y = c.reception.reserves.find(z => z.id === x.id);
      if (x.accord) { y.etat = "levee"; y.levee = { visite: v.id, date: v.date }; delete y.refus; }
      else y.refus = { visite: v.id, date: v.date, remarque: x.remarque };
    });
    if (c.levee.facture) {
      try { facture = copierFacture_(reference, dem, dossier, c.levee.facture, "pvl:" + v.id); } catch (err) { console.error("Facture " + reference + " : " + err); }
      if (facture) c.factures.push(facture); else manquee = true;
    }
    c.levees.push(v);
    c.levee = null;
    ecrireChantier_(reference, dossier, lu);
    PropertiesService.getScriptProperties().setProperty("pvl:" + reference + ":" + v.id, JSON.stringify({ etat: "attente", essais: 0 }));
  } finally {
    verrou.releaseLock();
  }
  const reste = c.reception.reserves.filter(x => x.etat !== "levee").length;
  majTableau_(reference, reste ? "Réception avec réserves" : "Terminé", s => s !== "Sans suite", texteReception_(c, "PV de levée en préparation"), dossier.getUrl(), "Réception");
  programmerDocuments_();
  if (facture) majFactures_(reference, c);
  console.log("Levée des réserves validée (" + reference + ", visite " + v.n + ")");
  return { ok: true, reception: c.reception, levees: c.levees, factures: c.factures,
           avertissement: manquee ? "La facture choisie n'a pas pu être jointe : envoyez-la depuis la carte « Factures »." : "" };
}

/* --- les procès-verbaux (réception, levée des réserves) et les comptes rendus de réunion en PDF, établis par la tâche preparerDocuments --- */
const PV_GENRES = {
  pv: { cible: c => c.reception, donnees: (reference, dem, c) => donneesPv_(reference, dem, c), pdf: (P, t) => pvPdf_(P, t), html: t => pvHtml_(t),
        nom: reference => "PV de réception - " + reference + ".pdf", colonne: "Réception", texte: c => texteReception_(c, "procès-verbal"),
        envoyer: (a, b, d, t, f) => envoyerPv_(a, b, d, t, f),
        description: t => "Procès-verbal de réception signé le " + t.signature.quand + " par " + t.signature.nom + ". Empreinte SHA-256 du contenu signé : " + t.empreinte },
  pvl: { cible: (c, id) => c.levees.find(v => v.id === id), donnees: (reference, dem, c, v) => donneesLevee_(reference, dem, c, v),
         pdf: (P, t) => pvLeveePdf_(P, t), html: t => pvLeveeHtml_(t), colonne: "Réception", texte: c => texteReception_(c, "PV de levée"),
         envoyer: (a, b, d, t, f) => envoyerPvLevee_(a, b, d, t, f),
         nom: (reference, t) => "PV de levée des réserves - " + reference + " - visite " + t.visite.n + ".pdf",
         description: t => "Procès-verbal de levée des réserves validé le " + t.signature.quand + " par " + t.signature.nom + ". Empreinte SHA-256 du contenu validé : " + t.empreinte },
  cr: { cible: (c, id) => c.reunions.find(x => x.id === id), donnees: (reference, dem, c, x) => donneesCr_(reference, dem, c, x),
        pdf: (P, t) => crPdf_(P, t), html: t => crHtml_(t), colonne: "Chantier", texte: c => texteChantier_(c, ""),
        envoyer: (a, b, d, t, f) => envoyerCr_(a, b, d, t, f),
        nom: (reference, t) => "Compte rendu de chantier - " + reference + " - réunion " + t.reunion.n + ".pdf",
        description: t => "Compte rendu de la réunion de chantier n° " + t.reunion.n + " du " + t.reunion.date + ", établi par " + t.representant + ", envoyé le " + t.reunion.envoyee + "." }
};
async function pvEnAttente_() {
  const props = PropertiesService.getScriptProperties();
  const cles = props.getKeys().filter(k => /^(pvl?|cr):/.test(k));
  let PDFLib = null, faits = 0;
  for (const cle of cles) {
    if (faits >= 3) break;                               // le reste à la prochaine fois
    const morceaux = cle.split(":"), G = PV_GENRES[morceaux[0]], reference = morceaux[1], visite = morceaux[2] || "";
    if (!G) continue;
    const etat = reserverPv_(cle);
    if (!etat) continue;
    faits++;
    try {
      const dem = demandeParReference_(reference), dossier = dem && dossierDemande_(reference, dem.dossier);
      if (!dossier) throw new Error("dossier de la demande introuvable");
      const c = lireChantier_(reference, dossier).donnees, cible = G.cible(c, visite);
      if (!cible || !(cible.signee || cible.envoyee)) throw new Error("procès-verbal non signé");
      const t = G.donnees(reference, dem, c, cible);
      let octets = null, raison = "";
      try {
        PDFLib = PDFLib || chargerPdfLib_();
        octets = await G.pdf(PDFLib, t);
      } catch (err) {
        raison = String(err && err.message || err);
        console.error("Procès-verbal " + reference + " : " + raison);
        if (etat.essais < 2 && /pdf-lib indisponible/.test(raison)) { props.setProperty(cle, JSON.stringify({ etat: "attente", essais: etat.essais })); continue; }
      }
      const nom = G.nom(reference, t);
      const blob = octets ? Utilities.newBlob(Array.from(new Int8Array(octets.buffer, octets.byteOffset, octets.byteLength)), MimeType.PDF, nom)
                          : pdf_(nom, G.html(t));        // sans pdf-lib : le même procès-verbal, sans les photos
      const fichier = dossier.createFile(blob);
      fichier.setDescription(G.description(t));
      const apres = modifierChantier_(reference, dossier, x => { const y = G.cible(x, visite); y.pvId = fichier.getId(); y.pv = octets ? "fait" : "sans photos"; });
      props.setProperty(cle, JSON.stringify({ etat: "fait", essais: etat.essais }));
      majTableau_(reference, "", () => false, G.texte(apres), fichier.getUrl(), G.colonne);
      G.envoyer(reference, dem, dossier, t, fichier);
    } catch (err) {
      console.error("Procès-verbal " + reference + " : " + err);
      props.setProperty(cle, JSON.stringify({ etat: etat.essais >= 4 ? "echec" : "attente", essais: etat.essais, erreur: String(err).slice(0, 300) }));
    }
  }
}
function reserverPv_(cle) {                           // un procès-verbal à établir : pris sous verrou
  const verrou = LockService.getScriptLock();
  if (!verrou.tryLock(20000)) return null;
  try {
    const props = PropertiesService.getScriptProperties(), e = lireJson_(props.getProperty(cle));
    if (!e || !(e.etat === "attente" || (e.etat === "en cours" && Date.now() - new Date(e.depuis) > 15 * 60000))) return null;
    const pris = { etat: "en cours", depuis: new Date().toISOString(), essais: (e.essais || 0) + 1 };
    props.setProperty(cle, JSON.stringify(pris));
    return pris;
  } finally {
    verrou.releaseLock();
  }
}
function jourCourt_(iso) { return iso ? Utilities.formatDate(new Date(iso + "T12:00:00Z"), "UTC", "dd/MM/yyyy") : ""; }
function donneesCommunes_(reference, dem, c, adresse) {   // ce que les procès-verbaux ont en commun : les parties, le devis, les garanties
  const r = c.reception, a = lireAcceptation_(reference);
  const ans = k => { const x = r.date.split("-").map(Number); return Utilities.formatDate(new Date(Date.UTC(x[0] + k, x[1] - 1, x[2], 12)), "UTC", "dd/MM/yyyy"); };
  return {
    reference: reference, entreprise: IDENTITE, site: SITE.replace(/^https:\/\//, "").replace(/\/$/, ""), contact: DESTINATAIRE + " · " + TELEPHONE,
    client: { nom: dem.nom, email: dem.email, tel: dem.tel || (a && a.tel) || "", adresse: (a && !a.retracte && a.adresse) || "" },
    adresse: adresse || (r && r.adresse) || (a && !a.retracte && a.adresse) || "", devis: a && !a.retracte ? a.devisNom + ", accepté le " + quand_(new Date(a.date)) : "",
    garanties: r ? { parfait: ans(1), biennale: ans(2), decennale: ans(10) } : null, assurance: ASSURANCE_DECENNALE
  };
}
function photosPv_(c, ids) {                          // les vignettes des photos, pour le PDF
  return ids.filter(id => c.fichiers[id] && c.fichiers[id].type === "photo").map(id => {
    const f = trouver_(() => DriveApp.getFileById(c.fichiers[id].vignette || id));
    return { nom: c.fichiers[id].nom, octets: f ? new Uint8Array(f.getBlob().getBytes()) : null, type: f ? f.getMimeType() : "" };
  });
}
function documentsPv_(c, ids) { return ids.filter(id => c.fichiers[id] && c.fichiers[id].type !== "photo").map(id => c.fichiers[id].nom); }
function signaturePv_(s) { return { nom: s.nom, email: s.email, quand: quand_(new Date(s.date)), code: quand_(new Date(s.codeEnvoye)) }; }
function donneesPv_(reference, dem, c) {              // tout ce qu'il faut pour écrire le procès-verbal de réception
  const r = c.reception;
  return Object.assign(donneesCommunes_(reference, dem, c), {
    representant: r.representant, date: jourCourt_(r.date), dateLong: jourLong_(r.date), delai: jourCourt_(r.delai), delaiLong: r.delai ? jourLong_(r.delai) : "",
    reserves: r.reserves.map(x => ({ n: x.n, piece: x.piece, texte: x.texte, photos: photosPv_(c, x.fichiers), documents: documentsPv_(c, x.fichiers) })),
    signature: signaturePv_(r.signee), empreinte: r.signee.empreinte, id: r.signee.id, factures: facturesAvec_(c, "pv")
  });
}
function donneesLevee_(reference, dem, c, v) {        // tout ce qu'il faut pour écrire le procès-verbal de levée des réserves
  const r = c.reception, levees = {};
  c.levees.filter(w => w.n <= v.n).forEach(w => w.reserves.forEach(x => { if (x.accord) levees[x.id] = true; }));   // l'état après cette visite
  return Object.assign(donneesCommunes_(reference, dem, c), {
    representant: v.representant,
    reception: { date: jourCourt_(r.date), dateLong: jourLong_(r.date), signeLe: quand_(new Date(r.signee.date)), total: r.reserves.length,
                 delai: jourCourt_(r.delai), delaiLong: r.delai ? jourLong_(r.delai) : "" },
    visite: { n: v.n, date: jourCourt_(v.date), dateLong: jourLong_(v.date) },
    reserves: v.reserves.map(x => ({ n: x.n, piece: x.piece, texte: x.texte, commentaire: x.commentaire, accord: x.accord, remarque: x.remarque,
                                     avant: photosPv_(c, x.fichiersReception), apres: photosPv_(c, x.fichiers), documents: documentsPv_(c, x.fichiers) })),
    restantes: r.reserves.filter(x => !levees[x.id]).map(x => ({ n: x.n, piece: x.piece, texte: x.texte })),
    signature: signaturePv_(v.signee), empreinte: v.signee.empreinte, id: v.signee.id, factures: facturesAvec_(c, "pvl:" + v.id)
  });
}
function envoyerPv_(reference, dem, dossier, t, fichier) {
  const n = t.reserves.length, fa = facturesJointes_(t), pieces = [fichier.getBlob()].concat(fa.pieces);
  envoyer_({
    to: dem.email, replyTo: DESTINATAIRE, name: NOM, attachments: pieces,
    subject: NOM + " · procès-verbal de réception de vos travaux (demande " + reference + ")",
    body: ["Bonjour " + dem.nom + ",", "",
           "Vous avez signé le " + t.signature.quand + " le procès-verbal de réception de vos travaux, " + (n ? "avec " + n + " réserve" + (n > 1 ? "s" : "") : "sans réserves") + ".",
           "Vous le trouverez en pièce jointe ; il reste aussi sur notre site, rubrique « Mon projet » :", SITE + "?ref=" + reference + "#contact", "",
           fa.client, fa.client ? "" : null,
           n ? "Les réserves seront levées au plus tard le " + t.delaiLong + " : nous vous contacterons pour la visite de levée des réserves." : null,
           "La réception fait courir vos garanties : parfait achèvement jusqu'au " + t.garanties.parfait + ", bon fonctionnement jusqu'au " +
           t.garanties.biennale + ", décennale jusqu'au " + t.garanties.decennale + ".", "",
           "Pour toute question, répondez simplement à cet e-mail, ou appelez-nous au " + TELEPHONE + ".", "", "À bientôt,", NOM].filter(l => l !== null).join("\n")
  });
  envoyer_({
    to: DESTINATAIRE, replyTo: dem.email, name: NOM + " · site", attachments: pieces,
    subject: reference + " · Réception signée par " + t.signature.nom + (n ? " · " + n + " réserve" + (n > 1 ? "s" : "") : " · sans réserves"),
    body: [t.signature.nom + " a signé le procès-verbal de réception le " + t.signature.quand + " (demande " + reference + "), " +
           (n ? "avec " + n + " réserve" + (n > 1 ? "s" : "") + ", à lever au plus tard le " + t.delaiLong + "." : "sans réserves."), "",
           t.reserves.map(x => "Réserve n° " + x.n + (x.piece ? " · " + x.piece : "") + " : " + x.texte).join("\n"), "",
           "Le procès-verbal est joint, et rangé dans le dossier de la demande, avec les photos (dossier « Chantier ») :", dossier.getUrl(), "",
           fa.entreprise, fa.entreprise ? "" : null,
           "Espace chantier, pour la levée des réserves : " + SITE + "chantier.html#" + reference].filter(l => l !== null).join("\n")
  });
}
function envoyerPvLevee_(reference, dem, dossier, t, fichier) {
  const fa = facturesJointes_(t), pieces = [fichier.getBlob()].concat(fa.pieces), oui = t.reserves.filter(x => x.accord), non = t.reserves.filter(x => !x.accord), reste = t.restantes.length;
  const numeros = l => l.map(x => "n° " + x.n + (x.piece ? " (" + x.piece + ")" : "")).join(", ");
  envoyer_({
    to: dem.email, replyTo: DESTINATAIRE, name: NOM, attachments: pieces,
    subject: NOM + " · procès-verbal de levée des réserves (demande " + reference + ")",
    body: ["Bonjour " + dem.nom + ",", "",
           "Vous avez validé le " + t.signature.quand + " la levée des réserves de vos travaux (visite du " + t.visite.dateLong + ").",
           oui.length ? "Réserve" + (oui.length > 1 ? "s" : "") + " levée" + (oui.length > 1 ? "s" : "") + " : " + numeros(oui) + "." : null,
           non.length ? "Levée non validée : " + non.map(x => "n° " + x.n + " (votre remarque : " + x.remarque + ")").join(" ; ") + ". Nous revenons vers vous pour la reprendre." : null,
           reste ? "Il reste " + reste + " réserve" + (reste > 1 ? "s" : "") + " à lever : nous vous recontactons pour une nouvelle visite."
                 : "Toutes les réserves notées à la réception sont maintenant levées : vos travaux sont terminés. Merci de votre confiance !", "",
           "Le procès-verbal de levée des réserves est joint ; il reste aussi sur notre site, rubrique « Mon projet » :", SITE + "?ref=" + reference + "#contact", "",
           fa.client, fa.client ? "" : null,
           "Vos garanties courent depuis la réception du " + t.reception.dateLong + " : parfait achèvement jusqu'au " + t.garanties.parfait +
           ", bon fonctionnement jusqu'au " + t.garanties.biennale + ", décennale jusqu'au " + t.garanties.decennale + ".", "",
           "Pour toute question, répondez simplement à cet e-mail, ou appelez-nous au " + TELEPHONE + ".", "", "À bientôt,", NOM].filter(l => l !== null).join("\n")
  });
  envoyer_({
    to: DESTINATAIRE, replyTo: dem.email, name: NOM + " · site", attachments: pieces,
    subject: reference + " · Levée des réserves validée par " + t.signature.nom + " · " + oui.length + " levée" + (oui.length > 1 ? "s" : "") +
             (non.length ? ", " + non.length + " non validée" + (non.length > 1 ? "s" : "") : "") + (reste ? " · " + reste + " restante" + (reste > 1 ? "s" : "") : " · terminé"),
    body: [t.signature.nom + " a validé le " + t.signature.quand + " la levée des réserves (visite n° " + t.visite.n + " du " + t.visite.dateLong + ", demande " + reference + ").", "",
           t.reserves.map(x => "Réserve n° " + x.n + (x.piece ? " · " + x.piece : "") + " : " + (x.accord ? "levée validée" : "NON validée : " + x.remarque)).join("\n"), "",
           reste ? "Restent à lever (avant le " + t.reception.delaiLong + ") : " + numeros(t.restantes) + "." : "Toutes les réserves sont levées : le statut passe à « Terminé ».", "",
           fa.entreprise, fa.entreprise ? "" : null,
           "Le procès-verbal est joint, et rangé dans le dossier de la demande :", dossier.getUrl()].filter(l => l !== null).join("\n")
  });
}
function pvHtml_(t) {                                 // le procès-verbal sans pdf-lib : le même texte, les photos nommées
  const n = t.reserves.length;
  return pageHtml_("Procès-verbal de réception des travaux " + (n ? "avec " + n + " réserve" + (n > 1 ? "s" : "") : "sans réserves"), [
    ["Demande", t.reference],
    ["Entreprise", t.entreprise + "\nreprésentée par " + t.representant],
    ["Maître de l'ouvrage", [t.client.nom, t.client.adresse, t.client.email, t.client.tel].filter(Boolean).join("\n")],
    ["Adresse du chantier", t.adresse],
    ["Devis", t.devis || "celui de la demande " + t.reference],
    ["Réception", "Le maître de l'ouvrage déclare accepter les travaux " + (n ? "avec les réserves ci-dessous" : "sans réserves") +
                  ". Réception prononcée le " + t.dateLong + ", contradictoirement (article 1792-6 du Code civil)."]
  ].concat(t.reserves.map(x => ["Réserve n° " + x.n + (x.piece ? " · " + x.piece : ""), x.texte +
    (x.photos.length ? "\nPhotos : " + x.photos.map(p => p.nom).join(", ") : "") + (x.documents.length ? "\nDocuments : " + x.documents.join(", ") : "")]))
   .concat(n ? [["Levée des réserves", "Au plus tard le " + t.delaiLong + ", délai fixé d'un commun accord ; la levée sera constatée par écrit."]] : [])
   .concat(lignesFinPv_(t, "Signé électroniquement")), "Procès-verbal établi par l'espace chantier du site de " + NOM + " et envoyé par e-mail au maître de l'ouvrage et à " + NOM + ".");
}
function pvLeveeHtml_(t) {                            // le procès-verbal de levée sans pdf-lib : le même texte, les photos nommées
  const reste = t.restantes.length;
  return pageHtml_("Procès-verbal de levée des réserves" + (reste ? "" : " : toutes les réserves sont levées"), [
    ["Demande", t.reference + " · visite n° " + t.visite.n],
    ["Entreprise", t.entreprise + "\nreprésentée par " + t.representant],
    ["Maître de l'ouvrage", [t.client.nom, t.client.adresse, t.client.email, t.client.tel].filter(Boolean).join("\n")],
    ["Adresse du chantier", t.adresse],
    ["Réception", "Le " + t.reception.dateLong + ", avec " + t.reception.total + " réserve" + (t.reception.total > 1 ? "s" : "") + " (procès-verbal signé le " + t.reception.signeLe + ")"],
    ["Visite", "Le " + t.visite.dateLong + ", l'entreprise et le maître de l'ouvrage ont vérifié ensemble les travaux de reprise des réserves ci-dessous."]
  ].concat(t.reserves.map(x => ["Réserve n° " + x.n + (x.piece ? " · " + x.piece : ""), x.texte + "\nTravaux réalisés : " + x.commentaire +
    (x.apres.length ? "\nPhotos après travaux : " + x.apres.map(p => p.nom).join(", ") : "") + (x.documents.length ? "\nDocuments : " + x.documents.join(", ") : "") +
    "\n" + (x.accord ? "LEVÉE VALIDÉE par le maître de l'ouvrage" : "LEVÉE NON VALIDÉE : " + x.remarque)]))
   .concat([["Bilan", reste ? "Restent à lever : " + t.restantes.map(x => "n° " + x.n + (x.piece ? " (" + x.piece + ")" : "")).join(", ") + ", au plus tard le " + t.reception.delaiLong + "."
                            : "Toutes les réserves notées à la réception sont levées."]])
   .concat(lignesFinPv_(t, "Validé électroniquement")), "Procès-verbal établi par l'espace chantier du site de " + NOM + " et envoyé par e-mail au maître de l'ouvrage et à " + NOM + ".");
}
function lignesFinPv_(t, signe) {                     // garanties, signatures, empreinte (versions HTML)
  return [
    ["Garanties", "Parfait achèvement jusqu'au " + t.garanties.parfait + ", bon fonctionnement jusqu'au " + t.garanties.biennale + ", décennale jusqu'au " +
                  t.garanties.decennale + " (articles 1792 à 1792-6 du Code civil, à compter de la réception)." + (t.assurance ? "\nAssurance décennale : " + t.assurance : "")],
    ["Signature de l'entreprise", t.representant + ", pour " + NOM + ", le " + t.signature.quand],
    ["Signature du maître de l'ouvrage", t.signature.nom + ", " + signe.toLowerCase() + " le " + t.signature.quand + "\nadresse e-mail " + t.signature.email +
                                         " vérifiée par un code à usage unique envoyé le " + t.signature.code],
    ["Empreinte SHA-256 du contenu signé", t.empreinte, "m"], ["Identifiant", t.id, "m"]
  ];
}

/* --- la mise en page des procès-verbaux en PDF : seulement pdf-lib et du JavaScript, rien de propre à Google --- */
async function misePagePdf_(PDFLib) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const doc = await PDFDocument.create();
  const m = { doc: doc, police: await doc.embedFont(StandardFonts.Helvetica), gras: await doc.embedFont(StandardFonts.HelveticaBold),
              bleu: rgb(0.055, 0.114, 0.251), noir: rgb(0.1, 0.1, 0.12), gris: rgb(0.38, 0.4, 0.45), filet: rgb(0.85, 0.87, 0.91),
              vert: rgb(0.12, 0.56, 0.31), orange: rgb(0.75, 0.4, 0.02), fond: rgb(0.95, 0.96, 0.97), blanc: rgb(1, 1, 1),
              L: 595.28, H: 841.89, G: 50, BAS: 62, page: null, y: 0 };
  m.LARGEUR = m.L - 2 * m.G;
  m.propre = s => String(s == null ? "" : s).replace(/[\u2028\u2029\r\t]+/g, " ")
    .replace(/[^\n\x20-\x7E\xA0-\xFF€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/g, "?");      // ce que les polices standard savent écrire
  m.largeur = (s, f, z) => f.widthOfTextAtSize(s, z);
  m.couper = (s, f, z, max) => {
    const lignes = [];
    for (const para of m.propre(s).split("\n")) {
      let ligne = "";
      for (const mot of para.split(/ +/)) {
        const essai = ligne ? ligne + " " + mot : mot;
        if (m.largeur(essai, f, z) <= max || !ligne) ligne = essai; else { lignes.push(ligne); ligne = mot; }
      }
      lignes.push(ligne);
    }
    return lignes;
  };
  m.nouvellePage = () => { m.page = doc.addPage([m.L, m.H]); m.y = m.H - 54; };
  m.place = h => { if (m.y - h < m.BAS) m.nouvellePage(); };
  m.ecrire = (s, f, z, c, o) => {
    o = o || {};
    const x = m.G + (o.x || 0), max = o.max || m.LARGEUR - (o.x || 0), lignes = m.couper(s, f, z, max);
    if (lignes.length <= 6) m.place(lignes.length * z * 1.42);   // un paragraphe court reste sur une seule page
    for (const ligne of lignes) {
      m.place(z * 1.42);
      m.page.drawText(ligne, { x: x, y: m.y - z, size: z, font: f, color: c || m.noir });
      m.y -= z * 1.42;
    }
  };
  m.titre = s => {
    m.place(54);
    m.y -= 12;
    m.page.drawLine({ start: { x: m.G, y: m.y }, end: { x: m.L - m.G, y: m.y }, thickness: 0.8, color: m.filet });
    m.y -= 9;
    m.ecrire(s, m.gras, 12, m.bleu);
    m.y -= 3;
  };
  m.rangee = (k, v) => {                              // une étiquette à gauche, son texte à droite
    const lignes = m.couper(v, m.police, 10, m.LARGEUR - 130);
    m.place(Math.min(lignes.length, 3) * 14.2);
    m.page.drawText(m.propre(k), { x: m.G, y: m.y - 9.5, size: 9, font: m.gras, color: m.gris });
    m.ecrire(v, m.police, 10, m.noir, { x: 130 });
    m.y -= 3;
  };
  m.etiquette = (texte, couleur, apres) => {          // le bandeau de couleur sous le titre
    const s = m.propre(texte), l = m.largeur(s, m.gras, 10) + 18;
    m.page.drawRectangle({ x: m.G, y: m.y - 19, width: l, height: 19, color: couleur });
    m.page.drawText(s, { x: m.G + 9, y: m.y - 13.5, size: 10, font: m.gras, color: m.blanc });
    if (apres) m.page.drawText(m.propre(apres), { x: m.G + l + 12, y: m.y - 13.5, size: 10, font: m.police, color: m.gris });
    m.y -= 30;
  };
  m.photos = async (photos, o) => {                   // des vignettes, par rangées
    o = o || {};
    const x0 = m.G + (o.x || 0), parRang = o.parRang || 3, ecart = 10, images = [];
    for (const p of photos) {
      if (!p.octets) continue;
      try { images.push(/png/i.test(p.type) ? await doc.embedPng(p.octets) : await doc.embedJpg(p.octets)); } catch (e) { /* photo illisible : on passe */ }
    }
    const cote = (m.LARGEUR - (o.x || 0) - (parRang - 1) * ecart) / parRang, hautMax = cote * 0.75;
    if (o.titre && images.length) {                   // le titre reste avec la première rangée
      m.place(16 + hautMax + 8);
      m.y -= 2;
      m.ecrire(o.titre, m.gras, 8.5, m.gris, { x: o.x || 0 });
    }
    for (let i = 0; i < images.length; i += parRang) {
      m.place(hautMax + 8);
      m.y -= 5;
      images.slice(i, i + parRang).forEach((im, j) => {
        const k = Math.min(cote / im.width, hautMax / im.height), l = im.width * k, h = im.height * k, gx = x0 + j * (cote + ecart);
        m.page.drawRectangle({ x: gx, y: m.y - hautMax, width: cote, height: hautMax, color: m.fond });
        m.page.drawImage(im, { x: gx + (cote - l) / 2, y: m.y - hautMax + (hautMax - h) / 2, width: l, height: h });
      });
      m.y -= hautMax + 3;
    }
  };
  m.signatures = (gauche, droite) => {                // deux cadres côte à côte : [texte, police, taille, couleur]
    m.place(104);
    const demi = (m.LARGEUR - 12) / 2;
    [[m.G, gauche], [m.G + demi + 12, droite]].forEach(([x, lignes]) => {
      m.page.drawRectangle({ x: x, y: m.y - 96, width: demi, height: 96, borderColor: m.filet, borderWidth: 1, color: m.fond });
      let yy = m.y - 16;
      lignes.forEach(([s, f, z, c]) => {
        for (const ligne of m.couper(s, f, z, demi - 20)) { m.page.drawText(ligne, { x: x + 10, y: yy, size: z, font: f, color: c || m.noir }); yy -= z * 1.4; }
      });
    });
    m.y -= 110;
  };
  m.finir = async (pied, titre, sujet, site) => {
    const pages = doc.getPages();
    pages.forEach((p, i) => {
      const s = m.propre(pied + " · page " + (i + 1) + "/" + pages.length);
      p.drawText(s, { x: (m.L - m.largeur(s, m.police, 8)) / 2, y: 30, size: 8, font: m.police, color: m.gris });
    });
    doc.setTitle(m.propre(titre));
    doc.setSubject(m.propre(sujet));
    doc.setProducer("Site " + site);
    return await doc.save();
  };
  m.nouvellePage();
  return m;
}
function entetePv_(m, t) {                            // l'entreprise sous le titre, puis les parties
  m.ecrire(t.entreprise, m.police, 8.5, m.gris);
  m.ecrire(t.site + " · " + t.contact, m.police, 8.5, m.gris);
  m.titre("Les parties");
  m.rangee("Entreprise", t.entreprise.split(" · ")[0] + ", représentée par " + t.representant);
  m.rangee("Maître de l'ouvrage", [t.client.nom, t.client.adresse, [t.client.email, t.client.tel].filter(Boolean).join(" · ")].filter(Boolean).join("\n"));
}
function piedPv_(m, t, valide) {                      // garanties, signatures, empreinte
  m.ecrire("La réception du " + (t.reception ? t.reception.dateLong : t.dateLong) + " fait courir les garanties dues par l'entreprise (articles 1792 à 1792-6 du Code civil) : " +
           "garantie de parfait achèvement jusqu'au " + t.garanties.parfait + ", garantie de bon fonctionnement des éléments d'équipement jusqu'au " +
           t.garanties.biennale + ", garantie décennale jusqu'au " + t.garanties.decennale + ".", m.police, 10);
  if (t.assurance) { m.y -= 4; m.ecrire("Assurance décennale : " + t.assurance + ".", m.police, 9.5, m.gris); }
  m.titre("Signatures");
  m.signatures([["Pour l'entreprise", m.gras, 9, m.gris], [t.representant, m.gras, 11, m.bleu], [t.entreprise.split(" · ")[0], m.police, 9.5], ["Le " + t.signature.quand, m.police, 9.5]],
               [["Le maître de l'ouvrage", m.gras, 9, m.gris], [t.signature.nom, m.gras, 11, m.bleu], [valide + " le " + t.signature.quand, m.police, 9.5],
                ["Adresse e-mail " + t.signature.email + " vérifiée par un code envoyé le " + t.signature.code, m.police, 8.5, m.gris]]);
  m.ecrire("Empreinte SHA-256 du contenu signé : " + t.empreinte, m.police, 7.5, m.gris);
  m.ecrire("Identifiant de la signature : " + t.id + " · procès-verbal établi par l'espace chantier du site " + t.site + ".", m.police, 7.5, m.gris);
}

async function pvPdf_(PDFLib, t) {                    // le procès-verbal de réception des travaux
  const m = await misePagePdf_(PDFLib), n = t.reserves.length;
  m.ecrire("PROCÈS-VERBAL DE RÉCEPTION DES TRAVAUX", m.gras, 17, m.bleu);
  m.y -= 4;
  m.etiquette(n ? "AVEC " + n + " RÉSERVE" + (n > 1 ? "S" : "") : "SANS RÉSERVES", n ? m.orange : m.vert, "Demande " + t.reference);
  entetePv_(m, t);
  m.titre("Les travaux");
  m.rangee("Adresse du chantier", t.adresse);
  m.rangee("Devis", t.devis || "Celui de la demande " + t.reference);
  m.titre("La réception");
  m.ecrire("Après visite des travaux, le maître de l'ouvrage déclare les accepter " + (n ? "avec les réserves ci-dessous." : "sans réserves.") +
           " La réception est prononcée le " + t.dateLong + ", contradictoirement (article 1792-6 du Code civil).", m.police, 10.5);
  if (n) {
    m.place(54 + (t.reserves[0].photos.some(p => p.octets) ? 175 : 48));  // le titre reste avec la première réserve
    m.titre("Les réserves");
    for (const r of t.reserves) {
      m.place(r.photos.some(p => p.octets) ? 175 : 48);   // le titre de la réserve reste avec sa première rangée de photos
      m.y -= 4;
      m.ecrire("Réserve n° " + r.n + (r.piece ? " · " + r.piece : ""), m.gras, 10.5);
      m.ecrire(r.texte, m.police, 10, m.noir, { x: 12 });
      await m.photos(r.photos, { x: 12, parRang: 3 });
      if (r.documents.length) m.ecrire("Document" + (r.documents.length > 1 ? "s" : "") + " joint" + (r.documents.length > 1 ? "s" : "") + " : " + r.documents.join(", "), m.police, 9, m.gris, { x: 12 });
      m.y -= 4;
    }
    m.y -= 2;
    m.ecrire("Les réserves seront levées au plus tard le " + t.delaiLong + ", délai fixé d'un commun accord. Leur levée sera constatée par écrit " +
             "(procès-verbal de levée des réserves).", m.gras, 10);
  }
  m.titre("Les garanties");
  piedPv_(m, t, "Signé électroniquement");
  return m.finir("Procès-verbal de réception · demande " + t.reference, "Procès-verbal de réception - " + t.reference,
                 "Réception des travaux du " + t.date + (n ? ", avec " + n + " réserve(s)" : ", sans réserves") + ", signée par " + t.signature.nom, t.site);
}
async function pvLeveePdf_(PDFLib, t) {               // le procès-verbal de levée des réserves (une visite)
  const m = await misePagePdf_(PDFLib), oui = t.reserves.filter(x => x.accord).length, reste = t.restantes.length, s = k => k > 1 ? "S" : "";
  m.ecrire("PROCÈS-VERBAL DE LEVÉE DES RÉSERVES", m.gras, 17, m.bleu);
  m.y -= 4;
  m.etiquette(!reste ? "TOUTES LES RÉSERVES SONT LEVÉES" : (oui ? oui + " RÉSERVE" + s(oui) + " LEVÉE" + s(oui) : "AUCUNE RÉSERVE LEVÉE") + " · " + reste + " RESTANTE" + s(reste),
              reste ? m.orange : m.vert, "Demande " + t.reference + " · visite n° " + t.visite.n);
  entetePv_(m, t);
  m.titre("La réception");
  m.rangee("Adresse du chantier", t.adresse);
  m.rangee("Réception", "Le " + t.reception.dateLong + ", avec " + t.reception.total + " réserve" + (t.reception.total > 1 ? "s" : "") +
                        " (procès-verbal signé le " + t.reception.signeLe + ")");
  m.titre("La visite de levée des réserves");
  m.ecrire("Le " + t.visite.dateLong + ", l'entreprise et le maître de l'ouvrage ont vérifié ensemble les travaux de reprise des réserves ci-dessous.", m.police, 10.5);
  for (const r of t.reserves) {
    m.place(r.avant.some(p => p.octets) ? 160 : 60);   // le titre de la réserve reste avec ses premières photos
    m.y -= 8;
    m.ecrire("Réserve n° " + r.n + (r.piece ? " · " + r.piece : ""), m.gras, 10.5);
    m.ecrire(r.texte, m.police, 10, m.noir, { x: 12 });
    await m.photos(r.avant, { x: 12, parRang: 4, titre: "À la réception :" });
    m.y -= 3;
    m.ecrire("Travaux réalisés : " + r.commentaire, m.police, 10, m.noir, { x: 12 });
    await m.photos(r.apres, { x: 12, parRang: 4, titre: "Après travaux :" });
    if (r.documents.length) m.ecrire("Document" + (r.documents.length > 1 ? "s" : "") + " joint" + (r.documents.length > 1 ? "s" : "") + " : " + r.documents.join(", "), m.police, 9, m.gris, { x: 12 });
    m.y -= 3;
    m.ecrire(r.accord ? "LEVÉE VALIDÉE PAR LE MAÎTRE DE L'OUVRAGE" : "LEVÉE NON VALIDÉE PAR LE MAÎTRE DE L'OUVRAGE : " + r.remarque, m.gras, 9.5, r.accord ? m.vert : m.orange, { x: 12 });
  }
  m.titre("Bilan");
  m.ecrire(reste ? "Réserve" + (reste > 1 ? "s" : "") + " restant à lever : " + t.restantes.map(x => "n° " + x.n + (x.piece ? " (" + x.piece + ")" : "")).join(", ") +
                   ". Délai fixé à la réception : " + t.reception.delaiLong + "."
                 : "Toutes les réserves notées à la réception du " + t.reception.dateLong + " sont levées.", m.gras, 10.5);
  m.titre("Les garanties");
  m.ecrire("La levée des réserves ne change pas la date de réception, point de départ des garanties.", m.police, 10);
  piedPv_(m, t, "Validé électroniquement");
  return m.finir("Procès-verbal de levée des réserves · demande " + t.reference + " · visite n° " + t.visite.n, "Procès-verbal de levée des réserves - " + t.reference,
                 "Visite du " + t.visite.date + " : " + oui + " réserve(s) levée(s), " + reste + " restante(s), validée par " + t.signature.nom, t.site);
}

/* --- les réunions de chantier : un compte rendu par réunion ---
   Pendant les travaux, l'entreprise note dans l'espace chantier la réunion : présents, avancement, points vus (pièce,
   commentaire, photos, documents, qui doit faire quoi et pour quand), suivi des points des réunions précédentes,
   prochaine réunion. « Envoyer le compte rendu » le fige : un PDF est établi, rangé dans le dossier de la demande et
   envoyé au client et à l'entreprise ; le client le retrouve dans « Mon projet ». Pas de signature : le client répond
   à l'e-mail s'il a une remarque. */
function pointsOuverts_(c) {                          // les points « à faire » des réunions envoyées, pas encore faits
  const ouverts = [];
  (c.reunions || []).forEach(r => r.points.forEach(p => { if (p.qui && !p.fait) ouverts.push({ point: p, reunion: r }); }));
  return ouverts;
}
function nettoyerReunion_(r, c) {
  r = r || {};
  const ouverts = {};
  pointsOuverts_(c).forEach(o => { ouverts[o.point.id] = true; });
  const deja = {};
  (c.reunions || []).forEach(x => x.points.forEach(p => { deja[p.id] = true; }));
  const suivi = {}, src = r.suivi && typeof r.suivi === "object" && !Array.isArray(r.suivi) ? r.suivi : {};
  Object.keys(src).filter(id => ouverts[id] && src[id] && typeof src[id] === "object").forEach(id => {
    suivi[id] = { fait: src[id].fait === true, commentaire: texte_(src[id].commentaire, 1000) };
  });
  return {
    date: jourIso_(r.date) || Utilities.formatDate(new Date(), "Europe/Paris", "yyyy-MM-dd"),
    representant: texte_(r.representant, 80).replace(/\s+/g, " "), participants: texte_(r.participants, 300).replace(/\s+/g, " "),
    adresse: texte_(r.adresse, 200).replace(/\s+/g, " "), avancement: texte_(r.avancement, 3000),
    points: (Array.isArray(r.points) ? r.points : []).slice(0, MAX_POINTS).map(x => {
      let id = String(x && x.id || "").replace(/[^\w-]/g, "").slice(0, 40);
      if (!id || deja[id]) id = Utilities.getUuid().slice(0, 8);
      deja[id] = true;
      return { id: id, piece: texte_(x && x.piece, 80).replace(/\s+/g, " "), texte: texte_(x && x.texte, 2000),
               fichiers: (Array.isArray(x && x.fichiers) ? x.fichiers : []).map(String).filter(f => c.fichiers[f]).slice(0, MAX_FICHIERS_RESERVE),
               qui: texte_(x && x.qui, 80).replace(/\s+/g, " "), pour: jourIso_(x && x.pour) };
    }),
    suivi: suivi, prochaine: jourIso_(r.prochaine), facture: idFacture_(r.facture), modifie: new Date().toISOString()
  };
}
function enregistrerReunion_(reference, dossier, brouillon) {
  const c = modifierChantier_(reference, dossier, c => { c.reunion = nettoyerReunion_(brouillon, c); });
  return { ok: true, modifie: c.reunion.modifie };
}
function abandonnerReunion_(reference, dossier) {
  modifierChantier_(reference, dossier, c => { if (!c.reunion) return false; c.reunion = null; });
  return { ok: true };
}
function envoyerReunion_(reference, dem, dossier, brouillon) {
  const verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  let c, r, facture = null;
  try {
    const lu = lireChantier_(reference, dossier);
    c = lu.donnees;
    if (brouillon) c.reunion = nettoyerReunion_(brouillon, c);   // la dernière version de la saisie, envoyée avec la demande
    const b = c.reunion;
    if (!b) return { ok: false, erreur: "Enregistrez d'abord la réunion." };
    const points = b.points.filter(x => x.texte || x.fichiers.length);
    const vide = points.find(x => x.texte.length < 3);
    if (vide) return { ok: false, erreur: "Décrivez le point n° " + (points.indexOf(vide) + 1) + "." };
    if (!b.representant) return { ok: false, erreur: "Indiquez qui représente l'entreprise." };
    const suivis = pointsOuverts_(c).filter(o => b.suivi[o.point.id] && (b.suivi[o.point.id].fait || b.suivi[o.point.id].commentaire));
    if (!points.length && b.avancement.length < 3 && !suivis.length) return { ok: false, erreur: "Le compte rendu est vide : notez l'avancement ou au moins un point." };
    if (b.facture && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(dem.email)) return { ok: false, erreur: "La demande n'a pas d'adresse e-mail valable : la facture ne peut pas être envoyée. Décochez « Joindre une facture »." };
    r = { id: Utilities.getUuid(), n: c.reunions.length + 1, date: b.date, representant: b.representant, participants: b.participants, adresse: b.adresse,
          avancement: b.avancement, points: points.map((x, k) => Object.assign({ n: k + 1 }, x)), prochaine: b.prochaine,
          suivi: suivis.map(o => ({ id: o.point.id, reunion: o.reunion.n, point: o.point.n, piece: o.point.piece, texte: o.point.texte, qui: o.point.qui,
                                    pour: o.point.pour, fait: b.suivi[o.point.id].fait, commentaire: b.suivi[o.point.id].commentaire })),
          envoyee: { date: new Date().toISOString(), email: dem.email || "" }, pv: "attente" };
    if (b.facture) {
      facture = copierFacture_(reference, dem, dossier, b.facture, "cr:" + r.id);
      if (!facture) return factureManquante_(dossier);
      c.factures.push(facture);
    }
    r.suivi.filter(x => x.fait).forEach(x => {
      const o = pointsOuverts_(c).find(y => y.point.id === x.id);
      if (o) o.point.fait = { reunion: r.id, n: r.n, date: r.date, commentaire: x.commentaire };
    });
    c.reunions.push(r);
    c.reunion = null;
    ecrireChantier_(reference, dossier, lu);
    PropertiesService.getScriptProperties().setProperty("cr:" + reference + ":" + r.id, JSON.stringify({ etat: "attente", essais: 0 }));
  } finally {
    verrou.releaseLock();
  }
  const avant = ["Nouvelle demande", "Client contacté", "Visite prévue", "Devis envoyé", "Remarques du client", "Devis accepté"];
  majTableau_(reference, "Travaux en cours", s => avant.indexOf(s) >= 0, texteChantier_(c, "compte rendu en préparation"), dossier.getUrl(), "Chantier");
  if (facture) majFactures_(reference, c);
  programmerDocuments_();
  console.log("Compte rendu de réunion de chantier (" + reference + ", réunion " + r.n + ")");
  return { ok: true, reunions: c.reunions, factures: c.factures };
}
function texteChantier_(c, fin) {                     // la colonne « Chantier » du tableau
  const rs = c.reunions || [], der = rs[rs.length - 1];
  if (!der) return fin || "";
  return rs.length + " réunion" + (rs.length > 1 ? "s" : "") + " de chantier · dernière le " + jourCourt_(der.date) +
         (der.prochaine ? " · prochaine le " + jourCourt_(der.prochaine) : "") + (fin ? " · " + fin : "");
}
function donneesCr_(reference, dem, c, r) {           // tout ce qu'il faut pour écrire le compte rendu d'une réunion
  const qui = x => x.qui ? "À faire par " + x.qui + (x.pour ? ", pour le " + jourCourt_(x.pour) : "") : "";
  return Object.assign(donneesCommunes_(reference, dem, c, r.adresse), {
    representant: r.representant, participants: r.participants, avancement: r.avancement,
    reunion: { n: r.n, date: jourCourt_(r.date), dateLong: jourLong_(r.date), envoyee: quand_(new Date(r.envoyee.date)), email: r.envoyee.email },
    points: r.points.map(x => ({ n: x.n, piece: x.piece, texte: x.texte, action: qui(x), photos: photosPv_(c, x.fichiers), documents: documentsPv_(c, x.fichiers) })),
    suivi: r.suivi.map(x => ({ titre: "Réunion n° " + x.reunion + ", point n° " + x.point + (x.piece ? " · " + x.piece : ""), texte: x.texte, action: qui(x),
                               fait: x.fait, commentaire: x.commentaire })),
    prochaine: r.prochaine ? jourLong_(r.prochaine) : "",
    ouverts: pointsOuverts_(c).filter(o => o.reunion.n <= r.n).length, factures: facturesAvec_(c, "cr:" + r.id)
  });
}
function envoyerCr_(reference, dem, dossier, t, fichier) {
  const fa = facturesJointes_(t), pieces = [fichier.getBlob()].concat(fa.pieces), actions = t.points.filter(x => x.action);
  const avecEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t.reunion.email);
  if (avecEmail) envoyer_({
    to: t.reunion.email, replyTo: DESTINATAIRE, name: NOM, attachments: pieces,
    subject: NOM + " · compte rendu de la réunion de chantier n° " + t.reunion.n + " (demande " + reference + ")",
    body: ["Bonjour " + dem.nom + ",", "",
           "Voici le compte rendu de la réunion de chantier du " + t.reunion.dateLong + " (réunion n° " + t.reunion.n + "), en pièce jointe.",
           actions.length ? "\nÀ faire :\n" + actions.map(x => "- " + (x.piece ? x.piece + " : " : "") + x.texte + " (" + x.action.replace(/^À faire par /, "") + ")").join("\n") : null,
           t.prochaine ? "\nProchaine réunion : " + t.prochaine + "." : null, "",
           fa.client, fa.client ? "" : null,
           "Si vous avez une remarque sur ce compte rendu, répondez simplement à cet e-mail.",
           "Il reste aussi sur notre site, rubrique « Mon projet » :", SITE + "?ref=" + reference + "#contact", "",
           "À bientôt,", NOM + " · " + TELEPHONE].filter(l => l !== null).join("\n")
  });
  envoyer_({
    to: DESTINATAIRE, replyTo: avecEmail ? t.reunion.email : DESTINATAIRE, name: NOM + " · site", attachments: pieces,
    subject: reference + " · Compte rendu de chantier n° " + t.reunion.n + (avecEmail ? " envoyé à " + dem.nom : " (pas envoyé : demande sans adresse e-mail)"),
    body: ["Réunion de chantier n° " + t.reunion.n + " du " + t.reunion.dateLong + " (demande " + reference + ", " + dem.nom + "), compte rendu établi par " + t.representant + ".",
           avecEmail ? "Il a été envoyé à " + t.reunion.email + "." : "La demande n'a pas d'adresse e-mail : envoyez-le vous-même au client.", "",
           t.points.length ? t.points.map(x => "Point n° " + x.n + (x.piece ? " · " + x.piece : "") + " : " + x.texte + (x.action ? " (" + x.action + ")" : "")).join("\n") + "\n" : null,
           t.ouverts ? "Points encore à faire, toutes réunions confondues : " + t.ouverts + ".\n" : null,
           fa.entreprise ? fa.entreprise + "\n" : null,
           "Le compte rendu est joint, et rangé dans le dossier de la demande :", dossier.getUrl(), "",
           "Espace chantier : " + SITE + "chantier.html#" + reference].filter(l => l !== null).join("\n")
  });
}
function crHtml_(t) {                                 // le compte rendu sans pdf-lib : le même texte, les photos nommées
  const fait = x => (x.fait ? "FAIT" : "EN COURS") + (x.commentaire ? " : " + x.commentaire : "");
  return pageHtml_("Compte rendu de réunion de chantier n° " + t.reunion.n, [
    ["Demande", t.reference],
    ["Entreprise", t.entreprise + "\nreprésentée par " + t.representant],
    ["Maître de l'ouvrage", [t.client.nom, t.client.adresse, t.client.email, t.client.tel].filter(Boolean).join("\n")],
    ["Adresse du chantier", t.adresse],
    ["Réunion", "Le " + t.reunion.dateLong + (t.participants ? "\nPrésents : " + t.participants : "")]
  ].concat(t.avancement ? [["Avancement des travaux", t.avancement]] : [])
   .concat(t.suivi.map(x => ["Suivi · " + x.titre, x.texte + (x.action ? "\n" + x.action : "") + "\n" + fait(x)]))
   .concat(t.points.map(x => ["Point n° " + x.n + (x.piece ? " · " + x.piece : ""), x.texte + (x.action ? "\n" + x.action : "") +
     (x.photos.length ? "\nPhotos : " + x.photos.map(p => p.nom).join(", ") : "") + (x.documents.length ? "\nDocuments : " + x.documents.join(", ") : "")]))
   .concat(t.prochaine ? [["Prochaine réunion", t.prochaine]] : []),
   "Compte rendu établi par " + t.representant + " pour " + NOM + ", envoyé le " + t.reunion.envoyee + (t.reunion.email ? " à " + t.reunion.email : "") +
   ". Pour toute remarque, répondre à l'e-mail qui l'accompagne.");
}
async function crPdf_(PDFLib, t) {                    // le compte rendu de réunion de chantier
  const m = await misePagePdf_(PDFLib);
  m.ecrire("COMPTE RENDU DE RÉUNION DE CHANTIER", m.gras, 17, m.bleu);
  m.y -= 4;
  m.etiquette("RÉUNION N° " + t.reunion.n + " · " + t.reunion.date, m.bleu, "Demande " + t.reference);
  entetePv_(m, t);
  m.titre("La réunion");
  if (t.adresse) m.rangee("Adresse du chantier", t.adresse);
  if (t.devis) m.rangee("Devis", t.devis);
  m.rangee("Date", "Le " + t.reunion.dateLong);
  if (t.participants) m.rangee("Présents", t.participants);
  if (t.avancement) { m.titre("Avancement des travaux"); m.ecrire(t.avancement, m.police, 10.5); }
  if (t.suivi.length) {
    m.place(54 + 62);                                 // le titre reste avec le premier point
    m.titre("Suivi des points des réunions précédentes");
    t.suivi.forEach(x => {
      m.place(48);
      m.y -= 4;
      m.ecrire(x.titre, m.gras, 10.5);
      m.ecrire(x.texte, m.police, 10, m.noir, { x: 12 });
      if (x.action) m.ecrire(x.action, m.police, 9, m.gris, { x: 12 });
      m.ecrire((x.fait ? "FAIT" : "EN COURS") + (x.commentaire ? " : " + x.commentaire : ""), m.gras, 9.5, x.fait ? m.vert : m.orange, { x: 12 });
    });
  }
  if (t.points.length) {
    m.place(54 + (t.points[0].photos.some(p => p.octets) ? 175 : 48));   // le titre reste avec le premier point et ses photos
    m.titre("Points de la réunion");
    for (const x of t.points) {
      m.place(x.photos.some(p => p.octets) ? 175 : 48);
      m.y -= 4;
      m.ecrire("Point n° " + x.n + (x.piece ? " · " + x.piece : ""), m.gras, 10.5);
      m.ecrire(x.texte, m.police, 10, m.noir, { x: 12 });
      await m.photos(x.photos, { x: 12, parRang: 3 });
      if (x.documents.length) m.ecrire("Document" + (x.documents.length > 1 ? "s" : "") + " joint" + (x.documents.length > 1 ? "s" : "") + " : " + x.documents.join(", "), m.police, 9, m.gris, { x: 12 });
      if (x.action) m.ecrire(x.action, m.gras, 9.5, m.orange, { x: 12 });
    }
  }
  if (t.prochaine) { m.titre("Prochaine réunion"); m.ecrire("Le " + t.prochaine + ".", m.gras, 10.5); }
  m.titre("Diffusion");
  m.ecrire("Compte rendu établi par " + t.representant + " pour " + t.entreprise.split(" · ")[0] + ", envoyé par e-mail le " + t.reunion.envoyee +
           (t.reunion.email ? " au maître de l'ouvrage (" + t.reunion.email + ")" : "") + ". Pour toute remarque, répondre à l'e-mail qui l'accompagne.", m.police, 9.5, m.gris);
  return m.finir("Compte rendu de chantier · demande " + t.reference + " · réunion n° " + t.reunion.n, "Compte rendu de réunion de chantier - " + t.reference,
                 "Réunion de chantier n° " + t.reunion.n + " du " + t.reunion.date, t.site);
}

/* --- les factures ---
   L'entreprise dépose ses factures à la main dans le dossier Drive de la demande, avec un nom qui commence par « Facture »
   (PDF, Google Docs ou Google Sheets). Depuis l'espace chantier, elle en envoie une au client : seule (carte « Factures »),
   ou jointe à un compte rendu de réunion ou à un procès-verbal. La facture envoyée est copiée en PDF dans le sous-dossier
   « Factures envoyées » : le client retrouve dans « Mon projet » exactement ce qu'il a reçu, même si l'original change. */
const DOSSIER_FACTURES = "Factures envoyées";
const TYPES_FACTURE = /^(application\/pdf|application\/vnd\.google-apps\.(document|spreadsheet))$/;
const MAX_FACTURE = 10 * 1024 * 1024;
function idFacture_(x) { return String(x || "").replace(/[^\w-]/g, "").slice(0, 100); }
function facturesDe_(dossier) {                       // les fichiers « Facture… » du dossier, la plus récente d'abord ; les autres types à part
  const liste = [], autres = [];
  const fichiers = dossier.getFiles();
  while (fichiers.hasNext()) {
    const f = fichiers.next();
    if (f.isTrashed() || !/^\s*facture/i.test(f.getName())) continue;
    (TYPES_FACTURE.test(f.getMimeType()) ? liste : autres).push(f);
  }
  return { factures: liste.sort((a, b) => b.getLastUpdated() - a.getLastUpdated()), autres: autres.map(f => f.getName()) };
}
function facturesDossier_(dossier) {                  // pour l'espace chantier : les factures à choisir
  const t = facturesDe_(dossier);
  return { factures: t.factures.slice(0, 50).map(f => ({ id: f.getId(), nom: f.getName().replace(/\.pdf$/i, ""), maj: f.getLastUpdated().toISOString() })),
           autres: t.autres.slice(0, 10) };
}
function factureManquante_(dossier) {
  return { ok: false, erreur: "La facture choisie n'est plus dans le dossier Drive du client : actualisez la liste, ou décochez « Joindre une facture ».",
           facturesDossier: facturesDossier_(dossier) };
}
function copierFacture_(reference, dem, dossier, id, avec) {   // la facture choisie, en PDF, copiée dans « Factures envoyées » ; null si elle n'est plus là
  const f = id && facturesDe_(dossier).factures.find(x => x.getId() === id);
  if (!f) return null;
  const blob = documentDevis_(f, reference), octets = blob.getBytes();
  if (octets.length > MAX_FACTURE) throw new Error("La facture « " + f.getName() + " » est trop lourde pour être envoyée par e-mail (plus de 10 Mo).");
  const empreinte = hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, octets)), date = new Date();
  const copie = sousDossier_(dossier, DOSSIER_FACTURES).createFile(blob);
  copie.setDescription("Facture envoyée à " + dem.nom + " (" + dem.email + ") le " + quand_(date) + ", demande " + reference +
                       ". Original : " + f.getName() + ". Empreinte SHA-256 : " + empreinte);
  return { id: Utilities.getUuid().slice(0, 8), source: id, copieId: copie.getId(), nom: f.getName().replace(/\.pdf$/i, ""), date: date.toISOString(),
           email: dem.email, avec: avec || "", empreinte: empreinte };
}
function avecFacture_(c, avec) {                      // « avec le compte rendu de réunion n° 2 »…
  if (avec === "pv") return "avec le procès-verbal de réception";
  const m = /^(pvl|cr):(.+)$/.exec(avec || "");
  if (!m) return "";
  const x = (m[1] === "pvl" ? c.levees || [] : c.reunions || []).find(y => y.id === m[2]);
  return m[1] === "pvl" ? "avec le procès-verbal de levée des réserves" + (x ? " (visite n° " + x.n + ")" : "") : "avec le compte rendu de réunion" + (x ? " n° " + x.n : "");
}
function texteFactures_(c) {                          // la colonne « Factures » du tableau
  const l = c.factures || [], der = l[l.length - 1];
  if (!der) return "";
  const n = l.map(f => f.source).filter((s, k, t) => t.indexOf(s) === k).length;
  return n + " facture" + (n > 1 ? "s" : "") + " envoyée" + (n > 1 ? "s" : "") + " · dernière : « " + der.nom + " » le " +
         Utilities.formatDate(new Date(der.date), "Europe/Paris", "dd/MM/yyyy") + (der.avec ? " (" + avecFacture_(c, der.avec) + ")" : "");
}
function majFactures_(reference, c) {
  const l = c.factures || [], der = l[l.length - 1];
  if (der) majTableau_(reference, "", () => false, texteFactures_(c), "https://drive.google.com/file/d/" + der.copieId + "/view", "Factures");
}
function envoyerFacture_(reference, dem, dossier, id) {   // une facture seule, depuis la carte « Factures »
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(dem.email)) return { ok: false, erreur: "La demande n'a pas d'adresse e-mail valable : la facture ne peut pas être envoyée par le site." };
  id = idFacture_(id);
  if (!id) return { ok: false, erreur: "Choisissez la facture à envoyer." };
  if (dejaTrop_("factures:" + reference, 10, true)) return { ok: false, erreur: "Beaucoup de factures envoyées pour ce projet en une heure : réessayez plus tard." };
  const f = copierFacture_(reference, dem, dossier, id, "");
  if (!f) return Object.assign(factureManquante_(dossier), { erreur: "Cette facture n'est plus dans le dossier Drive du client : actualisez la liste." });
  const copie = DriveApp.getFileById(f.copieId), pieces = [copie.getBlob()];
  try {
    MailApp.sendEmail({
      to: dem.email, replyTo: DESTINATAIRE, name: NOM, attachments: pieces,
      subject: NOM + " · votre facture « " + f.nom + " » (demande " + reference + ")",
      body: ["Bonjour " + dem.nom + ",", "",
             "Veuillez trouver ci-joint notre facture « " + f.nom + " » pour vos travaux (demande " + reference + ").",
             "Elle reste aussi disponible sur notre site, rubrique « Mon projet » :", SITE + "?ref=" + reference + "#contact", "",
             "Pour toute question, répondez simplement à cet e-mail, ou appelez-nous au " + TELEPHONE + ".", "", "À bientôt,", NOM].join("\n")
    });
  } catch (err) {
    trouver_(() => copie.setTrashed(true));
    console.error("Facture " + reference + " : " + err);
    return { ok: false, erreur: "L'e-mail n'est pas parti (" + String(err && err.message || err).slice(0, 120) + ") : réessayez plus tard." };
  }
  dejaTrop_("factures:" + reference, 10);
  const c = modifierChantier_(reference, dossier, c => { c.factures.push(f); });
  envoyer_({
    to: DESTINATAIRE, replyTo: dem.email, name: NOM + " · site", attachments: pieces,
    subject: reference + " · Facture « " + f.nom + " » envoyée à " + dem.nom,
    body: ["La facture « " + f.nom + " » a été envoyée le " + quand_(new Date(f.date)) + " à " + dem.nom + " (" + dem.email + "), demande " + reference + ".", "",
           "La copie envoyée est jointe, et rangée dans le dossier de la demande (sous-dossier « " + DOSSIER_FACTURES + " ») :", dossier.getUrl(), "",
           "Le client la retrouve aussi sur le site, rubrique « Mon projet »."].join("\n")
  });
  majFactures_(reference, c);
  console.log("Facture envoyée (" + reference + ", " + f.nom + ")");
  return { ok: true, facture: f, factures: c.factures };
}
function facturesAvec_(c, avec) { return (c.factures || []).filter(f => f.avec === avec).map(f => ({ nom: f.nom, copieId: f.copieId })); }
function facturesJointes_(t) {                        // les factures jointes à un procès-verbal ou à un compte rendu : pièces et phrases des e-mails
  const l = (t.factures || []).map(f => ({ nom: f.nom, fichier: trouver_(() => DriveApp.getFileById(f.copieId)) })).filter(x => x.fichier && !x.fichier.isTrashed());
  const noms = l.map(x => "« " + x.nom + " »").join(", "), s = l.length > 1;
  return { pieces: l.map(x => x.fichier.getBlob()),
           client: l.length ? "Vous trouverez aussi " + (s ? "nos factures " : "notre facture ") + noms + " en pièce jointe." : null,
           entreprise: l.length ? "Facture" + (s ? "s" : "") + " jointe" + (s ? "s" : "") + " pour le client : " + noms + "." : null };
}

/* ---------- Gmail : un libellé par demande, au nom de son dossier Drive, sous le libellé « Demandes du site » ----------
   Chaque minute (tâche « nouveauxEmails ») : les e-mails qui viennent d'arriver ou de partir sont classés, et le libellé
   d'une nouvelle demande est créé dès son premier e-mail. Quand rien n'est arrivé, le passage ne fait qu'une recherche.
   Toutes les 10 minutes (avec prevenirDevis), un passage complet : le libellé des nouvelles demandes, les fils de la
   dernière demi-heure (au cas où un e-mail aurait été manqué), puis les e-mails d'avant, quelques demandes à chaque fois.
   Un fil va dans le libellé des demandes dont il cite la référence (objet ou texte) ; sinon, dans celui de la demande la
   plus récente du client avec qui il est échangé (son adresse e-mail). Un dossier Drive renommé ensuite garde son ancien
   libellé. Rangé, un fil quitte la boîte de réception, comme dans un dossier (une réponse l'y ramène, et il est rangé
   de nouveau dans la minute) ; pour le garder aussi dans la boîte de réception : ARCHIVER_RANGES = false.
   Pour tout arrêter : CLASSER_GMAIL = false (la tâche de chaque minute s'enlève alors d'elle-même). */
const CLASSER_GMAIL = true;
const ARCHIVER_RANGES = true;                        // un e-mail rangé dans son libellé quitte la boîte de réception, comme dans un dossier
const LIBELLE_PARENT = "Demandes du site";
function classerEmails() { minuteurGmail_(); classerEmails_(); }   // à lancer une fois depuis l'éditeur : accès à Gmail, tâche de chaque minute, premier classement
function minuteurGmail_() {                           // la tâche « nouveauxEmails », chaque minute (une seule)
  if (CLASSER_GMAIL && !ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === "nouveauxEmails"))
    ScriptApp.newTrigger("nouveauxEmails").timeBased().everyMinutes(1).create();
}
function nomLibelle_(dossier) { return LIBELLE_PARENT + "/" + String(dossier.getName()).replace(/\//g, "-").replace(/\s+/g, " ").trim().slice(0, 200); }
function demandesGmail_() {                           // les demandes du tableau, par référence ; par adresse e-mail, la plus récente
  const feuille = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty("FEUILLE")).getSheets()[0];
  const n = feuille.getLastRow() - 1;
  const lignes = n > 0 ? feuille.getRange(2, 1, n, COLONNES.length).getValues() : [];
  const parRef = {}, parEmail = {}, entreprise = DESTINATAIRE.toLowerCase();
  lignes.forEach((l, k) => {
    const d = ligneDemande_(l, k), e = d.email.toLowerCase();
    if (!FORME_REFERENCE.test(d.reference)) return;
    parRef[d.reference] = d;
    if (/^[^\s@"(){}<>,;]+@[^\s@"(){}<>,;]+\.[a-z]{2,}$/.test(e) && e !== entreprise) parEmail[e] = d.reference;   // les lignes vont de la plus ancienne à la plus récente
  });
  return { parRef: parRef, parEmail: parEmail };
}
function referencesDuFil_(messages, index) {          // les demandes d'un fil : les références citées, sinon l'adresse e-mail du client
  const motif = new RegExp(FORME_REFERENCE.source.replace(/^\^|\$$/g, ""), "g"), refs = {}, adresses = {};
  messages.forEach(m => {
    (((m.getSubject() || "") + "\n" + String(m.getPlainBody() || "").slice(0, 20000)).toUpperCase().match(motif) || [])
      .forEach(r => { if (index.parRef[r]) refs[r] = true; });
    ([m.getFrom(), m.getTo(), m.getCc(), m.getReplyTo()].join(",").toLowerCase().match(/[^\s<>,;:"'()]+@[^\s<>,;:"'()]+\.[a-z]{2,}/g) || [])
      .forEach(a => { if (index.parEmail[a]) adresses[index.parEmail[a]] = true; });
  });
  return Object.keys(refs).length ? Object.keys(refs) : Object.keys(adresses);
}
function classeurGmail_(index, props) {               // le classement : libellés (créés s'il le faut), fils à classer, libellés posés
  const tout = props.getProperties(), objets = {}, libelles = {}, aClasser = {};
  const libelle = nom => {                            // le libellé Gmail, créé s'il manque (le libellé parent d'abord)
    if (objets[nom]) return objets[nom];
    const k = nom.lastIndexOf("/");
    if (k > 0) libelle(nom.slice(0, k));
    let l = GmailApp.getUserLabelByName(nom);
    if (!l) try { l = GmailApp.createLabel(nom); }
            catch (err) { l = GmailApp.getUserLabelByName(nom); if (!l) throw err; }   // créé au même moment par l'autre passage
    return (objets[nom] = l);
  };
  const demande = (ref, creer) => {                   // le libellé d'une demande ; créé si besoin, quand son dossier Drive est trouvé
    if (libelles[ref]) return libelles[ref];
    const g = lireJson_(tout["gmail:" + ref]);
    if (g) return (libelles[ref] = g);
    if (!creer || !index.parRef[ref]) return null;
    let x;
    try {
      const dossier = dossierDemande_(ref, index.parRef[ref].dossier);
      if (!dossier) return null;                      // dossier introuvable : on réessaiera
      x = { nom: nomLibelle_(dossier), rattrape: false };
      libelle(x.nom);
    } catch (err) { console.error("Libellé Gmail de " + ref + " : " + err); return null; }   // un libellé refusé ne bloque pas les autres
    tout["gmail:" + ref] = JSON.stringify(x);
    props.setProperty("gmail:" + ref, tout["gmail:" + ref]);
    return (libelles[ref] = x);
  };
  const classes = [];                                 // chaque fil classé : ses messages et ses libellés (pour les couleurs)
  const classer = (fils, creer) => {                  // les demandes de chaque fil, mises de côté avant de poser les libellés
    if (!fils.length) return;
    const messages = GmailApp.getMessagesForThreads(fils);
    fils.forEach((t, k) => {
      const noms = [];
      referencesDuFil_(messages[k], index).forEach(ref => {
        const x = demande(ref, creer);
        if (!x) return;
        (aClasser[x.nom] = aClasser[x.nom] || {})[t.getId()] = t;
        if (noms.indexOf(x.nom) < 0) noms.push(x.nom);
      });
      if (noms.length) classes.push({ messages: messages[k], noms: noms });
    });
  };
  const poses = {};
  const poser = () => {                               // les libellés posés, 100 fils à la fois ; puis les fils rangés quittent la boîte de réception
    const ranges = {};
    Object.keys(aClasser).forEach(nom => {
      const fils = Object.keys(aClasser[nom]).map(id => aClasser[nom][id]);
      delete aClasser[nom];
      try {
        for (let i = 0; i < fils.length; i += 100) libelle(nom).addToThreads(fils.slice(i, i + 100));
        poses[nom] = true;
        fils.forEach(t => { ranges[t.getId()] = t; });  // jamais un fil sans son libellé
      } catch (err) { console.error("Libellé Gmail « " + nom + " » : " + err); }
    });
    if (!ARCHIVER_RANGES) return;
    const l = Object.keys(ranges).map(id => ranges[id]);
    try { for (let i = 0; i < l.length; i += 100) GmailApp.moveThreadsToArchive(l.slice(i, i + 100)); }
    catch (err) { console.error("Gmail, e-mails rangés hors de la boîte de réception : " + err); }
  };
  return { tout: tout, libelles: libelles, poses: poses, classes: classes, demande: demande, classer: classer, poser: poser };
}

/* Chaque minute : les fils des dernières minutes pas encore vus (ou qui ont reçu un e-mail depuis) */
function nouveauxEmails() {
  if (!CLASSER_GMAIL) {                               // classement arrêté : la tâche s'enlève d'elle-même
    ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === "nouveauxEmails") ScriptApp.deleteTrigger(t); });
    return;
  }
  const cache = CacheService.getScriptCache(), debut = Date.now(), couleurs = COLORER_LIBELLES && typeof Gmail !== "undefined";
  if (cache.get("gmail:encours")) return;             // le passage d'avant n'a pas fini
  cache.put("gmail:encours", "1", 300);
  try {
    try {
      const depuis = Math.max(Number(cache.get("gmail:vite") || 0) || debut - 15 * 60000, debut - 3600000) - 5 * 60000;   // 5 minutes de marge
      const fils = GmailApp.search("after:" + Math.floor(depuis / 1000), 0, 100);
      const cles = fils.map(t => "gm:" + t.getId() + ":" + t.getLastMessageDate().getTime());
      const vus = cles.length ? cache.getAll(cles) : {};
      const neufs = fils.filter((t, k) => !vus[cles[k]]);
      if (neufs.length) {
        const c = classeurGmail_(demandesGmail_(), PropertiesService.getScriptProperties());
        c.classer(neufs, true);
        if (couleurs) marquerNouveaux_(c.classes, depuis, cache);   // avant de les sortir de la boîte de réception
        c.poser();
        if (couleurs) {                               // leurs libellés ont changé : relus pour les couleurs
          const l = [];
          c.classes.forEach(x => x.messages.forEach(m => l.push("gl:" + m.getId())));
          if (l.length) cache.removeAll(l);
        }
        const marques = {};
        cles.forEach(k => { marques[k] = "1"; });
        cache.putAll(marques, 21600);
      }
      cache.put("gmail:vite", String(debut), 21600);
    } catch (err) { console.error("Libellés Gmail (chaque minute) : " + err); }   // repris à la minute suivante
    if (couleurs) try { couleursLibelles_(cache); } catch (err) { console.error("Couleurs des libellés Gmail : " + err); }
  } finally { cache.remove("gmail:encours"); }
}

/* Les libellés en rouge : un libellé est rouge tant qu'il contient au moins un e-mail non lu (un nouvel e-mail, ou un
   e-mail remis en « non lu » à la main, comme pense-bête), et le libellé « Demandes du site » aussi tant qu'un de ses
   libellés l'est ; tout ouvert, il reprend sa couleur normale. Vérifié chaque minute. Les e-mails que le site envoie à
   l'entreprise (nouvelle demande, devis accepté, rétractation…) partent de la boîte elle-même et Gmail les marque comme
   lus : à leur arrivée, ils sont remis en « non lu ». Les couleurs passent par le service avancé « Gmail » (Services ›
   Gmail API, à ajouter dans l'éditeur) ; sans lui, pas de couleurs. Pour ne plus colorer : COLORER_LIBELLES = false. */
const COLORER_LIBELLES = true;
const COULEUR_NOUVEAU = { backgroundColor: "#fb4c2f", textColor: "#ffffff" };         // rouge
const COULEUR_SOBRE = { backgroundColor: "#cccccc", textColor: "#000000" };           // si Gmail refusait d'enlever la couleur
function marquerNouveaux_(classes, depuis, cache) {   // les e-mails du site à l'entreprise qui viennent d'arriver : remis en « non lu »
  const entreprise = DESTINATAIRE.toLowerCase(), l = [];
  classes.forEach(x => x.messages.forEach(m => {
    if (m.getDate().getTime() < depuis || !m.isInInbox() || m.isUnread()) return;
    const de = (/([^\s<>"]+@[^\s<>"]+)>?\s*$/.exec(m.getFrom() || "") || [])[1] || "";
    if (de.toLowerCase() === entreprise) l.push(m);
  }));
  if (!l.length) return;
  const cles = l.map(m => "gs:" + m.getId()), vus = cache.getAll(cles), marques = {};
  l.forEach((m, k) => {
    if (vus[cles[k]] || marques[cles[k]]) return;     // déjà fait une fois : ouvert depuis, on n'y touche plus
    m.markUnread();
    marques[cles[k]] = "1";
  });
  if (Object.keys(marques).length) cache.putAll(marques, 21600);
}
function couleursLibelles_(cache) {
  const props = PropertiesService.getScriptProperties(), prefixe = LIBELLE_PARENT + "/";
  let etat = lireJson_(props.getProperty("gmail:couleurs")), reprise = false;
  if (!etat) {                                        // (version d'avant : ses libellés en rouge sont repris)
    const ancien = lireJson_(props.getProperty("gmail:rouges")) || { libelles: {}, parent: false };
    etat = { rouges: {}, parent: !!ancien.parent };
    Object.keys(ancien.libelles || {}).forEach(nom => { if (ancien.libelles[nom].id) etat.rouges[nom] = ancien.libelles[nom].id; });
    reprise = true;
  }
  // 1. les e-mails non lus qui ont un libellé ; leurs libellés, gardés 20 minutes (100 lus au plus à chaque minute)
  const nonLus = [];
  let page = null, pages = 0;
  do {
    const o = { q: "is:unread has:userlabels", maxResults: 500 };
    if (page) o.pageToken = page;
    const r = Gmail.Users.Messages.list("me", o);
    (r.messages || []).forEach(x => nonLus.push(x.id));
    page = r.nextPageToken;
  } while (page && ++pages < 4);
  let complet = !page;                                // incomplet : rien n'est remis en couleur normale à tort
  const cles = nonLus.map(id => "gl:" + id), connus = cles.length ? cache.getAll(cles) : {}, lus = {}, ids = {};
  let demandes = 0;
  nonLus.forEach((id, k) => {
    let l = connus[cles[k]];
    if (l === undefined || l === null) {
      if (demandes >= 100) { complet = false; return; }
      demandes++;
      try { l = (Gmail.Users.Messages.get("me", id, { format: "minimal" }).labelIds || []).join(","); }
      catch (err) { if (/not ?found|404/i.test(String(err))) return; throw err; }   // supprimé entre-temps
      lus[cles[k]] = l;
    }
    String(l).split(",").forEach(i => { if (i) ids[i] = true; });
  });
  if (Object.keys(lus).length) cache.putAll(lus, 1200);
  if (!Object.keys(ids).length && !Object.keys(etat.rouges).length && !etat.parent && !reprise) return;   // rien de non lu, rien en rouge
  // 2. les noms des libellés (gardés 10 minutes ; relus quand un libellé inconnu apparaît)
  let noms = lireJson_(cache.get("gmail:noms"));
  if (!noms || Object.keys(ids).some(i => !noms[i])) {
    noms = {};
    (Gmail.Users.Labels.list("me").labels || []).forEach(x => { noms[x.id] = x.name; });
    cache.put("gmail:noms", JSON.stringify(noms), 600);
  }
  const voulus = {};
  Object.keys(ids).forEach(i => { if (noms[i] && noms[i].indexOf(prefixe) === 0) voulus[noms[i]] = i; });
  // 3. en rouge, les libellés qui ont un e-mail non lu ; les autres reprennent leur couleur normale
  const rouge = id => Gmail.Users.Labels.patch({ color: COULEUR_NOUVEAU }, "me", id);
  const normal = id => {                              // la couleur enlevée ; si Gmail la garde, une couleur sobre
    const x = Gmail.Users.Labels.get("me", id);
    const r = Gmail.Users.Labels.update({ id: id, name: x.name, labelListVisibility: x.labelListVisibility, messageListVisibility: x.messageListVisibility }, "me", id);
    if (r && r.color && r.color.backgroundColor === COULEUR_NOUVEAU.backgroundColor) Gmail.Users.Labels.patch({ color: COULEUR_SOBRE }, "me", id);
  };
  let change = reprise;
  try {
    Object.keys(voulus).forEach(nom => {
      if (etat.rouges[nom]) return;
      rouge(voulus[nom]);
      etat.rouges[nom] = voulus[nom];
      change = true;
    });
    if (complet) Object.keys(etat.rouges).forEach(nom => {
      if (voulus[nom]) return;
      try { normal(etat.rouges[nom]); } catch (err) { if (!/not ?found|404/i.test(String(err))) throw err; }   // libellé supprimé à la main
      delete etat.rouges[nom];
      change = true;
    });
    const parent = Object.keys(etat.rouges).length > 0;
    if (parent !== !!etat.parent) {
      const id = Object.keys(noms).filter(i => noms[i] === LIBELLE_PARENT)[0];
      if (id) { if (parent) rouge(id); else normal(id); }
      etat.parent = parent;
      change = true;
    }
  } finally {
    if (change) props.setProperty("gmail:couleurs", JSON.stringify(etat));
    if (reprise) props.deleteProperty("gmail:rouges");
  }
}

/* Toutes les 10 minutes : le passage complet */
function classerEmails_() {
  if (!CLASSER_GMAIL) return;
  const debut = Date.now(), props = PropertiesService.getScriptProperties(), index = demandesGmail_(), cache = CacheService.getScriptCache();
  const c = classeurGmail_(index, props);
  let crees = 0, finis = 0;
  // 1. le libellé des demandes qui n'en ont pas encore (une quarantaine à chaque passage)
  Object.keys(index.parRef).forEach(ref => {
    if (c.demande(ref, false) || crees >= 40 || Date.now() - debut > 60000) return;
    if (c.demande(ref, true)) crees++;
  });
  // 2. les fils récents : depuis le dernier passage complet, avec une demi-heure de marge
  const depuis = Number(c.tout["gmail:depuis"] || 0) || debut - 2 * 86400000;
  let fils = [], page;
  do { page = GmailApp.search("after:" + Math.floor((depuis - 30 * 60000) / 1000), fils.length, 100); fils = fils.concat(page); } while (page.length === 100 && fils.length < 500);
  c.classer(fils, true);
  c.poser();
  props.setProperty("gmail:depuis", String(debut));
  // 3. les e-mails d'avant, demande par demande, 50 fils à la fois, pendant 2 minutes au plus ; chaque demande garde
  //    où elle en est, et le passage suivant reprend là. Un fil déjà lu (pour une autre demande du même client) ne
  //    l'est pas deux fois.
  const lus = {};
  Object.keys(c.libelles).filter(ref => !c.libelles[ref].rattrape && index.parRef[ref]).forEach(ref => {
    if (Date.now() - debut > 120000) return;
    const x = c.libelles[ref], e = index.parRef[ref].email.toLowerCase();
    const q = '"' + ref + '"' + (index.parEmail[e] ? " OR from:" + e + " OR to:" + e : "");
    let n = x.page || 0, fini = false;
    while (Date.now() - debut <= 120000) {
      const l = GmailApp.search(q, n, 50), cles = l.map(t => "gr:" + t.getId());
      const deja = cles.length ? cache.getAll(cles) : {};
      c.classer(l.filter((t, k) => !deja[cles[k]] && !lus[cles[k]]), true);
      cles.forEach(k => { lus[k] = "1"; });
      n += l.length;
      if (l.length < 50 || n >= 2000) { fini = true; break; }
    }
    c.poser();
    if (Object.keys(lus).length) cache.putAll(lus, 21600);
    if (fini) { x.rattrape = true; delete x.page; finis++; } else x.page = n;
    props.setProperty("gmail:" + ref, JSON.stringify(x));          // noté tout de suite : rien n'est perdu si le passage est coupé
  });
  if (crees || finis) console.log("Gmail : " + crees + " libellé(s) créé(s), " + finis + " demande(s) rangée(s) depuis le début, " +
                                  Object.keys(c.poses).length + " libellé(s) posé(s)");
}

/* À lancer depuis l'éditeur, au besoin : les anciens e-mails de toutes les demandes sont repassés (au fil des passages) */
function reclasserEmails() {
  const props = PropertiesService.getScriptProperties(), tout = props.getProperties();
  Object.keys(tout).filter(k => k.indexOf("gmail:") === 0 && FORME_REFERENCE.test(k.slice(6))).forEach(k => {
    const x = lireJson_(tout[k]);
    if (x) { x.rattrape = false; delete x.page; props.setProperty(k, JSON.stringify(x)); }
  });
  classerEmails_();
}

/* --- rappel à l'entreprise : des réserves encore ouvertes à 3 jours de la date limite de levée, puis le lendemain de cette date --- */
function rappelsLevee_() {
  const props = PropertiesService.getScriptProperties(), tout = props.getProperties();
  const aujourdhui = Utilities.formatDate(new Date(), "Europe/Paris", "yyyy-MM-dd");
  Object.keys(tout).filter(k => k.indexOf("chantier:") === 0).forEach(k => {
    const c = lireJson_(tout[k]), r = c && c.reception;
    if (!r || r.etat !== "signee" || !r.restantes || !r.delai) return;
    const reference = k.slice("chantier:".length);
    const jours = Math.round((new Date(r.delai + "T12:00:00Z") - new Date(aujourdhui + "T12:00:00Z")) / 86400000);
    const genre = jours < 0 ? "depasse" : jours <= 3 ? "bientot" : "";
    const cle = "rappel-levee:" + reference, deja = tout[cle] || "";
    if (!genre || deja.indexOf(r.delai + ":" + genre) >= 0) return;
    props.setProperty(cle, (deja + " " + r.delai + ":" + genre).trim());   // noté avant l'envoi : jamais deux fois
    const dem = demandeParReference_(reference);
    envoyer_({
      to: DESTINATAIRE, name: NOM + " · site",
      subject: reference + " · " + (genre === "depasse" ? "délai de levée des réserves dépassé" : "réserves à lever avant le " + jourCourt_(r.delai)),
      body: [(dem ? dem.nom + " (" + [dem.cp, dem.commune].filter(Boolean).join(" ") + ")" : "Demande " + reference) + " : " +
             r.restantes + " réserve" + (r.restantes > 1 ? "s" : "") + " encore à lever, " +
             (genre === "depasse" ? "alors que la date limite convenue à la réception était le " : "date limite convenue à la réception : ") + jourLong_(r.delai) + ".", "",
             "Pour la visite de levée des réserves, avec le client : " + SITE + "chantier.html#" + reference].join("\n")
    });
  });
}

/* ---------- Toutes les 10 minutes : « Votre devis est prêt », au client dont le devis vient d'être déposé ---------- */
async function prevenirDevis() {
  let erreur = null;
  try { prevenirClients_(); } catch (err) { erreur = err; }
  try { await tamponnerEnAttente_(); } catch (err) { console.error("Tampons : " + err); }   // un devis accepté dont le tampon n'est pas encore fait
  try { await pvEnAttente_(); } catch (err) { console.error("Procès-verbaux : " + err); }   // un procès-verbal signé pas encore établi
  try { rappelsLevee_(); } catch (err) { console.error("Rappels de levée : " + err); }        // des réserves à lever bientôt
  try { classerEmails_(); } catch (err) { console.error("Libellés Gmail : " + err); }       // un libellé Gmail par demande
  if (erreur) throw erreur;
}
function prevenirClients_() {
  const verrou = LockService.getScriptLock();
  if (!verrou.tryLock(5000)) return;
  try {
    const reglages = PropertiesService.getScriptProperties();
    const racine = reglages.getProperty("DOSSIER");
    const maintenant = new Date();
    const depuis = Utilities.formatDate(new Date(maintenant.getTime() - 30 * 86400000), "UTC", "yyyy-MM-dd'T'HH:mm:ss");
    const fichiers = DriveApp.searchFiles("title contains 'Devis' and trashed = false and modifiedDate > '" + depuis + "'");
    let feuille = null, lignes = null, colonne = 0;
    while (fichiers.hasNext()) {
      const f = fichiers.next();
      try {
        if (reglages.getProperty("prevenu:" + f.getId())) continue;                      // déjà envoyé
        if (!/^devis/i.test(f.getName().normalize("NFD").replace(/[̀-ͯ]/g, ""))) continue;
        if (maintenant - f.getLastUpdated() < ATTENTE_DEVIS * 60000) continue;           // déposé il y a moins de 5 minutes
        const reference = referenceDuDossier_(f, racine);
        if (!reference) continue;                                                          // pas dans le dossier d'une demande
        feuille = feuille || SpreadsheetApp.openById(reglages.getProperty("FEUILLE")).getSheets()[0];
        lignes = lignes || (feuille.getLastRow() > 1 ? feuille.getRange(2, 1, feuille.getLastRow() - 1, COLONNES.length).getValues() : []);
        const k = lignes.findIndex(l => String(l[0]).toUpperCase() === reference);
        if (k < 0) continue;
        const l = lignes[k], col = c => COLONNES.indexOf(c);
        const email = String(l[col("E-mail")]).trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) continue;
        const nouvelle = !!reglages.getProperty("devis:" + reference);                    // une version a déjà été envoyée
        const date = l[col("Date")] instanceof Date ? " du " + Utilities.formatDate(l[col("Date")], "Europe/Paris", "dd/MM/yyyy") : "";
        if (ALERTE_DEVIS) MailApp.sendEmail({
          to: email,
          replyTo: DESTINATAIRE,
          name: NOM,
          subject: NOM + " · " + (nouvelle ? "nouvelle version de votre devis" : "votre devis est prêt") + " (demande " + reference + ")",
          body: [
            "Bonjour " + l[col("Nom")] + ",",
            "",
            (nouvelle ? "Voici la nouvelle version de votre devis" : "Votre devis est prêt") + ", pour votre demande " + reference + date + ".",
            "Vous le trouverez en pièce jointe, et aussi sur notre site, rubrique « Mon projet », où vous pouvez nous envoyer vos remarques :",
            SITE + "?ref=" + reference + "#contact",
            "",
            "Pour toute question, répondez simplement à cet e-mail, ou appelez-nous au " + TELEPHONE + " en rappelant votre référence.",
            "",
            "À bientôt,",
            NOM
          ].join("\n"),
          attachments: [documentDevis_(f, reference)]
        });
        reglages.setProperty("prevenu:" + f.getId(), maintenant.toISOString());
        reglages.setProperty("devis:" + reference, f.getId());
        // dans le tableau, colonne « Devis » : le lien du devis (un clic l'ouvre) et la date d'envoi au client
        colonne = colonne || colonne_(feuille, "Devis", 300);
        const texte = f.getName() + (ALERTE_DEVIS
          ? " · envoyé au client le " + Utilities.formatDate(maintenant, "Europe/Paris", "dd/MM/yyyy 'à' HH'h'mm")
          : " · déposé le " + Utilities.formatDate(f.getLastUpdated(), "Europe/Paris", "dd/MM/yyyy"));
        feuille.getRange(k + 2, colonne).setRichTextValue(SpreadsheetApp.newRichTextValue().setText(texte).setLinkUrl(f.getUrl()).build());
        // le statut avance à « Devis envoyé », s'il n'en était pas encore là (ou revient des « Remarques du client »)
        const avant = String(l[col("Statut")]);
        if (ALERTE_DEVIS && (STATUTS.indexOf(avant) < STATUTS.indexOf("Devis envoyé") || avant === "Remarques du client" || avant === "Rétractation")) {
          feuille.getRange(k + 2, col("Statut") + 1).setValue("Devis envoyé");
          l[col("Statut")] = "Devis envoyé";
        }
        console.log("Devis " + f.getName() + (ALERTE_DEVIS ? " envoyé à " + email : " noté dans le tableau") + " (" + reference + ")");
      } catch (err) {
        console.error("Devis " + f.getName() + " : " + err);                              // un fichier en échec n'arrête pas les autres
      }
    }
  } finally {
    verrou.releaseLock();
  }
}

function colonne_(feuille, titre, largeur) {        // le numéro de la colonne qui porte ce titre ; créée au bout du tableau si elle manque
  const n = Math.max(feuille.getLastColumn(), 1);
  const titres = feuille.getRange(1, 1, 1, n).getValues()[0].map(t => String(t).trim().toLowerCase());
  const i = titres.indexOf(titre.toLowerCase());
  if (i >= 0) return i + 1;
  const c = Math.max(n, COLONNES.length) + 1;
  feuille.getRange(1, c).setValue(titre).setFontWeight("bold").setBackground("#0e1d40").setFontColor("#f7c600");
  feuille.setColumnWidth(c, largeur);
  return c;
}

function referenceDuDossier_(fichier, racine) {     // la référence du dossier de demande qui contient ce fichier
  const parents = fichier.getParents();
  while (parents.hasNext()) {
    const p = parents.next();
    const m = /^(NI-\d{6}-[2-9A-HJKMNP-Z]{4}) - /.exec(p.getName());
    if (!m) continue;
    const grandsParents = p.getParents();
    while (grandsParents.hasNext()) if (grandsParents.next().getId() === racine) return m[1];
  }
  return null;
}

function demande_(reference, email) {               // la demande, seulement si la référence ET l'adresse e-mail vont ensemble
  if (!FORME_REFERENCE.test(reference) || !email) return null;
  if (dejaTrop_("echecs:" + reference, 10, true) || dejaTrop_("echecs", 300, true)) return null;
  const feuille = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty("FEUILLE")).getSheets()[0];
  const n = feuille.getLastRow() - 1;
  const lignes = n > 0 ? feuille.getRange(2, 1, n, COLONNES.length).getValues() : [];
  const i = c => COLONNES.indexOf(c);
  const k = lignes.findIndex(l => String(l[0]).toUpperCase() === reference && String(l[i("E-mail")]).trim().toLowerCase() === email.toLowerCase());
  const l = lignes[k];
  if (!l) {                                           // trop d'essais manqués : on ne répond plus pendant une heure
    dejaTrop_("echecs:" + reference, 10);
    dejaTrop_("echecs", 300);
    return null;
  }
  return ligneDemande_(l, k);
}
function ligneDemande_(l, k) {                        // une ligne du tableau des demandes
  const i = c => COLONNES.indexOf(c);
  return { reference: String(l[0]).toUpperCase(), nom: String(l[i("Nom")]), email: String(l[i("E-mail")]).trim(),
           date: l[i("Date")] instanceof Date ? Utilities.formatDate(l[i("Date")], "Europe/Paris", "yyyy-MM-dd") : "",
           dossier: String(l[i("Dossier")]), ligne: k + 2, statut: String(l[i("Statut")]),
           tel: String(l[i("Téléphone")]).trim(), cp: String(l[i("Code postal")]).trim(), commune: String(l[i("Commune")]).trim() };
}

function dossierDemande_(reference, adresse) {
  const m = /folders\/([A-Za-z0-9_-]{10,})/.exec(adresse || "");
  const connu = m && trouver_(() => DriveApp.getFolderById(m[1]));
  if (connu && !connu.isTrashed()) return connu;
  const racine = trouver_(() => DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty("DOSSIER")));
  const trouves = racine ? racine.searchFolders('title contains "' + reference + '"') : null;
  while (trouves && trouves.hasNext()) {
    const d = trouves.next();
    if (!d.isTrashed() && d.getName().indexOf(reference) === 0) return d;
  }
  return null;
}

function devisDe_(dossier) {                         // les fichiers « Devis… » du dossier, le plus récent d'abord
  const liste = [];
  const fichiers = dossier.getFiles();
  while (fichiers.hasNext()) {
    const f = fichiers.next();
    if (!f.isTrashed() && /^devis/i.test(f.getName().normalize("NFD").replace(/[\u0300-\u036f]/g, ""))) liste.push(f);
  }
  return liste.sort((a, b) => b.getLastUpdated() - a.getLastUpdated());
}

function documentDevis_(fichier, reference) {       // un Google Doc ou Sheet devient un PDF ; un PDF ou une image reste tel quel
  const type = fichier.getMimeType();
  const blob = /^application\/vnd\.google-apps\./.test(type) ? fichier.getAs(MimeType.PDF) : fichier.getBlob();
  if (!/\.[A-Za-z0-9]{2,5}$/.test(blob.getName())) blob.setName(fichier.getName() + ".pdf");
  return blob;
}

function dejaTrop_(cle, max, lireSeulement) {       // compteur sur une heure (essais manqués, e-mails envoyés)
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get(cle) || 0);
  if (n >= max) return true;
  if (!lireSeulement) cache.put(cle, String(n + 1), 3600);
  return false;
}

/* ---------- Outils ---------- */
function nouvelleReference_(date) {
  let fin = "";
  for (let i = 0; i < 4; i++) fin += SIGNES.charAt(Math.floor(Math.random() * SIGNES.length));
  return PREFIXE + "-" + Utilities.formatDate(date, "Europe/Paris", "yyMMdd") + "-" + fin;
}
function json_(objet) {
  return ContentService.createTextOutput(JSON.stringify(objet)).setMimeType(ContentService.MimeType.JSON);
}
function texte_(valeur, max) {
  return String(valeur == null ? "" : valeur).replace(/\r\n?/g, "\n").trim().slice(0, max);
}
function propre_(nom) {                              // nom utilisable pour un fichier ou un dossier Drive
  return String(nom).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim();
}
function sansFormule_(valeur) {                      // une case qui commence par = + - @ n'est pas lue comme une formule
  return typeof valeur === "string" && /^[=+\-@]/.test(valeur) ? "'" + valeur : valeur;
}
function trouver_(ouvrir) {
  try { return ouvrir(); } catch (e) { return null; }
}
