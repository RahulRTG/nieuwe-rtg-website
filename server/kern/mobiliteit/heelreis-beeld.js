/* DE HELE REIS (deelmodule): wat het lid ervan ziet. Per onderdeel of het vast
   ligt, wat het kost, en of het nog bij de vlucht past.

   ALLES WORDT GELEZEN WAAR HET WOONT. De vlucht, de rit en het kaartje kunnen na
   het boeken veranderen; daarom komen stand en bedrag uit de order, de opdracht en
   het kaartje zelf, en niet uit de bewaarde reis. Een geannuleerde rit kost wat het
   annuleren kostte, ook als RTG hem annuleerde en er een nieuwe voor kwam; van een
   kaartje gaat af wat er is terugbetaald. `bron` wijst naar die boeking bij de
   eigenaar. Is ze er niet meer, dan blijft de verwijzing staan met `beschikbaar:
   false`, en zeggen we niet dat iets vastligt of betaald is.

   EEN GEANNULEERDE VLUCHT MET VERVOER DAT NOG STAAT blijft in beeld (`vervoer-open`),
   tot het lid ook dat afrondt. Anders wacht er een chauffeur op iemand die niet reist.

   EEN TOTAAL STAAT HIER NIET: dat maakt het reisoverzicht, over alles wat bij de
   reis hoort. */
'use strict';

const { merk } = require('./heelreis-plan');
const { wissel, RIT, VERZETBAAR, VOORBIJ } = require('./heelreis-besluit');

