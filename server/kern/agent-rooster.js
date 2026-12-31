/* Roostervoorstellen en menselijke vaststelling. Inkoop blijft bij de
   bedrijfsagent. Deze eigenaar ontvangt alleen personeelslezers en de
   bestaande registratie- en opslaghandelingen. */
'use strict';
const tijdzone = require('./tijdzone');
const klok = require('../lib/klok');
const handeling = require('../opzet/handeling');
const { maakInplanbaar, naKijken, NIET_GELEZEN } = require('./payroll/inplanbaar');
module.exports = ({ accounts, weekdagFactor, SHIFT_NAMES, agentVan, save, logActivity, afwezigOp, notifySupplier }) => {
  const inplanbaar = maakInplanbaar(afwezigOp);
  /* Het AI-weekrooster: de verwachte drukte per dag (weekdagFactor) bepaalt
     de bezetting. Drukke dagen staat iedereen ingepland, rustige dagen
     krijgt het personeel om de beurt vrij; managers draaien overdag. */
  function roosterVoorstel(s) {
    const staff = accounts.listStaff(s.code).map(accounts.publicStaff);
    if (!staff.length) return { status: 409, error: 'Geen personeel gevonden.' };
    const days = []; let nietGelezen = false, vrijgehouden = 0;
    // voorstel en zichtbaar rooster beginnen op dezelfde lokale zaakdag
    const zone = tijdzone.zaakZoneOfHuis(s);
    const eersteDag = tijdzone.datumIn(klok.datum(), zone);
    for (let d = 0; d < 7; d++) {
      const datum = tijdzone.plusDagen(eersteDag, d);
      const date = tijdzone.moment(datum, 12 * 60, zone);
      const [factor, label] = weekdagFactor(date);
      const druk = factor >= 1.1;
      const rows = staff.map((m, i) => {
        // ziek of vrij: niet inplannen
        const ip = inplanbaar(s.code, m.id, datum);
        if (ip.onbekend) nietGelezen = true;
        if (!ip.plan) { vrijgehouden++; return { id: m.id, name: m.name, role: m.role, shift: SHIFT_NAMES[2], afwezig: ip.zin }; }
        let shift;
        if (m.role === 'manager') shift = SHIFT_NAMES[0];
        else if (!druk && (i + d) % Math.max(2, staff.length) === 0) shift = SHIFT_NAMES[2];
        else shift = SHIFT_NAMES[(i + d) % 2];
        return { id: m.id, name: m.name, role: m.role, shift };
      });
      days.push({ date: datum, label, factor, staff: rows });
    }
    agentVan(s).rooster = { days, status: 'voorstel', at: klok.datum().toISOString(),
      afwezigheid: nietGelezen ? NIET_GELEZEN : vrijgehouden + ' dienst(en) vrijgehouden voor wie afwezig is.' };
    save();
    return { status: 200, ok: true, rooster: agentVan(s).rooster };
  }

  /* WIE HOORT HET: alleen wiens dienst werkelijk anders is dan in het vorige
     vastgestelde rooster (of voor wie dit het eerste is). Nog eens vaststellen
     zonder wijziging stuurt niemand iets. */
  function meldRooster(s, vorig, eersteDag) {
    if (!notifySupplier || !notifySupplier.medewerkers) return;
    const per = new Map();
    for (const [datum, rij] of Object.entries(s.roosterVast)) {
      if (datum < eersteDag) continue;
      for (const [staffId, shift] of Object.entries(rij))
        if (((vorig || {})[datum] || {})[staffId] !== shift) per.set(staffId, (per.get(staffId) || []).concat(datum.slice(8) + '-' + datum.slice(5, 7) + ' ' + shift));
    }
    const titel = vorig && Object.keys(vorig).length ? 'Uw rooster is gewijzigd' : 'Uw rooster staat vast';
    notifySupplier.medewerkers(s.code, [...per].map(([staffId, d]) => [Number(staffId), { icon: 'agenda', title: titel, body: d.join('; ') + '.' }]), () => {});
  }

  function roosterBeslis(s, actie, wie) {
    const a = agentVan(s);
    if (!a.rooster) return { status: 404, error: 'Er ligt geen roostervoorstel.' };
    if (actie === 'afwijzen') { a.rooster = null; save(); return { status: 200, ok: true }; }
    a.rooster.status = 'vast';
    // het vastgestelde rooster wint van het standaardpatroon (zie kern/personeel.js)
    const vorig = s.roosterVast;
    s.roosterVast = {};
    for (const day of a.rooster.days) {
      s.roosterVast[day.date] = {};
      for (const m of day.staff) s.roosterVast[day.date][m.id] = m.shift;
    }
    meldRooster(s, vorig, tijdzone.datumIn(klok.datum(), tijdzone.zaakZoneOfHuis(s)));
    save();
    handeling.raakt('roosterdiensten', a.rooster.days.reduce((n, d) => n + d.staff.length, 0));
    logActivity(s.code, wie || 'manager', 'stelde het AI-weekrooster vast');
    return { status: 200, ok: true, rooster: a.rooster, verzuimBijVaststellen: naKijken(inplanbaar, s.code, a.rooster.days, SHIFT_NAMES[2]) };
  }


  return { roosterVoorstel, roosterBeslis };
};
