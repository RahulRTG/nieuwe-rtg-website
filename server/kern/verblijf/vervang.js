/* Verblijf (deelmodule): EEN ANDERE KAMER ALS DE REIS VERSCHUIFT. RTG zoekt
   zelf: eerst dezelfde kamer, dan hetzelfde huis, dan een ander huis in dezelfde
   plaats -- en vraagt die aan zodra het lid akkoord geeft. Op welke dagen de
   kamer nodig is, zegt de reis (kern/luchthaven/gevolgen-weeg).

   DE OUDE KAMER BLIJFT TOT DE NIEUWE BEVESTIGD IS. Een aanvraag is geen kamer:
   wie de oude eerst loslaat, staat bij een weigering op straat. Het nieuwe
   verblijf draagt `vervangt`; pas bij het ja van het huis vervalt het oude.

   EEN NEE IS NIET HET EINDE. Dan vraagt RTG het volgende huis, nooit duurder
   dan wat het lid heeft goedgekeurd. Is er niets meer, dan krijgt het lid dat te
   horen en staat zijn oude boeking er nog. De notitie van het lid gaat alleen
   mee binnen hetzelfde huis: een ander huis kreeg hem nooit.

   VERSCHUIFT DE REIS NOG EENS, dan is er maar een aanvraag tegelijk: de nieuwe
   komt in de plaats van de lopende, en niet ernaast. */
'use strict';

const { SLAAPHUIS } = require('../logies');
const cent = n => Math.round((Number(n) || 0) * 100);
const plaats = t => String(t || '').trim().toLowerCase();
const naam = v => v.supplierName + ', ' + v.roomName;