module.exports = (ctx) => {
  const { opdrachtMet, kaartMet, kaartStand, klok, lucht, opslag, heelOordeel, heelMensen } = ctx;

  const bron = (soort, ref, er) => (ref ? { soort, id: ref, beschikbaar: !!er } : null);
  /* Wat het lid onderweg zelf betaalt, is geen boeking: daar wijst de bron naar het tarief
     van het plan. Of dat er nog is, kijken we hier niet na. */
  const tarief = t => { const [soort, ...id] = String(t || '').split(':'); return id.length ? { soort, id: id.join(':'), beschikbaar: null } : null; };
  function rit(uit, d) {
    const o = opdrachtMet(d.ref), a = (o && o.annulering) || { gratisTotMin: 5, kostenDeel: 0 };
    Object.assign(uit, (o && RIT[o.status]) || { stand: 'onbekend', signaal: 'let-op' });
    if (o) { uit.prijs = o.status === 'geannuleerd' ? o.annuleerKosten || 0 : o.prijs; uit.betaald = o.status === 'afgerekend' ? o.prijs : 0; }
    uit.bron = bron('vervoersopdracht', d.ref, o); uit.code = (o && o.vervoerder) || null;
    uit.wie = uit.code || 'De chauffeur die de rit aanneemt';
    uit.betaling = 'U betaalt na de rit.';
    uit.terug = 'Annuleren is kosteloos tot ' + a.gratisTotMin + ' minuten nadat een chauffeur aanneemt' + (a.kostenDeel ? ', daarna ' + Math.round(a.kostenDeel * 100) + '% van de prijs.' : '.');
    return o;
  }
  function kaartje(uit, d) {
    const k = kaartMet(d.ref), stand = k ? kaartStand(k).stand : null, terug = (k && k.terugbetaald && k.terugbetaald.centen) || 0;
    Object.assign(uit, { stand: k ? 'kaartje ' + stand.replace(/-/g, ' ') : 'onbekend', signaal: k && !['terugbetaald', 'verlopen'].includes(stand) ? 'vast' : 'let-op',
      bron: bron('vervoerbewijs', d.ref, k), code: (k && k.vervoerder) || null, wie: (k && k.vervoerderNaam) || d.vervoerder, betaald: null,
      betaling: k ? 'Betaald uit uw RTG-wallet.' : 'Betaling onbekend: het kaartje is niet beschikbaar.', terug: 'De vervoerder beslist of u geld terugkrijgt.' });
    if (k) uit.prijs = uit.betaald = k.prijs - terug;
  }
  /* Wat het kostte om een rit te annuleren die RTG verzette of niet meer nodig was. De
     rit zelf staat er niet meer bij, dat bedrag wel. */
  const losgeld = (r, actief) => r.onderdelen.filter(d => d.soort === 'taxi').flatMap(d => (d.eerder || []).concat(actief && d.stand === 'los' && d.ref ? [d.ref] : []).map(ref => [d, opdrachtMet(ref)]))
    .filter(([, o]) => o && o.annuleerKosten > 0).map(([d, o]) => ({ id: d.id + '-' + o.ref, soort: 'taxi', kant: null, titel: 'Geannuleerde rit', van: d.van, naar: d.naar, vertrekAt: o.vertrekWens || null, prijs: o.annuleerKosten, betaald: 0, bron: bron('vervoersopdracht', o.ref, o), code: o.vervoerder || null,
      stand: 'geannuleerd, dit kostte het', signaal: 'vast', vast: true, wie: o.vervoerder || null, betaling: 'De chauffeur had deze rit al aangenomen.', terug: null, past: true, uitleg: null, bijwerken: false, wissel: null }));
  /* `v` is de vlucht zoals hij nu is; `oordeel` zegt wat er met een onderdeel moet.
     `weg`: het lid heeft zijn vlucht geannuleerd. */
  function deelBeeld(d, v, order, oordeel, was, weg) {
    const uit = { id: d.id, soort: d.soort, kant: d.kant || null, titel: d.titel, van: d.van || null, naar: d.naar || null, vertrekAt: d.vertrekAt || null, prijs: d.prijs ?? null, betaald: 0, bron: null, code: null };
    let o = null;
    if (d.soort === 'taxi') o = rit(uit, d);
    else if (d.soort === 'kaartje') kaartje(uit, d);
    else if (d.soort === 'zelf') Object.assign(uit, { stand: d.doe || 'zelf', signaal: 'vast', bron: tarief(d.bron) }, d.doe ? { betaling: 'U betaalt onderweg.' } : {});
    else Object.assign(uit, { bron: bron('vluchtorder', d.ref, order) }, order && order.status === 'actief' ? { stand: 'staat in RTG', signaal: 'vast' } : { stand: order ? order.status : 'onbekend', signaal: 'let-op' },
      order && order.vlucht ? { titel: order.vlucht.nummer + ' naar ' + order.vlucht.bestemming, prijs: order.totaal ?? null } : {});
    uit.vast = uit.signaal === 'vast';
    const b = (v || weg) && d.kant && !(o && VOORBIJ.includes(o.status)) ? oordeel(d) : null, gaat = !b || b.doe === 'blijft';
    /* Lopen of zelf inchecken schuift vanzelf mee; daar hoeft niemand iets voor te doen. */
    if (d.soort === 'zelf' && b && b.doe === 'schuif') Object.assign(uit, { vertrekAt: b.at, past: true });
    else Object.assign(uit, { past: gaat, uitleg: gaat ? null : b.uitleg || 'Dit staat nog op de oude tijd.' });
    /* Alleen wat RTG zelf kan verzetten of annuleren, vraagt om een akkoord. */
    uit.bijwerken = !uit.past && !!o && VERZETBAAR.includes(o.status) && ['schuif', 'weg'].includes(b.doe);
    const w = v && String(d.kant || '').startsWith('over') ? wissel(d, v, was(d)) : null;
    uit.wissel = w ? merk(w) : d.wissel || null;
    return uit;
  }
  function heelBeeld(r, orders) {
    const d = r.onderdelen.find(x => x.soort === 'vlucht'), o = orders.find(x => x.id === d.ref), actief = r.status === 'geboekt';
    const v = o && o.vlucht && o.status === 'actief' ? lucht().vluchtTijden(o.vlucht.id) : null;
    const was = x => lucht().vluchtTijden(x.bijVlucht || r.vluchtId), oordeel = heelOordeel(r, v, heelMensen(o) || r.aantal);
    const weg = actief && !!o && o.status === 'geannuleerd';
    const delen = r.onderdelen.filter(x => !(actief && x.stand === 'los')).map(x => deelBeeld(x, v, o, oordeel, was, weg)), pastNiet = actief && delen.some(x => x.bijwerken);
    /* Verviel een overstap en is hij nu terug, dan hoort het kaartje van toen niet meer
       bij de reis, maar het lid heeft het nog. */
    const nog = x => { const k = kaartMet(x.ref), w = v && String(x.kant).startsWith('over') && wissel(x, v, was(x)); return k && w && !['terugbetaald', 'verlopen'].includes(kaartStand(k).stand) ? merk(w) : null; };
    const kaartjesNog = r.onderdelen.filter(x => x.soort === 'kaartje' && x.stand === 'los').map(nog).filter(Boolean);
    return { id: r.id, status: weg && pastNiet ? 'vervoer-open' : r.status, orderId: d.ref || null, kaartjesNog, vlucht: o && o.vlucht ? { nummer: o.vlucht.nummer, bestemming: o.vlucht.bestemming } : null,
      titel: d.titel, aantal: heelMensen(o) || r.aantal, onderdelen: delen.concat(losgeld(r, actief)),
      rond: actief && delen.every(x => x.vast && x.past), pastNiet,
      uitleg: r.status === 'herstel' || r.status === 'bezig' ? 'Deze boeking is niet afgerond. Rond hem af, dan laten we los wat er al lag.'
        : weg && pastNiet ? 'U annuleerde deze vlucht, maar uw vervoer staat er nog. Werk het bij; u ziet eerst wat dat kost.'
        : delen.some(x => x.signaal === 'wacht') ? 'Nog niet alles is bevestigd. Een rit is pas zeker als een chauffeur hem aanneemt.' : '' };
  }
  /* Een reis hoort bij zijn order: staat die in de lijst, dan de reis ook. Een
     boeking die bleef hangen staat er altijd, want die moet het lid nog afronden. En
     een reis die nog komt ook: is zijn order weg, dan hoort het lid dat te zien. */
  async function heelMijn(session) {
    const orders = (await lucht().mijnOrders(session.key, true)).orders;
    const ref = r => r.onderdelen.find(d => d.soort === 'vlucht').ref;
    return { ok: true, reizen: opslag.lees('mobHeleReizen').filter(r => r.key === session.key && (['bezig', 'herstel'].includes(r.status) ||
      (r.status === 'geboekt' && (Date.parse(r.vertrekAt) > klok() || orders.some(o => o.id === ref(r)))))).map(r => heelBeeld(r, orders)) };
  }
  return { heelMijn };
};
