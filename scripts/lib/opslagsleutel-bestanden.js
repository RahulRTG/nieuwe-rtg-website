/* HERSLEUTELEN, DEEL "BESTANDEN": db.json, de mappen in de datamap, de
   objectopslag en wat er buiten de datamap aan bewijs ligt.

   Elk bestand wordt opnieuw verzegeld in de vorm die het had: een ongebonden
   bestand (RTGENC1) wordt niet stil gebonden, want of het op de goede plek ligt is
   hier niet te zien. Een bestand van voor de sleutel krijgt de vorm die de app nu
   schrijft. Schrijven gaat via schrijfDuurzaam: eerst een eigen tijdelijk bestand, en
   vlak voor het hernoemen de vraag of het origineel nog hetzelfde is. Heeft een
   vergeten app het intussen veranderd of gewist, dan blijft het zoals die app het
   achterliet.

   EEN BESLOTEN WISSING GAAT VOOR. Het wisplan van een identiteitsbewijs legt de
   sha-256 van de OPGESLAGEN bytes vast (server/identiteitsmap.js). Zo'n bestand
   opnieuw verzegelen maakt die wissing voorgoed onuitvoerbaar, dus het blijft liggen
   tot de app het heeft gewist. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const kluis = require('../../server/kluis');
const opslag = require('../../server/db/opslag');
const { AFGEBROKEN } = require('../../server/archiefregels');
const { MAPPEN, BEWIJS } = require('./opslagsleutel-lijst');
const { telling, teDoen, tekst, NESTEN, nesttellingen, nesten } = require('./opslagsleutel-rijen');

const { DATA_DIR } = opslag;
const STAART = '.hersleutel'; // onze eigen tijdelijke bestanden
const weg = e => e.code === 'ENOENT';
const namenIn = map => { try { return fs.readdirSync(map).sort(); } catch (e) { if (weg(e)) return []; throw e; } };
const markering = buf => buf.subarray(0, 7).toString('latin1');

/* Per vorm: tel, en geef de nieuwe bytes als die er moeten komen. */
function bestand(tel, naam, buf, { hersleutel, wacht }) {
  const stand = kluis.zegelstand(buf, naam);
  tel[stand]++;
  if (stand === 'onleesbaar') tel.stuk.push(naam);
  if (!hersleutel || (stand !== 'oud' && stand !== 'onversleuteld')) return null;
  if (wacht && wacht(naam)) { tel.wacht++; return null; }
  return markering(buf) === 'RTGENC1' ? kluis.versleutelBuf(kluis.ontsleutelBuf(buf))
    : kluis.versleutelBestand(kluis.ontsleutelBestand(buf, naam), naam);
}
/* Het journaal en het archief: elke regel is een eigen zegel. Een halve regel houdt
   haar bytes. In het archief kan er een merk achter een regel staan die bij een
   storing is afgebroken: dat merk hoort niet bij het zegel. Gaat zo'n regel niet
   open, dan telt hij niet als verloren, want zijn record is daarna opnieuw geschreven. */
function regels(tel, naam, buf, { hersleutel }) {
  let anders = false;
  const uit = buf.toString('latin1').split('\n').map((regel, i) => {
    if (!regel) return regel;
    const merk = regel.endsWith(AFGEBROKEN) ? AFGEBROKEN : '';
    const inhoud = Buffer.from(merk ? regel.slice(0, -merk.length) : regel, 'latin1').toString('utf8');
    if (merk && kluis.zegelstand(inhoud) === 'onleesbaar') return regel;
    const nieuw = tekst(tel, naam + ' regel ' + (i + 1), inhoud, hersleutel);
    if (!nieuw) return regel;
    anders = true;
    return Buffer.from(nieuw, 'utf8').toString('latin1') + merk;
  });
  return anders ? Buffer.from(uit.join('\n'), 'latin1') : null;
}
const VORMEN = { bestand, regels, tekst: (tel, naam, buf, { hersleutel }) => tekst(tel, naam, buf.toString('utf8'), hersleutel) };

const stat = pad => { try { const s = fs.lstatSync(pad, { bigint: true }); return s.isFile() ? s : null; } catch (e) { if (weg(e)) return null; throw e; } };
const zelfde = (a, b) => !!b && a.ino === b.ino && a.size === b.size && a.mtimeNs === b.mtimeNs;

/* Lees, laat `maak` de nieuwe bytes bepalen en zet ze neer. De eerste telling is
   van het bestand zelf, een tweede van wat erbinnen verzegeld is. */
