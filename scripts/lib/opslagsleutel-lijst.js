/* WAT ER ONDER RTG_ENC_KEY LIGT, EN WIE HET SCHRIJFT.

   scripts/opslagsleutel.js telt en hersleutelt wat hier staat, en zegt op grond
   daarvan of de ring leeg mag. Een plek die hier ontbreekt, blijft onder de oude
   sleutel liggen terwijl het commando "klaar" zegt. Daarom draagt elke plek haar
   schrijvers: test/opslagsleutel-lijst.test.js legt die naast de code, en een nieuw
   bestand dat zegelt zonder hier te staan laat die toets zakken.

   Rijen die de identiteitskluis verzegelt (rtg.db, de tabel users) horen hier niet
   bij: die hebben een eigen sleutel en een eigen commando (kluisbeheer). */
'use strict';

/* Een kolom per tabel, met dezelfde namen in SQLite en in PostgreSQL. `brok` is
   het aantal rijen per transactie: een collectie in kv is soms megabytes groot en
   gaat dus alleen. */
const TABELLEN = [
  { tabel: 'kv', sleutel: ['key'], kolom: 'val', brok: 1,
    schrijvers: ['server/db/sqlite.js', 'server/pg/index.js', 'server/db/audit-compat.js'] },
  // blokken van grote geldlijsten; hun inhoudsopgave staat in kv
  { tabel: 'kv_blok', sleutel: ['key', 'naam'], kolom: 'val', brok: 50,
    schrijvers: ['server/db/sqlite-blokken.js', 'server/pg/blokken.js'] },
  // deze drie krijgen hun zegel van de schrijver van kv (naarStore); de auditrijen zijn er alleen in SQLite
  { tabel: 'audit_meta', sleutel: ['naam'], kolom: 'extra', brok: 200, schrijvers: [] },
  { tabel: 'audit_rij', sleutel: ['naam', 'nr'], kolom: 'waarde', brok: 200, schrijvers: [] },
  { tabel: 'economische_boekingen', sleutel: ['sleutel'], kolom: 'antwoord', brok: 200, schrijvers: [] },
  { tabel: 'tx_ledger', sleutel: ['soort', 'ref'], kolom: 'data', brok: 200, schrijvers: ['server/db/tx/rij.js'] },
  { tabel: 'ontvangsten', sleutel: ['id'], kolom: 'inhoud', brok: 200, schrijvers: ['server/storingen/opslag.js'] }
];

/* Mappen in de datamap. Alleen bestanden met de naam die de schrijver geeft tellen
   mee; wat er verder verzegeld in staat, komt bij "onbekend" terecht. */
const MAPPEN = [
  { map: 'uploads', vorm: 'bestand', naam: /^\d+-.*\.[A-Za-z0-9]+$/, schrijvers: ['server/routes/auth/verificatie.js'] },
  { map: 'media', vorm: 'bestand', naam: /^(prive-)?[0-9a-f]{32}\.[a-z0-9]+$/,
    schrijvers: ['server/media.js', 'server/media/prive-leven.js'] },
  { map: 'bestanden', vorm: 'bestand', naam: /^[0-9a-f]{32}\.bin$/, schrijvers: ['server/kern/bestanden-bytes.js'] },
  { map: 'mailbijlagen', vorm: 'bestand', naam: /^[0-9a-f]{24}$/, schrijvers: ['server/kern/mailbijlage.js'] },
  { map: 'outbox', vorm: 'tekst', naam: /\.(eml\.enc|txt)$/, schrijvers: ['server/mail-outbox.js'] },
  { map: 'journaal', vorm: 'regels', naam: /^(huidig|\d{13}|migratie-v1-[0-9a-f]{32})\.log$/,
    schrijvers: ['server/kern/journaalbestand.js'] },
  { map: 'archief', vorm: 'regels', naam: /\.jsonl$/, schrijvers: ['server/archiefregels.js'] },
  // een eigen zegel (RTGMEM1), dezelfde sleutel
  { map: 'geheugen', vorm: 'geheugen', naam: /^(manifest|k-[0-9a-f]{20})\.rtgm(\.bak)?$/,
    schrijvers: ['server/db/geheugen.js', 'server/db/geheugen-kluis.js'] }
];
const DB_JSON = { schrijvers: ['server/db/opslag.js', 'server/db/snapshot.js'] };

/* Het contact van een hulpvraag is binnen de collectie rtfos nog eens verzegeld. */
const CONTACT = { collectie: 'rtfos', schrijvers: ['server/kern/rtfos/casus.js'] };
/* En de Steun-historie van een gezinsprofiel binnen de collectie foundation. */
const STEUN = { collectie: 'foundation', schrijvers: ['server/kern/welzijn-steun-opslag.js'] };

/* Bewijsarchieven buiten de datamap. Hun ontvangstbewijs legt de sha-256 van de
   verzegelde bytes vast en ze zijn alleen-lezen: opnieuw verzegelen zou het bewijs
   breken. Ze worden dus geteld en niet aangeraakt. */
const BEWIJS = [
  { map: 'RTG_EVIDENCE_ARCHIVE_DIR', naam: /\.rtga$/, schrijvers: ['server/kern/bewijsvlak/legacy-archive.js'] },
  { map: 'RTG_EVIDENCE_EXPORT_DIR', naam: /\.rtge$/, schrijvers: ['server/kern/bewijsvlak/runtime-evidence-export.js'] }
];

/* Een kopie die de schrijver bij elke start en elke save ververst. */
const VLUCHTIG = { schrijvers: ['server/db/redis.js'] };

/* De kopie van voor een upgrade ligt in backups/ en houdt, net als elke back-up, de
   sleutel van zijn dag. Hij gaat na de bewaartermijn vanzelf weg (server/opzet/backup.js). */
const VAN_ZIJN_DAG = { schrijvers: ['server/kern/zelfzorg/upgraden.js'] };

const SCHRIJVERS = [...TABELLEN, ...MAPPEN, DB_JSON, CONTACT, STEUN, ...BEWIJS, VLUCHTIG, VAN_ZIJN_DAG].flatMap(p => p.schrijvers);

module.exports = { TABELLEN, MAPPEN, CONTACT, STEUN, BEWIJS, SCHRIJVERS };
