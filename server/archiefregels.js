/* ============================================================================
   DE REGELS IN archief/ -- hoe een record daar staat, en hoe het weer opengaat.

   Twee schrijvers gebruiken die map: ./archief.js (afgeronde tickets) en
   db/tx/staart.js (wat buiten een grens viel). Allebei schreven ze leesbare JSON,
   naast een database die met RTG_ENC_KEY wel versleuteld is. In zo'n regel staan
   het adres, de allergie en het zorgverzoek van een gast, en een back-upset buiten
   de deur bewaart hem jaren. Elke regel gaat daarom door ./kluis.js: een regel per
   record, zodat achteraan bijschrijven kan blijven. Zonder RTG_ENC_KEY blijft
   alles leesbaar, zoals het was.

   EEN REGEL DIE NIET TE LEZEN IS, IS ER EEN VAN TWEE SOORTEN.
   - Afgebroken: de server viel om midden in het schrijven. Dat record staat ook
     nog in de levende kast -- die krimpt pas na de fsync -- en komt de volgende
     ronde opnieuw, dus overslaan mag. Wie er daarna achter schrijft, sluit de
     regel eerst af, verzegeld met het merk hieronder; anders plakt het volgende
     record eraan vast en is dat ook weg.
   - Dicht: de sleutel past niet, of het bestand is beschadigd. Dat wordt per
     bestand geteld en gemeld, zonder inhoud, en nooit stil overgeslagen.

   Met de hand teruglezen: npm run archief.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const kluis = require('./kluis');
const klok = require('./lib/klok');
const { schrijfAlles, schrijfDuurzaam } = require('./db/opslag');

const AFGEBROKEN = ' #afgebroken';
const EINDE = 10;                 // het regeleinde, als byte
const ACCOLADE = 123;             // waar een leesbaar record mee begint
const REST_MS = 60 * 60 * 1000;   // zo oud is een .om-bestand van een proces dat omviel

/* De regels van een bestand. `half`: zonder regeleinde, of met het merk. Uit een
   Buffer en regel voor regel, want een tekst is in Node begrensd op een half
   gigabyte en een maandbestand niet. */
function* splits(bytes) {
  for (let van = 0; van < bytes.length;) {
    const tot = bytes.indexOf(EINDE, van);
    const ruw = bytes.toString('utf8', van, tot < 0 ? bytes.length : tot);
    van = tot < 0 ? bytes.length : tot + 1;
    const merk = ruw.endsWith(AFGEBROKEN);
    const tekst = merk ? ruw.slice(0, -AFGEBROKEN.length) : ruw;
    if (tekst) yield { tekst, half: merk || tot < 0 };
  }
}

/* Achteraan bijschrijven, en pas terugkomen als het op schijf staat. In de
   spreidingsmodus kan de leider het bestand net hebben verzegeld en vervangen.
   Dan schreven we in het oude, en gaat het er nog een keer in. */
function schrijfRegels(bestand, regels) {
  for (let keer = 0; keer < 2; keer++) {
    const fd = fs.openSync(bestand, 'a+', 0o600);
    try {
      const { size, ino } = fs.fstatSync(fd);
      const laatste = Buffer.from([EINDE]);
      if (size) fs.readSync(fd, laatste, 0, 1, size - 1);
      const sluit = laatste[0] === EINDE ? '' : (kluis.AAN ? AFGEBROKEN : '') + '\n';
      schrijfAlles(fd, Buffer.from(sluit + regels.join('\n') + '\n'));
      fs.fsyncSync(fd);
      if (fs.statSync(bestand).ino === ino) return;
    } finally { fs.closeSync(fd); }
  }
}
function voegToe(bestand, records) {
  schrijfRegels(bestand, records.map(r => kluis.versleutel(JSON.stringify(r))));
}

/* Alle records van een bestand, in de volgorde waarin ze erin kwamen. `meld`
   krijgt hooguit een zin per bestand. */
function* lees(bestand, meld) {
  const naam = path.basename(bestand);
  let bytes;
  try { bytes = fs.readFileSync(bestand); }
  catch (e) { meld(naam + ' is niet te lezen (' + (e.code || e.message) + '); de records ontbreken hier.'); return; }
  let dicht = 0;
  try {
    for (const { tekst, half } of splits(bytes)) {
      let json = '', record = null;
      try { json = kluis.ontsleutel(tekst); } catch (e) { /* telt hieronder mee */ }
      try { record = JSON.parse(json); } catch (e) { /* idem */ }
      if (record) yield record;
      // Afgebroken is een half record: het begint wel met een accolade.
      else if (!half && !json.startsWith('{')) dicht++;
    }
  } finally {
    if (dicht) meld(naam + ': ' + dicht + ' regel(s) gaan niet open (andere RTG_ENC_KEY, of beschadigd) en ontbreken hier.');
  }
}

/* Staat er nog iets leesbaars in? Een record is altijd een JSON-object. */
const heeftLeesbaar = bytes => bytes[0] === ACCOLADE || bytes.includes('\n{');
/* En is het deze regel? De rest vragen we aan de kluis: die geeft leesbare tekst
   ongewijzigd terug. */
function isLeesbaar(tekst) {
  if (tekst.startsWith('{')) return true;
  try { return kluis.ontsleutel(tekst) === tekst; } catch (e) { return false; }
}

