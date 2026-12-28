/* School (deelmodule): bestaand lesmateriaal lezen -- van een bestand naar een
   VOORSTEL voor lesmodules. Hoort bij ./invoer.js. Dit bestand schrijft niets.

   Deze bestanden, omdat ze samen het meeste dekken en niets over leerlingen
   horen te bevatten:
   - Common Cartridge (.imscc of .zip), de open uitwisselvorm die Canvas,
     Blackboard en Moodle kunnen maken;
   - Word (.docx), PowerPoint (.pptx) en pdf met leesbare tekst.
   Een volledige reservekopie van zo'n systeem wordt geweigerd: daar kunnen
   namen en werk van leerlingen in zitten.

   WAT NIET MEEKOMT, STAAT IN HET VERSLAG. Een invoer die "gelukt" zegt terwijl
   de toetsen ontbreken, is erger dan een invoer die weigert. */
'use strict';
const { lees } = require('../kern/office/zip');
const { leesLink, MAX_STUKKEN } = require('../kern/lesroute');
const { fout, alsTekst, boom, kinderen, eerste, tekstVan, htmlTekst } = require('./invoer-xml');
const { leesWord } = require('./invoer-word');
const { leesPdf } = require('./invoer-pdf');
const { leesPowerPoint } = require('./invoer-powerpoint');

const GRENS = { perBestand: 4 * 1024 * 1024, totaal: 12 * 1024 * 1024, aantal: 3000 };
const MAX_TEKST = 8000, MAX_MODULES = 40;
const TITEL = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 100);

/* Wat niet meekomt, per soort met de titels erbij. */
function verslag() {
  const per = new Map();
  return {
    bij(wat, titel) { const x = per.get(wat) || { wat, aantal: 0, titels: [] }; x.aantal++; if (titel && x.titels.length < 12) x.titels.push(TITEL(titel)); per.set(wat, x); },
    klaar: () => [...per.values()]
  };
}

// te lange tekst wordt geknipt op een regel of een spatie, nooit weggegooid
function knip(tekst) {
  const uit = [];
  let rest = tekst;
  while (rest.length > MAX_TEKST) {
    const stuk = rest.slice(0, MAX_TEKST);
    let p = stuk.lastIndexOf('\n');
    if (p < MAX_TEKST / 2) p = stuk.lastIndexOf(' ');
    if (p < MAX_TEKST / 2) p = /[\uD800-\uDBFF]$/.test(stuk) ? MAX_TEKST - 1 : MAX_TEKST;
    uit.push(rest.slice(0, p).trim()); rest = rest.slice(p).trim();
  }
  return rest ? uit.concat(rest) : uit;
}
const uitleg = (titel, tekst) => knip(tekst).map((t, i) => ({ soort: 'uitleg', titel: TITEL(i ? titel.slice(0, 90) + ' (' + (i + 1) + ')' : titel), tekst: t }));

function verdeel(modules) {
  const uit = [];
  for (const m of modules) for (let i = 0; i < m.stukken.length; i += MAX_STUKKEN)
    uit.push({ titel: TITEL(i ? m.titel.slice(0, 85) + ' (deel ' + (i / MAX_STUKKEN + 1) + ')' : m.titel), stukken: m.stukken.slice(i, i + MAX_STUKKEN) });
  if (!uit.length) throw fout('In dit bestand staat geen tekst of link die wij kunnen overnemen.');
  if (uit.length > MAX_MODULES) throw fout('Dit is te veel voor een keer: ' + uit.length + ' modules. Voer het in delen in, hooguit ' + MAX_MODULES + ' per keer.');
  return uit;
}

/* Een pad uit het pakket is alleen een sleutel in een object; er gaat nooit
   iets naar schijf. */
