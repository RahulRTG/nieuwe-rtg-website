/* RTG School: een vakspecialist kijkt de leerstof na.

   Tot hier was elke koppeling met een kerndoel een voorstel van RTG en was geen les
   door een vakmens gezien. Hier wordt dat vastgelegd, per stuk:

     eis:<id>    horen deze leerdoelen bij dit kerndoel, en ontbreekt er niets?
     doel:<id>   klopt de les, met de uitleg en de opgaven of de opdracht?

   1. WIE. Een mens met een vastgestelde identiteit en een vakbewijs dat RTG heeft
      afgetekend (kern/vakbewijs.js). Geen nieuwe rol en geen tweede intake. Wie
      zijn eigen bewijs aftekende, komt er niet door.
   2. WAT. Een oordeel hoort bij de tekst die hij zag (./leerstof-vinger.js). Is die
      inmiddels anders, dan weigert het opslaan; verandert hij later, dan vervalt het.
   3. AFKEUREN VRAAGT EEN REDEN en weegt het zwaarst: een akkoord van een ander
      veegt hem niet weg. Hij vervalt als de maker de stof aanpast of als de
      specialist hem zelf intrekt.
   4. NIETS WORDT OVERSCHREVEN. Elk oordeel is een regel erbij. Vervalt het
      vakbewijs doordat RTG het intrekt, dan tellen die oordelen niet meer; is het
      gewoon verlopen, dan was hij toen bevoegd en blijven ze staan.

   Een akkoord is het oordeel van een vakmens over onze tekst, geen besluit van SLO
   of de inspectie, en zegt niets over een school. */
'use strict';
const { DOELEN } = require('./leerstof-bibliotheek');
const { opgave } = require('./leerstof-gen');
const { UITGAVEN, uitgavenVoor, juridischVan, rtgDoelen, voorSchool } = require('./leerstof-officieel');
const { doelVinger, eisVinger } = require('./leerstof-vinger');

const VAKKEN = { taal: 'vakspecialistTaal', rekenen: 'vakspecialistRekenen' };
const OORDELEN = ['akkoord', 'afgekeurd', 'ingetrokken'];
const EISEN = new Map(UITGAVEN.flatMap(u => u.eisen.map(e => [e.id, { eis: e, vak: u.vak }])));
const fout = (status, error) => ({ status, error });

/* Waar gaat 'eis:<id>' of 'doel:<id>' over? Alleen het basisonderwijs. */
function vind(over) {
  const m = /^(eis|doel):(.+)$/.exec(String(over || ''));
  if (!m) return null;
  if (m[1] === 'eis') { const x = EISEN.get(m[2]); return x ? { soort: 'eis', vak: x.vak, eis: x.eis, vinger: eisVinger(x.eis) } : null; }
  const d = Object.hasOwn(DOELEN, m[2]) ? DOELEN[m[2]] : null;
  return d && d.groep && Object.hasOwn(VAKKEN, d.vak) ? { soort: 'doel', vak: d.vak, doel: d, vinger: doelVinger(m[2]) } : null;
}