function bewerk(tellingen, pad, maak) {
  const origineel = stat(pad), voor = tellingen.map(teDoen);
  if (!origineel) return;
  let buf;
  try { buf = fs.readFileSync(pad); } catch (e) { if (weg(e)) return; throw e; }
  const nieuw = maak(buf);
  if (!nieuw) return;
  const geschreven = opslag.schrijfDuurzaam(pad, nieuw, 0o600, { vereist: true,
    tijdelijk: pad + '.' + process.pid + '-' + crypto.randomBytes(4).toString('hex') + STAART, mits: () => zelfde(origineel, stat(pad)) });
  if (geschreven) tellingen.forEach((t, i) => { t.herzegeld += teDoen(t) - voor[i]; }); else tellingen[0].gemist++;
}

function map(m, opties) {
  if (m.vorm === 'geheugen') return geheugen(m, opties);
  const tel = telling(m.map + '/'), dir = path.join(DATA_DIR, m.map);
  for (const naam of namenIn(dir)) {
    if (!m.naam.test(naam)) continue;
    bewerk([tel], path.join(dir, naam), buf => VORMEN[m.vorm](tel, naam, buf, { ...opties, wacht: m.map === 'uploads' && opties.wacht }));
    opties.meld(tel);
  }
  return [tel];
}

function dbJson({ hersleutel }) {
  const tel = telling('db.json'), genesten = nesttellingen('db.json');
  bewerk([tel, ...genesten], opslag.DB_FILE, buf =>
    tekst(tel, 'db.json', buf.toString('utf8'), hersleutel, nesten(genesten, hersleutel)));
  return [tel, ...genesten];
}

/* DE GEHEUGENOPSLAG heeft een eigen zegel onder dezelfde sleutel. Van elk brok staat
   de sha-256 van de inhoud in het manifest, dus een brok opnieuw verzegelen mag per
   bestand. Een zegel binnenin vernieuwen verandert die inhoud, en gaat door de motor: die
   schrijft brok en manifest in de volgorde waarin een crash niets kost. */
function geheugen(m, { hersleutel, meld }) {
  const tel = telling('geheugen/'), genesten = nesttellingen('geheugen/'), dir = path.join(DATA_DIR, m.map);
  const brokken = namenIn(dir).filter(n => m.naam.test(n)), g = require('../../server/db/geheugen-kluis');
  // Zonder RTG_ENC_KEY ligt alles onder geheugen.key. Is die er niet, dan zou alleen al kijken een nieuwe maken.
  const sleutel = kluis.AAN || fs.existsSync(path.join(DATA_DIR, 'geheugen.key'));
  const lees = (naam, buf) => {
    const stand = sleutel ? g.zegelstand(buf) : 'onleesbaar';
    tel[stand]++;
    if (stand === 'onleesbaar') { tel.stuk.push(naam); return null; }
    const inhoud = g.ontsleutel(buf);
    if (hersleutel) return stand === 'oud' ? g.versleutel(inhoud) : null;
    // Als tekst zonder zegel eromheen: zo telt dezelfde functie wat erbinnen verzegeld is.
    const los = telling('');
    tekst(los, naam, inhoud, false, nesten(genesten, false, true));
    tel.vreemd.push(...los.vreemd);
    return null;
  };
  for (const naam of brokken) { bewerk([tel], path.join(dir, naam), buf => lees(naam, buf)); meld(tel); }
  if (hersleutel && brokken.length && !tel.onleesbaar) geheugenBinnen(genesten);
  return [tel, ...genesten];
}
function geheugenBinnen(genesten) {
  const g = require('../../server/db/geheugen'), { ontsleutel } = require('../../server/db/geheugen-kluis');
  const manifest = path.join(g.GDIR, 'manifest.rtgm'), stand = stat(manifest), data = g.laadGeheugen();
  const nieuw = [];
  NESTEN.forEach((n, i) => {
    const { anders } = data && data[n.collectie] ? n.maak(genesten[i], true)(JSON.stringify(data[n.collectie])) : {};
    if (anders) nieuw.push({ naam: n.collectie, anders, tel: genesten[i] });
  });
  if (nieuw.length) {
    if (stand && !zelfde(stand, stat(manifest))) { for (const n of nieuw) n.tel.gemist++; return; }
    for (const n of nieuw) data[n.naam] = JSON.parse(n.anders);
    require('../../server/db/state').db.data = data;
    g.schrijfGeheugenNu();
    const terug = g.laadGeheugen();
    if (nieuw.some(n => JSON.stringify(terug[n.naam]) !== n.anders)) throw new Error('De nieuwe generatie van de geheugenopslag leest niet terug; de vorige blijft staan.');
    for (const n of nieuw) n.tel.herzegeld += teDoen(n.tel);
  }
  // De nieuwste generatie leest nu terug. Een vorige (.bak) met een oud zegel erin mag dus weg.
  for (const naam of namenIn(g.GDIR)) if (naam.endsWith('.rtgm.bak')) {
    const pad = path.join(g.GDIR, naam), oud = nesttellingen('');
    nesten(oud, false, true)(ontsleutel(fs.readFileSync(pad)));
    if (oud.some(t => t.oud)) fs.unlinkSync(pad);
  }
}

