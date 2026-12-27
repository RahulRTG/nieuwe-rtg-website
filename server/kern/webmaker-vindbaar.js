/* VINDBAARHEID IN DE RTG-BROWSER (MARKETING.md par. 3.5, stap 7).

   Twee dingen, en beide zijn tellingen of tekst die de eigenaar zelf
   goedkeurde. Geen mens wordt hier gevolgd (zie de kop van ./webmaker-meting.js;
   dezelfde regel geldt hier).

   1. BESCHRIJVING EN TREFWOORDEN per site. Ze komen er alleen via de
      marketingbalie, na goedkeuring door de manager van de zaak (de SEO Writer
      in kern/marketing/vindbaar.js stelt voor). De browser zoekt erop.

   2. VERSCHENEN: per site per dag hoe vaak hij in de zoekresultaten van de
      browser stond. Geen zoekopdracht, geen zoeker, geen tijdstip.

   Vrije zoektekst wordt niet bewaard, ook niet bij nul resultaten of na
   herhaling. Een naamfilter of een aantal verzoeken maakt die tekst niet
   anoniem. Oude `leeg`-termen worden nooit gelezen of getoond; de eerstvolgende
   bestaande zoek-/bewaar-/wismutatie verwijdert die oude opslag gericht.

   Wat er niet is, met opzet: betaalde plaatsing. Een zaak koopt zich niet
   omhoog in de zoekresultaten van het huis; de volgorde staat in
   ./webmaker-blader.js en kijkt alleen naar de tekst. */
'use strict';

const DAGEN_MAX = 90;
const TREFWOORDEN_MAX = 12;
const BESCHRIJVING_MAX = 200;

function schoonTerm(q) {
  const t = String(q || '').toLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim();
  if (t.length < 2 || t.length > 40) return '';
  if (!/^[\p{L}\p{N} ]+$/u.test(t)) return '';
  if (t.split(' ').length > 3) return '';
  return t;
}

const tijdzone = require('./tijdzone');

module.exports = ({ store, kijk: kijkSites }) => {
  /* De dag in de huistijdzone, niet in UTC: anders telt een zoekopdracht om
     00:30 Amsterdamse tijd nog bij gisteren. */
  const vandaag = () => tijdzone.datumIn(new Date());
  function bak() {
    const s = store();
    if (!s.vindbaar || typeof s.vindbaar !== 'object') s.vindbaar = { sites: {} };
    if (!s.vindbaar.sites || typeof s.vindbaar.sites !== 'object') s.vindbaar.sites = {};
    delete s.vindbaar.leeg;
    return s.vindbaar;
  }
  const kijk = () => { const v = kijkSites().vindbaar; return v && typeof v === 'object' ? v : { sites: {} }; };
  const rij = (id) => {
    const b = bak();
    if (!b.sites[id] || typeof b.sites[id] !== 'object') b.sites[id] = { verschenen: {} };
    if (!b.sites[id].verschenen || typeof b.sites[id].verschenen !== 'object') b.sites[id].verschenen = {};
    return b.sites[id];
  };

  /* De beschrijving en trefwoorden van een site, of null. */
  function van(id) {
    const r = (kijk().sites || {})[id];
    return r && r.beschrijving != null ? { beschrijving: r.beschrijving, trefwoorden: r.trefwoorden || [], op: r.op, door: r.door || null } : null;
  }

  /* Zet beschrijving en trefwoorden. Alleen de marketingbalie roept dit aan,
     na goedkeuring; de aanroeper slaat op. */
  function zet(id, { beschrijving, trefwoorden } = {}, door) {
    if (!id) return { error: 'Welke site?' };
    const b = String(beschrijving || '').replace(/\s+/g, ' ').trim().slice(0, BESCHRIJVING_MAX);
    const t = [...new Set((Array.isArray(trefwoorden) ? trefwoorden : []).map(schoonTerm).filter(Boolean))].slice(0, TREFWOORDEN_MAX);
    if (!b && !t.length) return { error: 'Er is geen beschrijving en geen trefwoord om te zetten.' };
    const r = rij(id);
    r.beschrijving = b; r.trefwoorden = t;
    r.op = new Date().toISOString(); r.door = door ? String(door).slice(0, 80) : null;
    return { ok: true, beschrijving: b, trefwoorden: t };
  }

  /* Alleen gevonden site-ID's komen binnen. De vrije opdracht bereikt deze
     opslag niet. De aanroeper bewaart deze bestaande zoekmutatie ook als
     alleen oude vrije zoektekst is verwijderd. */
  function telZoek(ids) {
    const s = store().vindbaar;
    if (s && typeof s === 'object') delete s.leeg;
    if (!ids.length) return;
    const dag = vandaag();
    for (const id of ids) {
      const v = rij(id).verschenen;
      v[dag] = (v[dag] || 0) + 1;
      const dagen = Object.keys(v).sort();
      while (dagen.length > DAGEN_MAX) delete v[dagen.shift()];
    }
  }

  /* Per dag, de laatste dertig dagen: hoe vaak de site in de resultaten stond. */
  function verschenen(id) {
    const v = ((kijk().sites || {})[id] || {}).verschenen || {};
    return Object.keys(v).sort().slice(-30).map((dag) => ({ dag, aantal: v[dag] }));
  }

  function wis(id) {
    const s = kijkSites().vindbaar;
    if (s && typeof s === 'object') delete s.leeg;
    if (s && s.sites && Object.prototype.hasOwnProperty.call(s.sites, id)) delete s.sites[id];
  }

  return { van, zet, telZoek, verschenen, wis };
};
/* Wat hier past, voor wie het vooraf wil zeggen (kern/marketing/uitgangregels.js). */
Object.assign(module.exports, { schoonTerm, BESCHRIJVING_MAX, TREFWOORDEN_MAX });