module.exports = (ctx, { boek, annuleer }) => {
  const { db, save, findSupplier, notify, lijst, vandaag, isDatum, nachtenTussen, overlapt, ACTIEF } = ctx;
  const vrij = (code, roomId, van, tot, negeer) => !overlapt(code, roomId, van, tot, negeer);
  const lopend = v => ['aangevraagd', 'bevestigd'].includes(v.status);
  const eigen = (key, vid) => lijst().find(x => x.id === vid && x.customerKey === key) || null;
  const aanvragen = oudId => lijst().filter(x => x.vervangt === oudId && x.status === 'aangevraagd');
  /* De boeking waar het om gaat: van een aanvraag die (nog) niets werd is dat de
     oude kamer, zolang die er staat. */
  const basis = v => (v.vervangt && ['aangevraagd', 'geweigerd', 'geannuleerd'].includes(v.status) && lijst().find(x => x.id === v.vervangt && lopend(x))) || v;

  function zoek(v, aankomst, vertrek, negeer = []) {
    const oud = basis(v), huis = findSupplier(oud.supplierCode), was = cent(v.totaal), n = isDatum(aankomst) && isDatum(vertrek) ? nachtenTussen(aankomst, vertrek) : 0;
    if (!huis || n < 1 || aankomst < vandaag(huis) || (oud.status === 'bevestigd' && oud.aankomst <= vandaag())) return [];
    return (db.data.suppliers || []).filter(s => Array.isArray(s.rooms) && !(s.settings && s.settings.ordersOpen === false) && !(s.mall && s.mall.verborgen) &&
      (s.code === oud.supplierCode || (SLAAPHUIS.includes(s.type) && s.city && plaats(s.city) === plaats(huis.city))))
      .flatMap(s => s.rooms.filter(r => r.available && !negeer.includes(s.code + ':' + r.id) && vrij(s.code, r.id, aankomst, vertrek, oud.id)).map(r => ({
        keuze: s.code + ':' + r.id, titel: s.name + ', ' + r.name, van: aankomst, tot: vertrek, totaal: cent(r.price * n), was, // zakelijk: nooit duurder dan het akkoord
        rang: s.code !== oud.supplierCode ? 2 : r.id === oud.roomId ? 0 : 1 })))
      .filter(o => !oud.zakelijk || (o.totaal <= cent(oud.totaal) && !o.keuze.startsWith(oud.zakelijk.org + ':')))
      .sort((a, b) => a.rang - b.rang || Math.abs(a.totaal - was) - Math.abs(b.totaal - was));
  }
  function plaatsNieuw(oud, sess, o, max, geweigerd) {
    const [supplierCode, roomId] = o.keuze.split(':');
    const uit = boek(sess, oud.codenaam, { supplierCode, roomId, aankomst: o.van, vertrek: o.tot, personen: oud.personen,
      notitie: supplierCode === oud.supplierCode ? oud.notitie : '' }, oud.id);
    if (uit.error) return uit;
    Object.assign(uit.verblijf, { vervangt: oud.id, vervangMax: max, vervangGeweigerd: geweigerd });
    /* Komen er twee gelijke vragen tegelijk (een scherm dat zelf herhaalt), dan zetten ze hier
       elk een ander nummer. Dat weigert de opslag, en de volgende poging vindt de eerste. */
    oud.vervangVraag = uit.verblijf.id;
    save();
    return { ok: true, titel: o.titel, id: uit.verblijf.id };
  }
  /* De eerdere kamer past weer: elke aanvraag die ervoor in de plaats zou komen
     gaat eraf, ook een die RTG na een nee zelf deed. */
  function trekIn(sess, v) {
    const oud = lijst().find(x => x.id === v.vervangt);
    /* "Bevestigd" zeggen we alleen als het huis dat deed; anders loopt de aanvraag door. */
    if (!oud || !lopend(oud)) {
      const plek = v.vervangt ? lijst().filter(x => x.vervangt === v.vervangt) : [], nog = plek.find(x => x.status === 'aangevraagd');
      return { status: 409, error: plek.some(x => !['aangevraagd', 'geweigerd', 'geannuleerd'].includes(x.status)) ? 'De aanvraag is intussen bevestigd en uw eerdere kamer is vervallen. Kijk bij uw verblijven.'
        : 'Uw eerdere kamer kan niet meer.' + (nog ? ' Uw aanvraag voor ' + nog.aankomst + ' loopt nog. Kijk bij uw verblijven.' : '') };
    }
    for (const x of aanvragen(oud.id)) { const los = annuleer(sess.key, x.id); if (los.error) return los; }
    return { ok: true, terug: true, titel: naam(oud) };
  }

  const verblijfHerstel = {
    /* Loopt er een aanvraag die hiervoor in de plaats komt? */
    vervangen: vid => aanvragen(vid).length > 0,
    /* En andersom: welke kamer staat er nog zolang deze aanvraag loopt? */
    eerder(key, vid) {
      const v = eigen(key, vid), oud = v && basis(v);
      return v && v.status === 'aangevraagd' && oud !== v ? { keuze: 'terug', titel: naam(oud), van: oud.aankomst, tot: oud.vertrek, totaal: cent(oud.totaal), was: cent(oud.totaal) } : null;
    },
    opties(key, vid, van, tot) { const v = eigen(key, vid); return v && lopend(v) ? zoek(v, van, tot).slice(0, 4) : []; },
    /* Een rechtstreekse aanvraag die geweigerd is: wat kan er op die dagen wel? */
    anders(key, vid) { const v = eigen(key, vid); return v && v.status === 'geweigerd' ? zoek(v, v.aankomst, v.vertrek, [v.supplierCode + ':' + v.roomId]).slice(0, 3) : []; },
    vraag(sess, w) {
      const v = eigen(sess.key, w.kenmerk);
      if (!v) return { status: 404, error: 'Verblijf niet gevonden.' };
      if (w.keuze === 'terug') return trekIn(sess, v);
      /* Dezelfde vraag nog eens is dezelfde kamer voor hetzelfde bedrag, of een huis dat al
         nee zei terwijl RTG verder vroeg. Koos het lid iets anders, dan is het een nieuwe. */
      const zelfde = x => (x.vervangGeweigerd || []).includes(w.keuze) || (x.supplierCode + ':' + x.roomId === w.keuze && cent(x.totaal) === Number(w.totaal));
      const al = lijst().find(x => x.vervangt && [v.id, v.vervangt].includes(x.vervangt) && x.id !== v.id && ACTIEF.includes(x.status) && x.aankomst === w.van && x.vertrek === w.tot && zelfde(x));
      if (al) return { ok: true, herhaald: true, titel: naam(al), id: al.id };
      const oud = basis(v), oudere = aanvragen(oud.id);
      if (!lopend(oud)) return { status: 409, error: 'Dit verblijf is al ' + oud.status + '.' };
      const o = zoek(v, w.van, w.tot).find(x => x.keuze === w.keuze);
      if (!o || o.totaal !== Number(w.totaal)) return { status: 409, error: 'De kamer of de prijs is intussen veranderd.', staat: true };
      /* Nooit duurder dan dit akkoord, of dan wat de oude kamer per nacht kostte. */
      const uit = plaatsNieuw(oud, sess, o, Math.max(o.totaal, Math.round(cent(oud.totaal) / oud.nachten * nachtenTussen(w.van, w.tot))), []);
      if (uit.error) return Object.assign(uit, { staat: true });
      for (const x of oudere) annuleer(sess.key, x.id);
      return uit;
    },
    /* Is het lid er niet meer (../vergeten), dan vraagt RTG niets meer voor hem aan. */
    stop: key => lijst().filter(x => key && x.customerKey === key && x.vervangt && x.status === 'aangevraagd').map(x => annuleer(key, x.id)).length
  };

  /* Na het besluit van een huis (./receptie). */
  function naBesluit(n) {
    const oud = n.vervangt && lijst().find(x => x.id === n.vervangt), er = !!oud && lopend(oud);
    /* Zei het lid de oude zelf af, dan zoekt RTG niet door. Zei dat huis er nee op, dan
       juist wel: het lid heeft dan nog niets. */
    if (!oud || !(er || oud.status === 'geweigerd')) return;
    const meld = body => notify(n.customerKey, { icon: 'hotel', title: 'Uw reis', body, scope: 'orders' });
    if (n.status === 'bevestigd') {
      if (!er) return;
      const weg = annuleer(oud.customerKey, oud.id);
      /* Op de aankomstdag gaat annuleren via het huis; is dat hetzelfde huis, dan
         heeft het met dit ja al ingestemd. */
      if (weg.error && oud.supplierCode === n.supplierCode) { oud.status = 'geannuleerd'; save(); }
      else if (weg.error) meld('Uw nieuwe kamer is bevestigd, maar ' + oud.supplierName + ' staat ook nog. Bel dat huis om die te annuleren.');
      return;
    }
    /* Schoof de reis intussen nog eens op, dan loopt er voor deze kamer al een nieuwe
       aanvraag. Vroeg RTG er een naast, dan zeiden er straks twee huizen ja. */
    if (aanvragen(n.id).length) return;
    const geweigerd = (n.vervangGeweigerd || []).concat(n.supplierCode + ':' + n.roomId);
    for (const o of zoek(oud, n.aankomst, n.vertrek, geweigerd).filter(x => x.totaal <= n.vervangMax)) {
      if (plaatsNieuw(oud, { key: oud.customerKey, tier: oud.tier }, o, n.vervangMax, geweigerd).ok)
        return meld(n.supplierName + ' kon niet. RTG heeft ' + o.titel + ' voor u aangevraagd.');
      geweigerd.push(o.keuze);
    }
    meld('We vonden geen andere kamer binnen uw prijs. Uw oude boeking bij ' + oud.supplierName + (er ? ' staat er nog; pas die zelf aan.' : ' ging ook niet door.'));
  }
  /* Het lid staat aan de balie van zijn oude kamer: dan is dat de kamer. Wat RTG er
     nog voor in de plaats vroeg, vervalt; anders zegt een ander huis later alsnog ja. */
  function naIncheck(v) {
    const weg = aanvragen(v.id).filter(x => !annuleer(v.customerKey, x.id).error);
    if (weg.length) notify(v.customerKey, { icon: 'hotel', title: 'Uw reis', body: 'U bent ingecheckt bij ' + v.supplierName + '. Uw aanvraag voor ' + weg.map(naam).join(' en ') + ' is daarmee vervallen.', scope: 'orders' });
  }
  return { verblijfHerstel, verblijfVrij: (code, roomId, van, tot) => vrij(code, roomId, van, tot), naBesluit, naIncheck };
};