/* De objectopslag. De app geeft elk object een nieuwe willekeurige naam en schrijft
   het daarna nooit meer; ze kan het hooguit wissen. Vandaar de vraag of het er nog
   is, vlak voor het terugschrijven. */
async function objecten(backend, opties) {
  const m = MAPPEN.find(x => x.map === 'media'), tel = telling('media in de objectopslag'), onbekend = [];
  const een = async naam => {
    if (!m.naam.test(naam)) return onbekend.push('objectopslag ' + naam);
    let buf;
    try { buf = await backend.get(naam); } catch (e) { if (e.mediaNietGevonden) return; throw e; }
    const nieuw = bestand(tel, naam, buf, { hersleutel: opties.hersleutel });
    if (!nieuw) return;
    if (await backend.has(naam)) { await backend.put(naam, nieuw); tel.herzegeld++; } else tel.gemist++;
  };
  let groep = [];
  for await (const naam of backend.lijst()) {
    groep.push(naam);
    if (groep.length === 8) { await Promise.all(groep.map(een)); groep = []; opties.meld(tel); }
  }
  await Promise.all(groep.map(een));
  return { tellingen: [tel], onbekend };
}

/* Bewijsarchieven: tellen onder welke sleutel ze liggen, en ervan afblijven. */
function bewijs() {
  return BEWIJS.filter(b => process.env[b.map]).map(b => {
    const tel = telling('bewijs in ' + b.map);
    for (const naam of namenIn(process.env[b.map])) if (b.naam.test(naam))
      bestand(tel, naam, fs.readFileSync(path.join(process.env[b.map], naam)), {});
    return tel;
  });
}

/* HET VANGNET voor bestanden: wat in de datamap verzegeld is, niet in de lijst staat
   en niet onder de huidige sleutel ligt. Databases in een map eronder (de vloot
   zonder PostgreSQL) komen apart terug; daarin kijkt het commando naar de kolommen.
   backups/ blijft erbuiten; die houden de sleutel van hun dag. */
function onbekend() {
  const verzegeld = [], databases = [];
  (function loop(dir, onder) {
    for (const naam of namenIn(dir)) {
      const pad = path.join(dir, naam), hier = onder ? onder + '/' + naam : naam;
      const s = fs.lstatSync(pad, { throwIfNoEntry: false });
      if (s && s.isDirectory()) { if (hier !== 'backups') loop(pad, hier); continue; }
      const m = MAPPEN.find(x => x.map === onder);
      if (!s || !s.isFile() || hier === 'db.json' || naam.endsWith(STAART) || (m && m.naam.test(naam))) continue;
      const kop = Buffer.alloc(16), fd = fs.openSync(pad, 'r');
      try { fs.readSync(fd, kop, 0, 16, 0); } finally { fs.closeSync(fd); }
      const begin = kop.toString('latin1');
      if (onder && begin === 'SQLite format 3\0') databases.push(hier);
      if (!/^RTG(ENC[12]|MEM1)/.test(begin)) continue;
      const buf = fs.readFileSync(pad), huidig = stand => stand === 'huidig';
      const goed = begin.startsWith('RTGMEM1') ? kluis.AAN && huidig(require('../../server/db/geheugen-kluis').zegelstand(buf))
        // tekst (een regel, of meer zoals een journaal) of bytes; de markering alleen zegt dat niet altijd
        : huidig(kluis.zegelstand(buf, naam)) || buf.toString('utf8').split('\n').filter(Boolean).every(r => huidig(kluis.zegelstand(r)));
      if (!goed) verzegeld.push(hier);
    }
  })(DATA_DIR, '');
  return { verzegeld, databases };
}

/* Halve bestanden van een onderbroken ronde: een kopie van echte gegevens onder een
   naam die geen enkele wissing kent, dus die blijven niet liggen. */
function ruimRestanten() {
  let n = 0;
  for (const dir of [DATA_DIR, ...MAPPEN.map(m => path.join(DATA_DIR, m.map))])
    for (const naam of namenIn(dir)) if (naam.endsWith(STAART)) { fs.unlinkSync(path.join(dir, naam)); n++; }
  return n;
}

const databases = () => namenIn(DATA_DIR).filter(n => n.endsWith('.db'));

module.exports = { DATA_DIR, databases, map, dbJson, objecten, bewijs, onbekend, ruimRestanten };
