/* Ervaring (deelmodule): EEN ANDERE TAFEL ALS DE REIS VERSCHUIFT. Dezelfde
   afspraak als bij een kamer (kern/verblijf/vervang.js): eerst hetzelfde adres,
   dan een ander adres in dezelfde plaats, de oude tafel blijft tot de nieuwe
   bevestigd is, en na een nee vraagt RTG het volgende adres.

   Waar geld aan hangt doet RTG niet vanzelf: een tafel met een annuleerstraf of
   een adres dat een aanbetaling vraagt, blijft aan het lid. */
'use strict';

const beleid = require('../reservering/beleid');
const capaciteit = require('../reservering/capaciteit');
const schuif = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
const plaats = t => String(t || '').trim().toLowerCase();

module.exports = ({ db, save, findSupplier, notify, vandaag }, { reserveer, annuleer }) => {
  const alle = () => db.data.reserveringen || [];
  const lopend = r => ['aangevraagd', 'bevestigd'].includes(r.status);
  const gratis = s => !((s.settings && s.settings.aanbetalingCenten) > 0);

  function zoek(r, dagen, negeer = []) {
    const datum = schuif(r.datum, dagen), huis = findSupplier(r.supplierCode);
    if (!huis || datum < vandaag() || beleid.annuleerBoeteCenten(r) || r.aanbetalingCenten > 0) return [];
    return (db.data.suppliers || []).filter(s => (s.tables || []).length && gratis(s) && !negeer.includes(s.code) && !(s.settings && s.settings.reservationsOpen === false) &&
      !(s.mall && s.mall.verborgen) && (s.code === r.supplierCode || (s.type === huis.type && s.city && plaats(s.city) === plaats(huis.city))) &&
      capaciteit.past(s, alle(), datum, r.tijd, r.personen))
      .map(s => ({ keuze: s.code, titel: s.name + ', tafel voor ' + r.personen, van: datum, tijd: r.tijd, totaal: 0, was: 0, rang: s.code === r.supplierCode ? 0 : 1 }))
      .sort((a, b) => a.rang - b.rang);
  }
  const eigen = (key, id) => alle().find(x => x.id === id && x.customerKey === key) || null;
  function plaatsNieuw(r, sess, o, geweigerd) {
    const uit = reserveer(sess, r.customerCodename, { supplierCode: o.keuze, datum: o.van, tijd: o.tijd, personen: r.personen,
      notitie: o.keuze === r.supplierCode ? r.notitie : '' });
    if (uit.error) return uit;
    Object.assign(uit.reservering, { vervangt: r.id, vervangGeweigerd: geweigerd });
    save();
    return { ok: true, titel: o.titel, id: uit.reservering.id };
  }
  const tafelHerstel = {
    verborgen: id => { const r = alle().find(x => x.id === id); return !!(r && r.vervangt && r.status === 'aangevraagd'); },
    opties(key, id, dagen) { const r = eigen(key, id); return r && lopend(r) ? zoek(r, dagen).slice(0, 4) : []; },
    anders(key, id) { const r = eigen(key, id); return r && r.status === 'geweigerd' ? zoek(r, 0, [r.supplierCode]).slice(0, 3) : []; },
    vraag(sess, w) {
      const r = eigen(sess.key, w.kenmerk);
      if (!r) return { status: 404, error: 'Reservering niet gevonden.' };
      const al = alle().find(x => x.vervangt === r.id && lopend(x));
      if (al && al.datum === schuif(r.datum, w.dagen)) return { ok: true, herhaald: true, titel: al.supplierName, id: al.id };
      if (!lopend(r)) return { status: 409, error: 'Deze reservering is al ' + r.status + '.' };
      const o = zoek(r, w.dagen).find(x => x.keuze === w.keuze);
      if (!o) return { status: 409, error: 'Deze tafel is intussen niet meer vrij.' };
      if (al) { const los = annuleer(sess.key, al.id); if (los.error) return los; }
      return plaatsNieuw(r, sess, o, []);
    }
  };
  function naBesluit(n) {
    const oud = n && n.vervangt && alle().find(x => x.id === n.vervangt);
    if (!oud || !lopend(oud)) return;
    if (n.status === 'bevestigd') { annuleer(oud.customerKey, oud.id); return; }
    if (n.status !== 'geweigerd') return;
    const geweigerd = (n.vervangGeweigerd || []).concat(n.supplierCode);
    const dagen = Math.round((Date.parse(n.datum) - Date.parse(oud.datum)) / 86400000);
    const meld = body => notify(n.customerKey, { icon: 'table', title: 'Uw reis', body, scope: 'orders' });
    for (const o of zoek(oud, dagen, geweigerd)) {
      if (plaatsNieuw(oud, { key: oud.customerKey, tier: oud.tier }, o, geweigerd).ok) return meld(n.supplierName + ' kon niet. RTG heeft ' + o.titel + ' voor u aangevraagd.');
      geweigerd.push(o.keuze);
    }
    meld('We vonden geen andere tafel. Uw oude reservering bij ' + oud.supplierName + ' staat er nog; pas die zelf aan.');
  }
  return { tafelHerstel, naBesluit };
};
