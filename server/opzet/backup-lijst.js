/* WAT ER IN EEN BACKUP HOORT -- OP EEN PLEK, EN NU OOK BUITEN DE BACKUP.

   Deze twee lijsten stonden in ./backup.js, binnen de fabrieksfunctie. Ze zijn
   hierheen gegaan toen server/backupstand.js ze nodig had om NA te kijken of
   een backup compleet is: dat bestand heeft geen fs, db of accounts en kan de
   fabriek dus niet optuigen. Ze daar opnieuw intypen zou precies de fout zijn
   die hieronder beschreven staat.
     Deze opsomming stond twee keer letterlijk in backupData (een keer voor de
   lokale kopie, een keer voor RTG_BACKUP_DIR), en er ontbraken drie dingen die
   er alle drie in horen:

   - grootboek.db: het transactiegrootboek (db/tx/sqliteachter.js) is een EIGEN
     sqlite-bestand, niet store.db. In de standaardopslag liggen daar de
     bestellingen en boekingen in. Die stonden dus in geen enkele backup.
   - archief/: alles wat buiten het RAM-venster is geveegd (archief.js). Juist
     de oudste gegevens -- de enige die je niet meer uit het geheugen kunt
     halen -- werden niet bewaard.
   - papieren.json: het datalek-belschema en de AVG-antwoorden. Dat bestand
     staat bewust buiten de database EN in .gitignore, dus een backup was de
     enige plek waar het kon overleven. Sinds de eigenaar het in de boardroom
     invult, is dat geen theorie meer.

   Twee lijsten van hetzelfde lopen uiteen zodra iemand er een aanraakt; dat is
   precies hoe grootboek.db erbuiten kon vallen. Vandaar een. */
const path = require('path');

// WAL-namen blijven nodig voor de controle van oudere dagsets. De schrijver
// maakt nieuwe .db-bestanden met SQLite zelf en registreert die snapshots;
// hun levende WAL wordt niet afzonderlijk gekopieerd.
const BACKUP_BESTANDEN = ['db.json', 'rtg.db', 'rtg.db-wal', 'store.db', 'store.db-wal',
    'grootboek.db', 'grootboek.db-wal', 'storingen.db', 'storingen.db-wal', 'papieren.json', 'vrijgave-stand.json'];
  /* DE BESTANDSOPSLAG HOORT ER OOK BIJ.

   Hier stond alleen 'archief'. De database ging mee, de BESTANDEN niet -- en
   de verwijzingen ernaar wel. Een teruggezette backup gaf dus een systeem dat
   naar bestanden wijst die er niet zijn: paspoortscans, media in de Salon,
   gedeelde bestanden, en de outbox met alles wat nog niet bezorgd was.

   Dit is dezelfde soort fout als de sleutels die niet in de backup zaten:
   bewaren wat naar iets verwijst, zonder te bewaren waarnaar het verwijst.

   'uploads' draagt ook de identiteitsscans, dus deze mappen staan met dezelfde
   rechten (0700/0600) in de backup als daarbuiten -- zie kopieerMap. */
/* 'journaal' hoort hier sinds het doorgeefjournaal uit de database is gehaald
   (24 augustus 2026). Zolang het een collectie was, ging het vanzelf mee in
   store.db; als bestand doet het dat niet. Dit is letterlijk de fout die
   hierboven beschreven staat bij grootboek.db en papieren.json -- iets verhuist
   naar buiten de database en valt daarmee stilzwijgend uit de backup. */
/* 'mailbijlagen', 'appstore' en 'geheugen', en hierboven storingen.db en
   vrijgave-stand.json, kwamen er op 22 december 2026 bij. Zelfde fout, voor de
   vierde keer: elk van de vijf kreeg een eigen plek in de datamap en niemand
   dacht aan deze lijst. Daarom is er nu ook een derde lijst, en een meter
   (vreemdInDatamap) die elke naam meldt die in geen van de drie staat. */
