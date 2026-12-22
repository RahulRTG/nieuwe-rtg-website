/* Verblijf (deelmodule): EEN ANDERE KAMER ALS DE REIS VERSCHUIFT. RTG zoekt
   zelf: eerst dezelfde kamer, dan hetzelfde huis, dan een ander huis in dezelfde
   plaats -- en vraagt die aan zodra het lid akkoord geeft.

   DE OUDE KAMER BLIJFT TOT DE NIEUWE BEVESTIGD IS. Een aanvraag is geen kamer:
   wie de oude eerst loslaat, staat bij een weigering op straat. Het nieuwe
   verblijf draagt `vervangt`; pas bij het ja van het huis vervalt het oude.

   EEN NEE IS NIET HET EINDE. Dan vraagt RTG het volgende huis, nooit duurder
   dan wat het lid heeft goedgekeurd. Is er niets meer, dan krijgt het lid dat te
   horen en staat zijn oude boeking er nog. De notitie van het lid gaat alleen
   mee binnen hetzelfde huis: een ander huis kreeg hem nooit. */
'use strict';

const { SLAAPHUIS } = require('../logies');
const cent = n => Math.round((Number(n) || 0) * 100);
const schuif = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
const plaats = t => String(t || '').trim().toLowerCase();

module.exports = (ctx, { boek, annuleer }) => {
  const { db, save, findSupplier, notify, lijst, vandaag, overlapt, ACTIEF } = ctx;
  const vrij = (code, roomId, van, tot, negeer) => !overlapt(code, roomId, van, tot, negeer);
  const lopend = v => ['aangevraagd', 'bevestigd'].includes(v.status);
  const vervangerVan = vid => lijst().find(x => x.vervangt === vid && ACTIEF.includes(x.status)) || null;

  function zoek(v, dagen, negeer = []) {
    const aankomst = schuif(v.aankomst, dagen), vertrek = schuif(v.vertrek, dagen), huis = findSupplier(v.supplierCode), was = cent(v.totaal);
    if (!huis || aankomst < vandaag(huis) || (v.status === 'bevestigd' && v.aankomst <= vandaag())) return [];
    return (db.data.suppliers || []).filter(s => Array.isArray(s.rooms) && !(s.settings && s.settings.ordersOpen === false) && !(s.mall && s.mall.verborgen) &&
      (s.code === v.supplierCode || (SLAAPHUIS.includes(s.type) && s.city && plaats(s.city) === plaats(huis.city))))
      .flatMap(s => s.rooms.filter(r => r.available && !negeer.includes(s.code + ':' + r.id) && vrij(s.code, r.id, aankomst, vertrek, v.id)).map(r => ({
        keuze: s.code + ':' + r.id, titel: s.name + ', ' + r.name, van: aankomst, tot: vertrek, totaal: cent(r.price * v.nachten), was,
        rang: s.code !== v.supplierCode ? 2 : r.id === v.roomId ? 0 : 1 })))
      .sort((a, b) => a.rang - b.rang || Math.abs(a.totaal - was) - Math.abs(b.totaal - was));
  }
  const eigen = (key, vid) => lijst().find(x => x.id === vid && x.customerKey === key) || null;
  function plaatsNieuw(v, sess, o, max, geweigerd) {
    const [supplierCode, roomId] = o.keuze.split(':');
    const uit = boek(sess, v.codenaam, { supplierCode, roomId, aankomst: o.van, vertrek: o.tot, personen: v.personen,
      notitie: supplierCode === v.supplierCode ? v.notitie : '' }, v.id);
    if (uit.error) return uit;
    Object.assign(uit.verblijf, { vervangt: v.id, vervangMax: max, vervangGeweigerd: geweigerd });
    save();
    return { ok: true, titel: o.titel, id: uit.verblijf.id };
  }

  const verblijfHerstel = {
    /* Een aanvraag die zelf al een vervanger is, hoort niet nog eens in de lijst. */
    verborgen: vid => { const v = lijst().find(x => x.id === vid); return !!(v && v.vervangt && v.status === 'aangevraagd'); },
    opties(key, vid, dagen) { const v = eigen(key, vid); return v && lopend(v) ? zoek(v, dagen).slice(0, 4) : []; },
    /* Een rechtstreekse aanvraag die geweigerd is: wat kan er op die dagen wel? */
    anders(key, vid) { const v = eigen(key, vid); return v && v.status === 'geweigerd' ? zoek(v, 0, [v.supplierCode + ':' + v.roomId]).slice(0, 3) : []; },
    vraag(sess, w) {
      const v = eigen(sess.key, w.kenmerk);
      if (!v) return { status: 404, error: 'Verblijf niet gevonden.' };
      const al = vervangerVan(v.id);
      if (al && al.aankomst === schuif(v.aankomst, w.dagen)) return { ok: true, herhaald: true, titel: al.supplierName + ', ' + al.roomName, id: al.id };
      if (!lopend(v)) return { status: 409, error: 'Dit verblijf is al ' + v.status + '.' };
      const o = zoek(v, w.dagen).find(x => x.keuze === w.keuze);
      if (!o || o.totaal !== Number(w.totaal)) return { status: 409, error: 'De kamer of de prijs is intussen veranderd.' };
      if (al) { const los = annuleer(sess.key, al.id); if (los.error) return los; }
      return plaatsNieuw(v, sess, o, Math.max(o.totaal, o.was), []);
    }
  };

  /* Na het besluit van een huis (./receptie). */
  function naBesluit(n) {
    const oud = n.vervangt && lijst().find(x => x.id === n.vervangt);
    if (!oud || !lopend(oud)) return;
    const meld = body => notify(n.customerKey, { icon: 'hotel', title: 'Uw reis', body, scope: 'orders' });
    if (n.status === 'bevestigd') {
      const weg = annuleer(oud.customerKey, oud.id);
      /* Op de aankomstdag gaat annuleren via het huis; is dat hetzelfde huis, dan
         heeft het met dit ja al ingestemd. */
      if (weg.error && oud.supplierCode === n.supplierCode) { oud.status = 'geannuleerd'; save(); }
      else if (weg.error) meld('Uw nieuwe kamer is bevestigd, maar ' + oud.supplierName + ' staat ook nog. Bel dat huis om die te annuleren.');
      return;
    }
    const geweigerd = (n.vervangGeweigerd || []).concat(n.supplierCode + ':' + n.roomId);
    const dagen = Math.round((Date.parse(n.aankomst) - Date.parse(oud.aankomst)) / 86400000);
    for (const o of zoek(oud, dagen, geweigerd).filter(x => x.totaal <= n.vervangMax)) {
      if (plaatsNieuw(oud, { key: oud.customerKey, tier: oud.tier }, o, n.vervangMax, geweigerd).ok)
        return meld(n.supplierName + ' kon niet. RTG heeft ' + o.titel + ' voor u aangevraagd.');
      geweigerd.push(o.keuze);
    }
    meld('We vonden geen andere kamer binnen uw prijs. Uw oude boeking bij ' + oud.supplierName + ' staat er nog; pas die zelf aan.');
  }
  return { verblijfHerstel, verblijfVrij: (code, roomId, van, tot) => vrij(code, roomId, van, tot), naBesluit };
};
