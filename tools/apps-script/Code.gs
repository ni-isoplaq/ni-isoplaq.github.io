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
 * reçoit le lien du certificat. Une minute plus tard, la tâche « tamponnerDevis » établit le devis signé (« Accepté -
 * Devis… ») : un tampon « BON POUR ACCORD » sur sa dernière page (date et heure, nom, e-mail, téléphone, adresse, fin du
 * délai de rétractation) et une page « Acceptation du devis » à la fin. Elle l'envoie par e-mail, avec le certificat, au
 * client et à l'entreprise. Le tampon utilise la bibliothèque libre pdf-lib, téléchargée à chaque fois et vérifiée par son
 * empreinte (PDFLIB_SHA256) : si elle manque, ou si le devis n'est pas un PDF ou une image, le devis est envoyé sans tampon. Rétractation : 14 jours (le jour de l'acceptation ne compte pas, prolongé au premier jour ouvrable
 * s'il finit un samedi, un dimanche ou un jour férié), avec le bouton « Me rétracter » du site : accusé de réception
 * en PDF et par e-mail, statut « Rétractation ».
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
const STATUTS = ["Nouvelle demande", "Client contacté", "Visite prévue", "Devis envoyé", "Remarques du client", "Devis accepté", "Rétractation", "Travaux en cours", "Terminé", "Sans suite"];
const ADRESSE = "3 rue Joachim du Bellay, 31100 Toulouse";   // adresse postale : elle figure sur le formulaire de rétractation
const IDENTITE = "NI ISOPLAQ · SASU au capital de 3 000 € · 818 817 843 R.C.S. Toulouse · " + ADRESSE;  // en tête des certificats
// pdf-lib 1.17.1 (licence MIT), pour le tampon du devis signé : rien n'est exécuté si l'empreinte du fichier téléchargé n'est pas celle-ci
const PDFLIB_URLS = ["https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js", "https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js"];
const PDFLIB_SHA256 = "0f9a5cad07941f0826586c94e089d89b918c46e5c17cf2d5a3c6f666e3bc694f";
const MAX_REMARQUE = 3000;                          // caractères, pour les remarques du client sur son devis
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
  // Statut de chaque demande : une liste à choisir, pour suivre le projet
  feuille.getRange("C2:C").setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUTS, true).build());
  // Toutes les 10 minutes : prévenir les clients dont le devis vient d'être déposé
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === "prevenirDevis")) {
    ScriptApp.newTrigger("prevenirDevis").timeBased().everyMinutes(10).create();
  }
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
               acceptation: acceptationPublique_(lireAcceptation_(reference)),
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
  // un devis du dossier, ou un document de l'acceptation (devis signé, certificat, accusé de rétractation)
  const id = String(d.id || ""), a = lireAcceptation_(reference);
  let fichier = tous.filter(f => f.getId() === id)[0], genre = "devis";
  if (!fichier && a && [a.copieId, a.certificatId, a.retractationId].indexOf(id) >= 0) {
    fichier = trouver_(() => DriveApp.getFileById(id));
    if (fichier && fichier.isTrashed()) fichier = null;
    genre = id === a.copieId ? "signe" : id === a.certificatId ? "certificat" : "retractation";
  }
  if (!fichier) return { ok: false, erreur: "Ce devis n'est plus disponible." };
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
                               retractation: "accusé de réception de votre rétractation" }[genre] + ", demande " + reference,
      body: ["Bonjour " + dem.nom + ",", "", { devis: "Voici votre devis", signe: "Voici votre devis accepté", certificat: "Voici le certificat d'acceptation de votre devis",
                                              retractation: "Voici l'accusé de réception de votre rétractation" }[genre] + ", pour votre demande " + reference + ".",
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
    const code = String(parseInt(Utilities.getUuid().replace(/-/g, "").slice(0, 12), 16) % 1000000).padStart(6, "0");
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
    // le devis signé, avec le tampon, est établi juste après par tamponnerDevis, à partir de cette copie
    const copie = dossier.createFile(Utilities.newBlob(octets, doc.getContentType(), "Accepté (copie exacte) - " + dernier.getName().replace(/\.[A-Za-z0-9]{2,5}$/, "") + extension));
    copie.setDescription("Devis présenté et accepté le " + quand_(maintenant) + " par " + nom + " (" + dem.email + "), sans tampon. Empreinte SHA-256 : " + a.empreinte);
    a.originalId = a.copieId = copie.getId();
    const certificat = dossier.createFile(pdf_("Certificat d'acceptation - " + reference + ".pdf", certificatHtml_(reference, a)));
    a.certificatId = certificat.getId();
    reglages.setProperty("acceptation:" + reference, JSON.stringify(a));
    try {                                             // dans une minute environ ; sinon, au plus tard avec prevenirDevis (10 minutes)
      if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === "tamponnerDevis")) {
        ScriptApp.newTrigger("tamponnerDevis").timeBased().after(15 * 1000).create();
      }
    } catch (err) {
      console.error("Tâche tamponnerDevis : " + err);
    }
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

function lireAcceptation_(reference) {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty("acceptation:" + reference) || "null"); } catch (e) { return null; }
}
function acceptationPublique_(a) {                  // ce que le site montre au client
  return a ? { date: a.date, devisId: a.devisId, devisNom: a.devisNom, copieId: a.copieId, certificatId: a.certificatId, fin: a.fin,
               anticipe: !!a.anticipe, retracte: a.retracte || "", retractationId: a.retractationId || "",
               tampon: a.tampon === "attente" || a.tampon === "en cours" ? "attente" : "" } : null;
}
function majTableau_(reference, statut, changer, texte, lien) {   // statut et colonne « Acceptation » de la demande
  try {
    const feuille = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty("FEUILLE")).getSheets()[0];
    const n = feuille.getLastRow() - 1;
    const k = n > 0 ? feuille.getRange(2, 1, n, 1).getValues().findIndex(l => String(l[0]).toUpperCase() === reference) : -1;
    if (k < 0) return;
    const cs = COLONNES.indexOf("Statut") + 1;
    if (changer(String(feuille.getRange(k + 2, cs).getValue()))) feuille.getRange(k + 2, cs).setValue(statut);
    feuille.getRange(k + 2, colonne_(feuille, "Acceptation", 360))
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
async function tamponnerDevis() {
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === "tamponnerDevis") ScriptApp.deleteTrigger(t); });
  await tamponnerEnAttente_();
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

/* ---------- Toutes les 10 minutes : « Votre devis est prêt », au client dont le devis vient d'être déposé ---------- */
async function prevenirDevis() {
  let erreur = null;
  try { prevenirClients_(); } catch (err) { erreur = err; }
  try { await tamponnerEnAttente_(); } catch (err) { console.error("Tampons : " + err); }   // un devis accepté dont le tampon n'est pas encore fait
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
  const date = l[i("Date")] instanceof Date ? Utilities.formatDate(l[i("Date")], "Europe/Paris", "yyyy-MM-dd") : "";
  return { nom: String(l[i("Nom")]), email: String(l[i("E-mail")]).trim(), date: date, dossier: String(l[i("Dossier")]), ligne: k + 2,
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