/* Een bestand omzetten. `zet` krijgt de tekst van een regel en geeft de leesbare
   tekst die er moet komen te staan, of null als de regel blijft zoals hij is. De
   nieuwe versie wordt van schijf teruggelezen en regel voor regel vergeleken
   voordat ze de naam overneemt. Schreef een ander proces er intussen in, dan
   blijft het bestand staan (code `RTG_BEZET`) en is het aan de aanroeper; en wat
   er in het laatste ogenblik voor de wissel nog bij kwam, halen we uit het oude
   bestand, dat hier nog open staat. */
function vervang(bestand, zet) {
  const tijdelijk = bestand + '.' + crypto.randomBytes(6).toString('hex') + '.om';
  const fd = fs.openSync(bestand, 'r');
  try {
    const { ino } = fs.fstatSync(fd);
    const oud = fs.readFileSync(fd);
    let omgezet = 0;
    const maak = ({ tekst, half }) => {
      const wordt = zet(tekst);
      if (wordt === null) return { regel: tekst + (half && kluis.AAN ? AFGEBROKEN : ''), wordt: tekst };
      omgezet++;
      return { regel: kluis.versleutel(wordt), wordt };
    };
    const nieuw = [...splits(oud)].map(maak);
    if (!omgezet) return 0;
    schrijfDuurzaam(bestand, Buffer.concat(nieuw.map(n => Buffer.from(n.regel + '\n'))), 0o600, { tijdelijk, voorWissel: () => {
      const opSchijf = splits(fs.readFileSync(tijdelijk));
      for (const { wordt } of nieuw) {
        const n = opSchijf.next().value;
        if (!n || (n.tekst !== wordt && kluis.ontsleutel(n.tekst) !== wordt))
          throw new Error('de nieuwe versie is niet gelijk aan het bestand');
      }
      const nu = fs.statSync(bestand);
      if (nu.ino !== ino || nu.size !== oud.length)
        throw Object.assign(new Error('een ander proces schreef er intussen in'), { code: 'RTG_BEZET' });
    } });
    const rest = [...splits(fs.readFileSync(fd))];   // leest verder waar `oud` ophield
    if (rest.length) schrijfRegels(bestand, rest.map(r => maak(r).regel));
    return omgezet;
  } finally {
    fs.closeSync(fd);
    fs.rmSync(tijdelijk, { force: true });
  }
}
const verzegelBestand = bestand => heeftLeesbaar(fs.readFileSync(bestand)) ? vervang(bestand, tekst => isLeesbaar(tekst) ? tekst : null) : 0;

/* Een record wijzigen dat al in het archief staat (het vergeten van een lid).
   `pas` wijzigt het record en geeft terug of dat gebeurd is. Een ander proces
   ertussen: nog een keer, en daarna een fout, zodat niemand denkt dat het klaar is. */
function herschrijf(bestand, pas) {
  for (let keer = 1; ; keer++) {
    let dicht = 0;
    try {
      const n = vervang(bestand, tekst => {
        let record;
        try { record = JSON.parse(kluis.ontsleutel(tekst)); } catch (e) { if (!tekst.startsWith('{')) dicht++; return null; }
        return record && pas(record) ? JSON.stringify(record) : null;
      });
      if (dicht) console.warn('[archief] ' + path.basename(bestand) + ': ' + dicht + ' regel(s) gaan niet open en zijn niet nagekeken.');
      return n;
    } catch (e) { if (e.code !== 'RTG_BEZET' || keer >= 5) throw e; }
  }
}

/* Wat er nog leesbaar ligt alsnog verzegelen. Mag elke dag: een bestand zonder
   leesbaar record blijft ongemoeid, en lukt het niet, dan blijft het oude staan. */
function verzegel(map, welke = /\.jsonl$/) {
  if (!kluis.AAN) return 0;
  let namen;
  try { namen = fs.readdirSync(map).sort(); }
  catch (e) { if (e.code !== 'ENOENT') console.warn('[archief] ' + map + ' is niet te lezen: ' + e.message); return 0; }
  let regels = 0;
  for (const naam of namen) {
    const bestand = path.join(map, naam);
    try {
      if (welke.test(naam)) regels += verzegelBestand(bestand);
      else if (/\.[0-9a-f]{12}\.om$/.test(naam) && klok.nu() - fs.statSync(bestand).mtimeMs > REST_MS) fs.unlinkSync(bestand);
    } catch (e) { console.warn('[archief] ' + naam + ' staat nog leesbaar op schijf, verzegelen lukte niet: ' + e.message); }
  }
  if (regels) console.log('[archief] ' + regels + ' leesbare regel(s) in ' + path.basename(map) + '/ alsnog verzegeld.');
  return regels;
}

/* DE GRENS, in dagen, is instelbaar: een waarde die de eigenaar op de technische pagina zet
   (db.data.techniek.archiefDagen) wint, anders de omgevingsvariabele, anders 92. Minimaal 1 dag, zodat de
   lopende dag altijd levend blijft. Zo kun je het live-venster bijstellen zonder herstart. */
function dagenVan(data) {
  const t = data && data.techniek && Number(data.techniek.archiefDagen);
  return Number.isFinite(t) && t >= 1 ? Math.min(3650, Math.round(t))
    : Math.max(1, Number(process.env.RTG_ARCHIEF_DAGEN || 92));
}
/* Afgerond en ouder dan dit moment: in het archief (./archief.js). Ook wie het venster bijvult
   (db/tx/topup.js) leest de grens hier, want wat gearchiveerd is hoort niet terug te komen. */
const grensVan = (data) => Date.now() - dagenVan(data) * 86400000;

module.exports = { voegToe, lees, herschrijf, verzegel, dagenVan, grensVan, AFGEBROKEN };
