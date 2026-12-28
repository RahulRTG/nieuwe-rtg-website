/* GROTE COLLECTIES IN BLOKKEN: alleen wat wijzigt gaat naar de schijf.

   Een factuur boeken herschreef de hele lijst: bij 20.000 facturen ging bijna
   90 van de 150 ms naar het lezen en schrijven van een tekst waarvan vrijwel
   alles gelijk bleef (28 december 2026). Hier staat zo'n tekst in blokken in
   een eigen tabel, en in kv alleen een INHOUDSOPGAVE met hun volgorde en lengte.

   - Een blok verandert nooit; het wordt vervangen. Zijn naam is toevallig en
     komt nooit terug. Dezelfde inhoudsopgave is dus dezelfde tekst, en die
     hoeft een proces dat haar al heeft niet nog eens op te halen.
   - Inhoudsopgave en blokken wijzigen in een transactie. Een teruggedraaide
     schrijf laat hooguit een voorraad achter die bij geen inhoudsopgave past.
   - De inhoudsopgave is met opzet geen JSON: code die blokken niet kent, stopt
     bij het laden en schrijft er niets overheen.
   - Een ontbrekend of te kort blok gooit. Er komt nooit een halve lijst uit.

   Dit bestand kent de database niet; de aanroeper haalt en schrijft. */
'use strict';
const crypto = require('crypto');
const MERK = '#rtg-blokken:1:';
const BLOK = 64 * 1024, KLEIN = 16 * 1024, DREMPEL = 4 * BLOK;

const isOpgave = tekst => typeof tekst === 'string' && tekst.startsWith('#rtg-blokken:');
function leesOpgave(tekst) {
  if (!tekst.startsWith(MERK)) throw new Error('Onbekende vorm van een inhoudsopgave.');
  const rijen = JSON.parse(tekst.slice(MERK.length));
  if (!Array.isArray(rijen) || !rijen.length || rijen.some(r => !Array.isArray(r) || typeof r[0] !== 'string' || !(r[1] > 0)))
    throw new Error('Onleesbare inhoudsopgave.');
  return rijen;
}

/* Welke blokken moeten er nog opgehaald worden? */
function mist(opgave, oud) {
  if (oud && oud.opgave === opgave) return [];
  const bekend = new Set(oud ? oud.rijen.map(r => r[0]) : []);
  return leesOpgave(opgave).map(r => r[0]).filter(naam => !bekend.has(naam));
}

/* Zet de tekst samen. `oud` is de laatst bekende stand of null; `haal(namen)`
   geeft een Map met de blokken die daar niet in staan. */
function lees(opgave, oud, haal) {
  if (oud && oud.opgave === opgave) return oud;
  const rijen = leesOpgave(opgave), bekend = new Map();
  if (oud) { let p = 0; for (const [naam, n] of oud.rijen) { bekend.set(naam, p); p += n; } }
  const vers = haal(mist(opgave, oud));
  const json = rijen.map(([naam, n]) => {
    const deel = bekend.has(naam) ? oud.json.substr(bekend.get(naam), n) : vers.get(naam);
    if (typeof deel !== 'string' || deel.length !== n) throw new Error('Een blok van deze collectie ontbreekt of is beschadigd.');
    return deel;
  }).join('');
  return { opgave, rijen, json };
}

/* Knip een nieuw stuk; nooit midden in een teken van twee eenheden. */
function knip(tekst) {
  const uit = [];
  for (let p = 0; p < tekst.length;) {
    let e = tekst.length - p <= BLOK + KLEIN ? tekst.length : p + BLOK;
    if (e < tekst.length && tekst.charCodeAt(e - 1) >= 0xD800 && tekst.charCodeAt(e - 1) <= 0xDBFF) e++;
    uit.push([crypto.randomBytes(15).toString('base64url'), tekst.slice(p, e)]);
    p = e;
  }
  return uit;
}

/* Welke blokken van `oud` staan er letterlijk nog, in dezelfde volgorde? Een
   klein blok naast een nieuw stuk gaat daarin op, anders wordt elke toevoeging
   een eigen blok. Geeft de nieuwe stand, de nieuwe blokken en de namen die weg mogen. */
function schrijf(json, oud) {
  const stukken = []; // { oud: rij } of { van, tot } in json
  let p = 0, q = 0;
  for (const rij of oud ? oud.rijen : []) {
    const deel = oud.json.substr(q, rij[1]);
    q += rij[1];
    const plek = json.startsWith(deel, p) ? p : json.indexOf(deel, p);
    if (plek < 0) continue;
    if (plek > p) stukken.push({ van: p, tot: plek });
    stukken.push({ rij, van: plek, tot: plek + rij[1] });
    p = plek + rij[1];
  }
  if (p < json.length) stukken.push({ van: p, tot: json.length });
  const samen = [];
  for (const s of stukken) {
    const vorig = samen.at(-1);
    const klein = x => !x.rij || x.tot - x.van < KLEIN;
    if (vorig && (!vorig.rij || !s.rij) && klein(vorig) && klein(s)) { vorig.tot = s.tot; vorig.rij = null; }
    else samen.push({ ...s });
  }
  const rijen = [], nieuw = [], gebruikt = new Set();
  for (const s of samen) {
    if (s.rij) { rijen.push(s.rij); gebruikt.add(s.rij[0]); continue; }
    for (const [naam, tekst] of knip(json.slice(s.van, s.tot))) { rijen.push([naam, tekst.length]); nieuw.push([naam, tekst]); }
  }
  return { stand: { opgave: MERK + JSON.stringify(rijen), rijen, json }, nieuw,
    weg: oud ? oud.rijen.map(r => r[0]).filter(n => !gebruikt.has(n)) : [] };
}

module.exports = { isOpgave, mist, lees, schrijf, DREMPEL };
