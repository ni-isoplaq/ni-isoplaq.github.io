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
const STATUTS = ["Nouvelle demande", "Client contacté", "Visite prévue", "Devis envoyé", "Remarques du client", "Devis accepté", "Travaux en cours", "Terminé", "Sans suite"];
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
               remarque: remarque && devis.length && remarque > devis[0].maj ? remarque : "" };
    }) };
  }
  const reference = texte_(d.reference, 20).toUpperCase();
  const dem = demande_(reference, texte_(d.email, 160));
  if (!dem) return { ok: false, erreur: "Référence ou adresse e-mail inconnue." };
  const dossier = dossierDemande_(reference, dem.dossier);
  const fichier = dossier && devisDe_(dossier).filter(f => f.getId() === String(d.id || ""))[0];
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
      subject: NOM + " · votre devis, demande " + reference,
      body: ["Bonjour " + dem.nom + ",", "", "Voici votre devis, pour votre demande " + reference + ".",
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

/* ---------- Toutes les 10 minutes : « Votre devis est prêt », au client dont le devis vient d'être déposé ---------- */
function prevenirDevis() {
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
        if (ALERTE_DEVIS && (STATUTS.indexOf(avant) < STATUTS.indexOf("Devis envoyé") || avant === "Remarques du client")) {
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
  return { nom: String(l[i("Nom")]), email: String(l[i("E-mail")]).trim(), date: date, dossier: String(l[i("Dossier")]), ligne: k + 2 };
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