const BACKUP_MAPPEN = ['archief', 'uploads', 'media', 'bestanden', 'mailbijlagen', 'appstore',
  'outbox', 'journaal', 'geheugen'];
/* Losse bestanden met een eigen naam: eenmaal geschreven veranderen ze niet of
   zelden. Daarvan kopieert de ronde na de eerste van de dag alleen het verschil
   (./backup-kopie.js). De andere mappen horen als geheel bij elkaar en gaan in
   een keer mee. */
const INHOUD_MAPPEN = new Set(['uploads', 'media', 'bestanden', 'mailbijlagen', 'appstore']);

/* WAT ER BEWUST NIET IN ZIT, met de reden. Een naam hier is een besluit. */
const BACKUP_NIET = {
  backups: 'de back-ups zelf',
  theater: 'filmpjes van leden, tot 400 MB per stuk: veertien dagkopieen daarvan passen niet op de schijf. ' +
    'Na het verlies van de server zijn ze dus weg; een eigen opslag ervoor is een besluit van de eigenaar',
  tls: 'certificaten en hun sleutels: een certificaat is opnieuw aan te vragen, en een sleutel hoort niet bij de gegevens',
  quarantaine: 'uploads die nog gekeurd worden; wat is goedgekeurd staat in uploads, media of bestanden',
  vertaalkast: 'bewaarde vertalingen van de interface; vult zichzelf weer',
  navigatie: 'kaartpakketten; opnieuw te bouwen uit de bron',
  toestel: 'modelbestanden voor op het toestel; opnieuw neer te zetten',
  dooskas: 'de lokale voorraad van een Zaakdoos; komt weer van de server',
  'dooswifi.json': 'de wifi-instelling van een Zaakdoos; komt weer van de server',
  vloot: 'losse processen zonder gedeelde database; elk maakt in zijn eigen map een eigen dagback-up'
};

/* Sleutels horen hier niet in (PRODUCTION.md, "De sleutels zitten NIET in de
   backup"): wie een back-up steelt mag niet ook de sleutel hebben. Ze gaan in
   de sleutelset, een eigen verzegeld pakket op een andere plek
   (scripts/docker/backup.sh, RTG_BACKUP_SLEUTELSET). */
const SLEUTELMATERIAAL = /\.(key|ring)$/;
// Halve schrijfacties, nevenbestanden van SQLite, en wat een herstel opzij zette.
const VLUCHTIG = /^(\.|voor-herstel-)|\.tmp$|\.db-(wal|shm|journal)$/;

/* Welke namen in de datamap staan in geen enkele lijst? Dat is de vraag die
   alle vijf de gaten hierboven had laten zien voordat iemand een herstel deed. */
function vreemdInDatamap(namen) {
  const bekend = new Set([...BACKUP_BESTANDEN, ...BACKUP_MAPPEN, ...Object.keys(BACKUP_NIET)]);
  return namen.filter(n => !bekend.has(n) && !SLEUTELMATERIAAL.test(n) && !VLUCHTIG.test(n)).sort();
}

/* Waar een bestand van de lijst werkelijk ligt. Altijd in de datamap, op een na:
   de live-opstelling zet papieren.json met RTG_PAPIEREN_FILE in een eigen
   compliance-map (server/papieren/opslag.js zegt waarom). De back-up zocht hem
   toch in de datamap, vond niets, en sloeg hem over -- juist in productie zat
   het belschema voor een datalek dus in geen enkele back-up. */
function bronVan(datamap, naam, env = process.env) {
  if (naam === 'papieren.json' && env.RTG_PAPIEREN_FILE) return path.resolve(env.RTG_PAPIEREN_FILE);
  return path.join(datamap, naam);
}

module.exports = { BACKUP_BESTANDEN, BACKUP_MAPPEN, INHOUD_MAPPEN, BACKUP_NIET, vreemdInDatamap, bronVan };