function pad(href) {
  let h = String(href || '').split(/[?#]/)[0];
  try { h = decodeURIComponent(h); } catch (e) { /* dan zoals het er staat */ }
  const uit = [];
  for (const d of h.replace(/\\/g, '/').split('/')) { if (d === '..') uit.pop(); else if (d && d !== '.') uit.push(d); }
  return uit.join('/');
}

function leesCartridge(delen, sleutel) {
  const top = eerste(boom(alsTekst(delen[sleutel])), 'manifest');
  if (!top) throw fout('Dit pakket heeft geen leesbare inhoudsopgave.');
  const basis = sleutel.slice(0, sleutel.lastIndexOf('/') + 1), mist = verslag();
  const bronnen = new Map(kinderen(eerste(top, 'resources'), 'resource').map(r => [r.attr.identifier, r]));
  const soorten = [...bronnen.values()];
  if (soorten.some(r => /x-bb-/i.test(r.attr.type || ''))) throw fout('Dit is een eigen export van Blackboard. Kies in Blackboard bij het exporteren voor Common Cartridge.');
  if (soorten.some(r => r.attr.scormtype)) throw fout('Dit is een SCORM-pakket: een programma en geen leesbare lesstof. Dat kan RTG School nog niet afspelen.');

  const gezien = new Set();
  function stukkenVan(ref, titel) {
    const r = bronnen.get(ref);
    if (!r) { mist.bij('Onderdelen zonder inhoud', titel); return []; }
    if (gezien.has(ref)) return [];
    gezien.add(ref);
    const type = String(r.attr.type || '').toLowerCase();
    const href = r.attr.href || (kinderen(r, 'file')[0] || { attr: {} }).attr.href;
    const naam = titel || TITEL(pad(href).split('/').pop());
    if (/qti/.test(type)) { mist.bij('Toetsen en vraagbanken (voer die in bij Vragenbank)', naam); return []; }
    if (/imsdt/.test(type)) { mist.bij('Discussies', naam); return []; }
    if (/lti/.test(type)) { mist.bij('Koppelingen met een ander programma', naam); return []; }
    if (/assignment/.test(type)) { mist.bij('Opdrachten', naam); return []; }
    const inhoud = delen[pad(basis + href)];
    if (/imswl/.test(type)) {
      const w = inhoud && eerste(boom(alsTekst(inhoud)), 'webLink');
      const url = leesLink((eerste(w, 'url') || { attr: {} }).attr.href);
      if (!url) { mist.bij('Links zonder veilig https-adres', naam); return []; }
      return [{ soort: 'link', titel: naam, url }];
    }
    if (!/\.x?html?$/i.test(pad(href))) { mist.bij('Losse bestanden (zoals pdf, beeld en geluid)', naam); return []; }
    if (!inhoud) { mist.bij('Pagina\'s die niet in het pakket zitten', naam); return []; }
    const h = htmlTekst(alsTekst(inhoud));
    for (const [k, wat] of [['afbeelding', 'Afbeeldingen in de tekst'], ['formule', 'Formules in de tekst'], ['media', 'Video of geluid in de tekst']])
      for (let i = 0; i < h.mist[k]; i++) mist.bij(wat, i ? '' : naam);
    if (!h.tekst) { mist.bij('Lege pagina\'s', naam); return []; }
    return uitleg(naam, h.tekst);
  }

  const plat = (item) => {
    const titel = TITEL(tekstVan(eerste(item, 'title')));
    return (item.attr.identifierref ? stukkenVan(item.attr.identifierref, titel) : []).concat(...kinderen(item, 'item').map(plat));
  };
  const lom = eerste(top, 'metadata', 'lom');
  const naam = TITEL(tekstVan(eerste(lom, 'general', 'title'))) || 'Ingevoerde lesstof';
  let items = kinderen(eerste(top, 'organizations', 'organization'), 'item');
  // de standaard zet alles onder een naamloos hoofditem; soms ontbreekt dat
  if (items.length === 1 && !items[0].attr.identifierref) items = kinderen(items[0], 'item');
  const modules = [], los = [];
  for (const it of items) {
    const st = plat(it);
    if (!st.length) continue;
    if (kinderen(it, 'item').length) modules.push({ titel: TITEL(tekstVan(eerste(it, 'title'))) || naam, stukken: st }); else los.push(...st);
  }
  if (los.length) modules.unshift({ titel: naam, stukken: los });
  // wat in het pakket zit en nergens in de inhoudsopgave staat, melden wij alleen
  for (const r of soorten) if (r.attr.identifier && !gezien.has(r.attr.identifier) && /\.x?html?$/i.test(pad(r.attr.href))) mist.bij('Pagina\'s buiten de inhoudsopgave', pad(r.attr.href).split('/').pop());

  const recht = eerste(lom, 'rights');
  return { soort: 'Common Cartridge', modules, nietMee: mist.klaar(),
    rechten: [tekstVan(eerste(recht, 'description')), /yes/i.test(tekstVan(eerste(recht, 'copyrightAndOtherRestrictions'))) ? 'Er rusten rechten op dit materiaal.' : '']
      .map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' ').slice(0, 400) };
}

/* Geeft { soort, modules, nietMee, rechten }, of gooit een fout met `invoerFout`
   en een zin voor de docent. `naam` is de bestandsnaam, alleen als titel. */
function leesBestand(buf, naam) {
  if (buf.length > 1 && buf[0] === 0x1F && buf[1] === 0x8B) throw fout('Dit lijkt een reservekopie van Moodle. Daar kunnen gegevens van leerlingen in zitten. Kies in Moodle voor IMS Common Cartridge.');
  const kort = TITEL(String(naam || '').replace(/\.[a-z0-9]{2,5}$/i, ''));
  const hoofdstukken = (soort, st, mist) => ({ soort, rechten: '', nietMee: mist.klaar(),
    modules: verdeel([{ titel: kort || 'Ingevoerd document', stukken: [].concat(...st.map(x => uitleg(TITEL(x.titel) || 'Inleiding', x.tekst))) }]) });
  if (buf.subarray(0, 1024).includes('%PDF-')) { const mist = verslag(); return hoofdstukken('Pdf', leesPdf(buf, mist), mist); }
  let delen;
  try { delen = lees(buf, GRENS); } catch (e) { if (e.zipFout) throw fout(e.message.replace('RTG Office', 'RTG School')); throw e; }
  if (Object.keys(delen).some(k => /(^|\/)moodle_backup\.xml$/i.test(k))) throw fout('Dit is een reservekopie van Moodle. Daar kunnen gegevens van leerlingen in zitten. Kies in Moodle voor IMS Common Cartridge.');
  const mist = verslag();
  if (delen['word/document.xml']) return hoofdstukken('Word', leesWord(delen, mist), mist);
  if (delen['ppt/presentation.xml']) return hoofdstukken('PowerPoint', leesPowerPoint(delen, mist), mist);
  const sleutel = Object.keys(delen).filter(k => /(^|\/)imsmanifest\.xml$/i.test(k)).sort((a, b) => a.length - b.length)[0];
  if (!sleutel) throw fout('Dit bestand kennen wij niet. U kunt Word, PowerPoint, pdf en Common Cartridge invoeren.');
  const uit = leesCartridge(delen, sleutel);
  return Object.assign(uit, { modules: verdeel(uit.modules) });
}

module.exports = { leesBestand, knip, MAX_MODULES, MAX_TEKST };
