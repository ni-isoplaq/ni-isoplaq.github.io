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
 */

const DESTINATAIRE = "ni.isoplaq@gmail.com";       // qui reçoit les demandes
const NOM = "Ni Isoplaq";
const MAX_FICHIERS = 10;
const MAX_TOTAL = 25 * 1024 * 1024;                 // au-delà, la demande est refusée (le site limite déjà à 20 Mo)
const MAX_PIECES_JOINTES = 15 * 1024 * 1024;        // au-delà, l'e-mail donne les liens Drive au lieu des pièces jointes
const ACCUSE_RECEPTION = true;                     // false : ne pas écrire au client
const PREFIXE = "NI";
const SIGNES = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";    // ni 0, O, 1, I, L : une référence se dicte sans erreur
const FORME_REFERENCE = /^NI-\d{6}-[2-9A-HJKMNP-Z]{4}$/;
const STATUTS = ["Nouvelle demande", "Client contacté", "Visite prévue", "Devis envoyé", "Devis accepté", "Travaux en cours", "Terminé", "Sans suite"];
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
  // Statut de chaque demande : une liste à choisir, pour suivre le projet
  feuille.getRange("C2:C").setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUTS, true).build());
  MailApp.sendEmail({
    to: DESTINATAIRE,
    name: NOM + " · site",
    subject: "Site " + NOM + " : la réception des demandes est prête",
    body: "Bonjour,\n\nLa réception des demandes du site est installée.\n\n" +
          "Dossier des documents : " + dossier.getUrl() + "\n" +
          "Tableau des demandes : " + classeur.getUrl() + "\n" +
          "Photos des réalisations (« " + DOSSIER_PHOTOS + " ») : " + photos.getUrl() + "\n\n" +
          "Dernière étape : Déployer › Nouveau déploiement › Application Web (voir le README)."
  });
  Logger.log("Dossier : " + dossier.getUrl());
  Logger.log("Tableau : " + classeur.getUrl());
  Logger.log("Photos des réalisations : " + photos.getUrl() + " (" + realisations_().realisations.length + " réalisation(s) trouvée(s))");
  Logger.log("Un e-mail de confirmation a été envoyé à " + DESTINATAIRE + ".");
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

    // 1. Les documents, dans un dossier à part pour cette demande
    let dossier = null;
    const enregistres = pieces.map(p => {
      dossier = dossier || racine.createFolder(reference + " - " + propre_(nom) + " - " + propre_(commune || cp));
      const fichier = dossier.createFile(p.blob);
      fichier.setDescription(p.description);
      return { description: p.description, nomFichier: p.nomFichier, url: fichier.getUrl(), blob: p.blob };
    });

    // 2. Une ligne dans le tableau des demandes, la référence en premier
    feuille.appendRow([
      reference, quandRecu, STATUTS[0], nom, "'" + tel, email, "'" + cp, commune, quand, travaux.join(", "), projet,
      enregistres.map((f, i) => (i + 1) + ". " + f.description + " : " + f.nomFichier).join("\n"),
      dossier ? dossier.getUrl() : ""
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
      corps.push("", "Dossier : " + dossier.getUrl());
    }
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