module.exports = ({ opslag, save, schoon, persoonseis, sleutelLid, nu }) => {
  const rijen = (over) => { const t = opslag.kijk().leerstofoordelen || {}; return Object.hasOwn(t, over) ? t[over] : []; };
  const persoon = (lid) => ({ lid, sleutel: sleutelLid(lid) });

  /* Mag deze mens dit vak nakijken? Bij nee staat erbij wat er nog mist. */
  function mag(lid, vak) {
    const p = persoon(lid), soort = VAKKEN[vak], b = persoonseis.heeftStuk(p, soort);
    const stuk = b.ok ? 'gezien' : b.reden;
    if (!persoonseis.heeftStuk(p, 'identiteit').ok) return { ok: false, stuk, waarom: 'Uw identiteit is nog niet vastgesteld. Dat doet u in de RTG-app, met uw identiteitsbewijs.' };
    if (b.ok && b.vakbewijs.afgetekend.door === 'user-' + lid) return { ok: false, stuk, waarom: 'U heeft uw eigen vakbewijs afgetekend. Een ander bij RTG moet het bekijken.' };
    if (b.ok) return { ok: true, stuk };
    return { ok: false, stuk, waarom: { 'niet-gezien': 'Uw vakbewijs is ingediend. RTG moet het nog bekijken.', verlopen: 'Uw vakbewijs is verlopen. Dien het opnieuw in.',
      ingetrokken: 'Uw vakbewijs is ingetrokken.' }[b.reden] || 'Dien eerst uw vakbewijs in.' };
  }

  /* Het laatste woord van elke specialist, voor zover dat nog telt. */
  function geldende(over) {
    const x = vind(over), per = new Map();
    for (const r of rijen(over)) per.set(r.door, r);
    const alle = [...per.values()].filter(r => r.oordeel !== 'ingetrokken' && x).filter(r => {
      const b = persoonseis.heeftStuk({ sleutel: r.door }, VAKKEN[x.vak]);
      return b.ok || b.reden === 'verlopen';
    });
    return { nu: alle.filter(r => r.vinger === x.vinger), oud: alle.filter(r => r.vinger !== x.vinger) };
  }
  /* open, akkoord, afgekeurd, of verouderd (de stof is sindsdien veranderd). Geen
     naam erbij: wie het was is voor de leraar niet nodig. */
  function stand(over) {
    const g = geldende(over), nee = g.nu.filter(r => r.oordeel === 'afgekeurd'), rij = nee.length ? nee : g.nu;
    return { stand: nee.length ? 'afgekeurd' : g.nu.length ? 'akkoord' : g.oud.length ? 'verouderd' : 'open',
      op: rij.length ? rij.at(-1).at : null, redenen: nee.map(r => r.reden) };
  }
  const mijn = (lid, over) => { const r = rijen(over).filter(x => x.door === sleutelLid(lid)).at(-1);
    return r && r.oordeel !== 'ingetrokken' ? { oordeel: r.oordeel, reden: r.reden, at: r.at, nogActueel: r.vinger === vind(over).vinger } : null; };

  function overzicht(lid, b) {
    const vakken = Object.keys(VAKKEN).map(vak => Object.assign({ vak, soort: VAKKEN[vak], naam: persoonseis.SOORTEN[VAKKEN[vak]].naam, uitleg: persoonseis.SOORTEN[VAKKEN[vak]].uitleg }, mag(lid, vak)));
    const gekozen = vakken.find(v => v.vak === b.vak && v.ok) || vakken.find(v => v.ok);
    if (!gekozen) return { ok: true, vakken, lijst: null };
    const reeks = uitgavenVoor('po', gekozen.vak), u = reeks.find(x => x.id === b.uitgave) || reeks.at(-1);
    const doel = (id) => ({ over: 'doel:' + id, naam: DOELEN[id].naam, groep: DOELEN[id].groep, stand: stand('doel:' + id).stand, mijn: mijn(lid, 'doel:' + id) });
    const eisen = u.eisen.map(e => ({ over: 'eis:' + e.id, code: e.code, tekst: e.tekst, voorSchool: voorSchool(e), stand: stand('eis:' + e.id).stand,
      mijn: mijn(lid, 'eis:' + e.id), doelen: (rtgDoelen(e) || []).map(doel) }));
    const gebruikt = new Set(u.eisen.flatMap(e => rtgDoelen(e) || []));
    const los = Object.keys(DOELEN).filter(id => DOELEN[id].groep && DOELEN[id].vak === gekozen.vak && !gebruikt.has(id)).map(doel);
    const tel = {};
    for (const x of new Map(eisen.concat(eisen.flatMap(e => e.doelen), los).map(x => [x.over, x])).values()) tel[x.stand] = (tel[x.stand] || 0) + 1;
    return { ok: true, vakken, lijst: { vak: gekozen.vak, uitgave: u.id, naam: u.naam, bron: u.bron,
      uitgaven: reeks.map(x => ({ id: x.id, jaar: String(juridischVan(x).sinds || '').slice(0, 4) })), eisen, los, telling: tel } };
  }

  /* Het stuk zelf, zoals een leerling en een leraar het krijgen: per soort vraag
     een vers voorbeeld, met het antwoord. */
  function stuk(lid, b) {
    const x = vind(b.over);
    if (!x) return fout(404, 'Dit stuk bestaat niet.');
    const m = mag(lid, x.vak);
    if (!m.ok) return fout(403, m.waarom);
    const uit = { ok: true, over: b.over, vinger: x.vinger, stand: stand(b.over), mijn: mijn(lid, b.over) };
    if (x.soort === 'eis') return Object.assign(uit, { eis: { code: x.eis.code, kort: x.eis.kort, tekst: x.eis.tekst, gaatOm: x.eis.gaatOm || [], doelen: (rtgDoelen(x.eis) || []).map(id => DOELEN[id].naam) } });
    const d = x.doel, aantal = d.gen ? Math.max(4, (d.vormen || []).length) : 0;
    return Object.assign(uit, { doel: { naam: d.naam, groep: d.groep, les: d.les, uitleg: d.uitleg || [], vereist: (d.vereist || []).map(id => DOELEN[id].naam), vormen: d.vormen || [], maken: d.maken || null,
      voorbeelden: Array.from({ length: aantal }, (_, i) => { const o = opgave(d.gen, i); return { vraag: o.v, antwoord: o.a, opties: o.opties || null }; }) } });
  }

  function oordeel(lid, b) {
    const x = vind(b.over);
    if (!x) return fout(404, 'Dit stuk bestaat niet.');
    const m = mag(lid, x.vak);
    if (!m.ok) return fout(403, m.waarom);
    if (!OORDELEN.includes(b.oordeel)) return fout(400, 'Kies akkoord, niet akkoord of intrekken.');
    const door = sleutelLid(lid), laatste = rijen(b.over).filter(r => r.door === door).at(-1);
    const reden = schoon(String(b.reden || ''), 600).trim() || null;
    if (b.oordeel === 'ingetrokken') { if (!laatste) return fout(409, 'U heeft hier nog geen oordeel gegeven.'); } else {
      if (b.vinger !== x.vinger) return fout(409, 'Dit stuk is veranderd sinds u het opende. Bekijk het opnieuw.');
      if (b.oordeel === 'afgekeurd' && (!reden || reden.length < 10)) return fout(400, 'Schrijf op wat er niet klopt of ontbreekt, zodat wij het kunnen verbeteren.');
    }
    const zelfde = laatste && laatste.oordeel === b.oordeel && (b.oordeel === 'ingetrokken' || (laatste.vinger === x.vinger && laatste.reden === reden));
    if (!zelfde) {
      const t = opslag.tak('leerstofoordelen');
      if (!Object.hasOwn(t, b.over)) t[b.over] = [];
      t[b.over].push({ door, oordeel: b.oordeel, reden, vinger: x.vinger, at: nu() });
      save();
    }
    return { ok: true, ongewijzigd: !!zelfde, stand: stand(b.over), mijn: mijn(lid, b.over) };
  }

  /* Voor het kantoor: wat moet RTG verbeteren? */
  function afgekeurd() {
    return { ok: true, lijst: Object.keys(opslag.kijk().leerstofoordelen || {}).filter(vind).map(over => {
      const x = vind(over), s = stand(over);
      return s.stand === 'afgekeurd' ? { over, vak: x.vak, wat: x.soort === 'eis' ? x.eis.code + ': ' + x.eis.tekst : x.doel.naam + ' (groep ' + x.doel.groep + ')', op: s.op, redenen: s.redenen } : null;
    }).filter(Boolean).sort((a, c) => String(a.op).localeCompare(String(c.op))) };
  }

  return { overzicht, stuk, oordeel, stand, afgekeurd };
};
module.exports.VAKKEN = VAKKEN;
