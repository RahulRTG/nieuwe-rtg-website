/* Het kopieerwerk onder de back-up van de app (./backup.js).

   De ronde loopt elke drie kwartier. Dat kan alleen als hij niet elke keer alles
   opnieuw schrijft en de server niet stilzet:

   - DE EERSTE RONDE VAN EEN DAG KOPIEERT ALLES. Elke dagmap is dus een kopie die
     van geen andere dag afhangt: gaat er een bestand stuk, dan is dat in een dag.
   - DE RONDES DAARNA kopieren van uploads, media en andere losse bestanden alleen
     wat nieuw is of veranderde (grootte en wijzigingstijd). De rest wijst met een
     harde koppeling naar het bestand dat vandaag al is gekopieerd.
   - TUSSEN DE BESTANDEN DOOR krijgt het verkeer de beurt. Een los bestand gaat wel
     in een keer, zodat er nooit een half geschreven versie meegaat.
   - DE VORIGE VERSIE VAN DE DAG BLIJFT TWEE UUR LIGGEN. De back-upsidecar pakt de
     dagmap in terwijl hij wordt vervangen; meteen weggooien breekt zijn ronde af. */
'use strict';
const klok = require('../lib/klok');

const BLIJFT_MS = 2 * 3600 * 1000;
const RESTANT_MS = 24 * 3600 * 1000;
const BEURT_MS = 20;
const WEG = /^\.weg-(\d+)-(\d{4}-\d{2}-\d{2})$/;
const TIJDELIJK = /^\.\d{4}-\d{2}-\d{2}-\d+-(\d+)$/;

module.exports = function maakKopie({ fs, path }) {
  /* Een map kopieren, plat en zonder verrassingen: alleen gewone mappen en
     bestanden. Een symlink of iets anders weigert hij: stil overslaan geeft een
     back-up die volledig lijkt en het niet is. */
  function bronType(bron, type, optioneel = false) {
    let st;
    try { st = fs.lstatSync(bron); }
    catch (e) { if (optioneel && e.code === 'ENOENT') return false; throw e; }
    if (st.isSymbolicLink() || !(type === 'map' ? st.isDirectory() : st.isFile()))
      throw new Error('back-upbron is geen reguliere ' + type);
    return true;
  }
  const vreemd = () => new Error('back-upbron bevat een niet-regulier item');
  function kopieerMap(van, naar, optioneel = false) {
    if (!bronType(van, 'map', optioneel)) return 0;
    const namen = fs.readdirSync(van, { withFileTypes: true });
    fs.mkdirSync(naar, { recursive: true, mode: 0o700 });
    let aantal = 0;
    for (const d of namen) {
      const bron = path.join(van, d.name), doel = path.join(naar, d.name);
      if (d.isDirectory()) aantal += kopieerMap(bron, doel);
      else if (d.isFile()) { bronType(bron, 'bestand'); kopieerBestand(bron, doel); aantal++; }
      else throw vreemd();
    }
    return aantal;
  }
  function kopieerBestand(bron, doel) {
    fs.copyFileSync(bron, doel);
    try { fs.chmodSync(doel, 0o600); } catch (e) {}
  }

  const gelijk = (a, b) => a.isFile() && b.isFile() && a.size === b.size && Math.abs(a.mtimeMs - b.mtimeMs) < 2;
  function koppel(bron, eerder, doel) {
    try {
      if (!gelijk(bron, fs.lstatSync(eerder))) return false;
      fs.linkSync(eerder, doel);
      return true;
    } catch (e) { return false; } // geen eerdere kopie, of een schijf zonder harde koppelingen: gewoon kopieren
  }

  /* Losse bestanden. `eerder` is dezelfde map in de vorige ronde van vandaag, of
     null: dan wordt alles gekopieerd. */
  async function kopieerInhoud(van, naar, eerder, optioneel = false, beurt = { sinds: klok.nu() }) {
    if (!bronType(van, 'map', optioneel)) return 0;
    const namen = fs.readdirSync(van, { withFileTypes: true });
    fs.mkdirSync(naar, { recursive: true, mode: 0o700 });
    let aantal = 0;
    for (const d of namen) {
      const bron = path.join(van, d.name), doel = path.join(naar, d.name), vorig = eerder && path.join(eerder, d.name);
      if (d.isDirectory()) { aantal += await kopieerInhoud(bron, doel, vorig, true, beurt); continue; }
      if (!d.isFile()) throw vreemd();
      try {
        const st = fs.lstatSync(bron);
        if (!st.isFile()) throw vreemd();
        if (!vorig || !koppel(st, vorig, doel)) {
          kopieerBestand(bron, doel);
          fs.utimesSync(doel, st.atimeMs / 1000, st.mtimeMs / 1000);
        }
        aantal++;
      } catch (e) { if (!e || e.code !== 'ENOENT' || fs.existsSync(bron)) throw e; } // intussen gewist
      if (klok.nu() - beurt.sinds > BEURT_MS) { await new Promise(r => setImmediate(r)); beurt.sinds = klok.nu(); }
    }
    return aantal;
  }

  /* Een dagmap wordt pas zichtbaar als alles erin staat. Vroeger schreef de
     server rechtstreeks naar backups/2026-08-14; een sidecar of beheerder kon
     die map midden in het kopiëren pakken en hield dan een keurige maar halve
     back-up over. De .complete-marker en de rename maken "bestaat" nu gelijk
     aan "afgerond". */
  function vervangAtomisch(tijdelijk, doel) {
    herstelWissel(doel);
    const weg = path.join(path.dirname(doel), '.weg-' + klok.nu() + '-' + path.basename(doel));
    const had = fs.existsSync(doel);
    if (had) fs.renameSync(doel, weg);
    try { fs.renameSync(tijdelijk, doel); }
    catch (e) { if (had && !fs.existsSync(doel)) fs.renameSync(weg, doel); throw e; }
  }
  // Brak een vorig proces af midden in de wissel, dan ligt de dag nog opzij.
  function herstelWissel(doel) {
    const basis = path.dirname(doel), dag = path.basename(doel), oud = doel + '.vorige';
    if (!fs.existsSync(doel)) {
      if (fs.existsSync(oud)) fs.renameSync(oud, doel); // de naam van voor 27 december 2026
      else {
        const weg = fs.readdirSync(basis).map(n => WEG.exec(n)).filter(m => m && m[2] === dag).sort((a, b) => b[1] - a[1])[0];
        if (weg) fs.renameSync(path.join(basis, weg[0]), doel);
      }
    }
    fs.rmSync(oud, { recursive: true, force: true });
  }
  /* Vervangen versies na twee uur, en restanten van een afgebroken ronde na een dag.
     Een opzij gezette dag zonder opvolger is geen vervangen versie maar de enige
     kopie van die dag: de wissel brak af, en die gaat terug. */
  function ruimVervangen(basis) {
    for (const n of fs.readdirSync(basis)) { const m = WEG.exec(n); if (m) herstelWissel(path.join(basis, m[2])); }
    for (const n of fs.readdirSync(basis)) {
      const weg = WEG.exec(n), rest = TIJDELIJK.exec(n);
      if ((weg && klok.nu() - weg[1] > BLIJFT_MS) || (rest && klok.nu() - rest[1] > RESTANT_MS))
        fs.rmSync(path.join(basis, n), { recursive: true, force: true });
    }
  }

  return { bronType, kopieerMap, kopieerInhoud, herstelWissel, vervangAtomisch, ruimVervangen };
};
