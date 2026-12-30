/* Ervaring (deelmodule): EEN ANDERE TAFEL ALS DE REIS VERSCHUIFT. Dezelfde
   afspraak als bij een kamer (kern/verblijf/vervang.js): eerst hetzelfde adres,
   dan een ander adres in dezelfde plaats, de oude tafel blijft tot de nieuwe
   bevestigd is, na een nee vraagt RTG het volgende adres, en er loopt maar een
   aanvraag tegelijk.

   Waar geld aan hangt doet RTG niet vanzelf: een tafel met een annuleerstraf of
   een adres dat een aanbetaling vraagt, blijft aan het lid. */
'use strict';

const beleid = require('../reservering/beleid');
const capaciteit = require('../reservering/capaciteit');
const { perPersoon } = require('../reservering/aanbetaling');
const { tegenvoorstelVerlopen, aanvraagVerlopen } = capaciteit;
const plaats = t => String(t || '').trim().toLowerCase();
const minuten = t => { const [u, m] = String(t).split(':').map(Number); return u * 60 + m; };
const SAMEN = capaciteit.TAFELDUUR_MIN;   // twee tafels binnen twee uur zijn voor een lid hetzelfde moment

module.exports = ({ db, save, findSupplier, notify, vandaag }, { reserveer, annuleer }) => {
  const alle = () => db.data.reserveringen || [];
  const lopend = r => ['aangevraagd', 'bevestigd'].includes(r.status) && !aanvraagVerlopen(r);
  const gratis = s => !perPersoon(s);
  const eigen = (key, id) => alle().find(x => x.id === id && x.customerKey === key) || null;
  const open = r => ['aangevraagd', 'tegenvoorstel'].includes(r.status) && !tegenvoorstelVerlopen(r) && !aanvraagVerlopen(r);
  /* Staat hij er nog? Een voorstel voor een andere tijd telt tot het verloopt; daarna is
     het een nee. Zoekt RTG iets anders, dan op de tijd die het lid zelf vroeg. */
  const staat = r => lopend(r) || open(r);
  const wensTijd = r => (r.status === 'tegenvoorstel' && r.gevraagdeTijd) || r.tijd;
  const aanvragen = oudId => alle().filter(x => x.vervangt === oudId && open(x));
  /* De tafel waar het om gaat: van een aanvraag die (nog) niets werd is dat de
     oude, zolang die er staat. */
  const basis = r => (r.vervangt && ['aangevraagd', 'tegenvoorstel', 'geweigerd', 'verlopen', 'geannuleerd'].includes(r.status) && alle().find(x => x.id === r.vervangt && staat(x))) || r;

  const samen = (r, datum, tijd) => r.datum === datum && Math.abs(minuten(r.tijd) - minuten(tijd)) < SAMEN;
  /* Heeft het lid dan al een tafel, ook bij een andere zaak, dan is een tweede geen hulp.
     Een aanvraag voor `oud` zelf telt niet: die gaat eraf. Ook niet die voor een tafel van
     hetzelfde moment: had het lid er twee, dan schuiven ze samen op. */
  const heeftAl = (oud, datum, tijd) => alle().some(x => {
    const voor = x.vervangt && open(x) && alle().find(y => y.id === x.vervangt);
    return x.customerKey === oud.customerKey && x.id !== oud.id && staat(x) && samen(x, datum, tijd) && !(voor && (voor === oud || samen(voor, oud.datum, wensTijd(oud))));
  });
  function zoek(r, datum, negeer = []) {
    const oud = basis(r), huis = findSupplier(oud.supplierCode), tijd = wensTijd(oud);
    if (!huis || !/^\d{4}-\d{2}-\d{2}$/.test(datum) || datum < vandaag() || beleid.annuleerBoeteCenten(oud) || oud.aanbetalingCenten > 0 || heeftAl(oud, datum, tijd)) return [];
    return (db.data.suppliers || []).filter(s => (s.tables || []).length && gratis(s) && !negeer.includes(s.code) && !(s.settings && s.settings.reservationsOpen === false) &&
      !(s.mall && s.mall.verborgen) && (s.code === oud.supplierCode || (s.type === huis.type && s.city && plaats(s.city) === plaats(huis.city))) &&
      capaciteit.past(s, alle(), datum, tijd, oud.personen))
      .map(s => ({ keuze: s.code, titel: s.name + ', tafel voor ' + oud.personen, van: datum, tijd, totaal: 0, was: 0, rang: s.code === oud.supplierCode ? 0 : 1 }))
      .sort((a, b) => a.rang - b.rang);
  }
  function plaatsNieuw(oud, sess, o, geweigerd) {
    const uit = reserveer(sess, oud.customerCodename, { supplierCode: o.keuze, datum: o.van, tijd: o.tijd, personen: oud.personen,
      notitie: o.keuze === oud.supplierCode ? oud.notitie : '' });
    if (uit.error) return uit;
    Object.assign(uit.reservering, { vervangt: oud.id, vervangGeweigerd: geweigerd });
    oud.vervangVraag = uit.reservering.id;   // twee gelijke vragen tegelijk botsen hierop, net als bij een kamer
    save();
    return { ok: true, titel: o.titel, id: uit.reservering.id };
  }
  const titel = r => r.supplierName + ', tafel voor ' + r.personen;
  /* Kan hij niet meer terug? "Bevestigd" zeggen we alleen als de zaak dat deed; anders
     loopt de aanvraag door, en dat hoort het lid erbij te lezen. */
  function kanNietTerug(r) {
    const plek = r.vervangt ? alle().filter(x => x.vervangt === r.vervangt) : [], nog = plek.find(open);
    return { status: 409, error: plek.some(x => x.status === 'bevestigd') ? 'De aanvraag is intussen bevestigd en uw eerdere tafel is vervallen. Kijk bij uw reserveringen.'
      : 'Uw eerdere tafel kan niet meer.' + (nog ? ' Uw aanvraag voor ' + nog.datum + ' loopt nog. Kijk bij uw reserveringen.' : '') };
  }
  function trekIn(sess, r) {
    const oud = alle().find(x => x.id === r.vervangt);
    if (!oud || !lopend(oud)) return kanNietTerug(r);
    for (const x of aanvragen(oud.id)) { const los = annuleer(sess.key, x.id); if (los.error) return los; }
    return { ok: true, terug: true, titel: titel(oud) };
  }
  const tafelHerstel = {
    vervangen: id => aanvragen(id).length > 0,
    /* Een voorstel waar het lid nog geen ja op zei is geen boeking: daar trekt RTG niets voor in. */
    eerder(key, id) {
      const r = eigen(key, id), oud = r && basis(r);
      return r && open(r) && oud !== r && lopend(oud) ? { keuze: 'terug', titel: titel(oud), van: oud.datum, tijd: oud.tijd, totaal: 0, was: 0 } : null;
    },
    opties(key, id, van) { const r = eigen(key, id); return r && staat(r) ? zoek(r, van).slice(0, 4) : []; },
    anders(key, id) { const r = eigen(key, id); return r && (['geweigerd', 'verlopen'].includes(r.status) || tegenvoorstelVerlopen(r)) ? zoek(r, r.datum, [r.supplierCode]).slice(0, 3) : []; },
    vraag(sess, w) {
      const r = eigen(sess.key, w.kenmerk);
      if (!r) return { status: 404, error: 'Reservering niet gevonden.' };
      if (w.keuze === 'terug') return trekIn(sess, r);
      const al = alle().find(x => x.vervangt && [r.id, r.vervangt].includes(x.vervangt) && x.id !== r.id && staat(x) && x.datum === w.van &&
        (x.supplierCode === w.keuze || (x.vervangGeweigerd || []).includes(w.keuze)));   // koos het lid een ander adres, dan is het een nieuwe vraag
      if (al) return { ok: true, herhaald: true, titel: titel(al), id: al.id };
      const oud = basis(r), oudere = aanvragen(oud.id);
      if (!staat(oud)) return { status: 409, error: tegenvoorstelVerlopen(oud) ? 'Het voorstel van de zaak is verlopen.' : 'Deze reservering is al ' + oud.status + '.' };
      const o = zoek(r, w.van).find(x => x.keuze === w.keuze);
      if (!o) return { status: 409, error: 'Deze tafel is intussen niet meer vrij.', staat: true };
      const uit = plaatsNieuw(oud, sess, o, []);
      if (uit.error) return Object.assign(uit, { staat: true });
      for (const x of oudere) annuleer(sess.key, x.id);
      return uit;
    }
  };
  function naBesluit(n) {
    const oud = n && n.vervangt && alle().find(x => x.id === n.vervangt), er = !!oud && staat(oud);
    /* Zei het lid de oude zelf af, dan zoekt RTG niet door. Zei de zaak er nee op of verliep
       haar voorstel, dan juist wel: het lid heeft dan nog niets. */
    if (!oud || !(er || ['geweigerd', 'verlopen'].includes(oud.status) || tegenvoorstelVerlopen(oud))) return;
    if (n.status === 'bevestigd') { if (er) annuleer(oud.customerKey, oud.id); return; }
    /* Loopt er voor deze tafel al een nieuwe aanvraag, dan komt er geen tweede naast. */
    if (!['geweigerd', 'verlopen'].includes(n.status) || aanvragen(n.id).length) return;
    const geweigerd = (n.vervangGeweigerd || []).concat(n.supplierCode);
    const meld = body => notify(n.customerKey, { icon: 'table', title: 'Uw reis', body, scope: 'orders' });
    for (const o of zoek(oud, n.datum, geweigerd)) {
      if (plaatsNieuw(oud, { key: oud.customerKey, tier: oud.tier }, o, geweigerd).ok) return meld(n.supplierName + ' kon niet. RTG heeft ' + o.titel + ' voor u aangevraagd.');
      geweigerd.push(o.keuze);
    }
    meld('We vonden geen andere tafel. ' + (er && !lopend(oud) ? 'Het voorstel van ' + oud.supplierName + ' voor ' + oud.datum + ' om ' + oud.tijd + ' loopt nog.'
      : 'Uw oude reservering bij ' + oud.supplierName + (er ? ' staat er nog; pas die zelf aan.' : ' ging ook niet door.')));
  }
  tafelHerstel.naBesluit = naBesluit;   // ook ./tafeluitzondering: een gast die een andere tijd aanneemt
  /* Is het lid er niet meer (../vergeten), dan vraagt RTG niets meer voor hem aan. */
  tafelHerstel.stop = key => alle().filter(x => key && x.customerKey === key && x.vervangt && open(x)).map(x => annuleer(key, x.id)).length;
  return { tafelHerstel, naBesluit };
};
