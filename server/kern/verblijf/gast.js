/* Verblijf (deelmodule): de gastkant: een verblijf boeken (met
   overlapcontrole per kamer), de eigen verblijven en annuleren. Krijgt de
   gedeelde context een keer bij het opstarten vanuit kern/verblijf.js. */
module.exports = (ctx) => {
  const { db, save, crypto, schoon, findSupplier, notify, notifySupplier, sseToSupplier, sseToCustomer,
    id, nu, vandaag, isDatum, lijst, bak, nachtenTussen, ACTIEF, overlapt } = ctx;
  /* `vervangt` komt nooit van de client: het eigen oude verblijf telt dan niet
     als bezet (./vervang.js). */
  function boek(sess, codenaam, body, vervangt) {
    const s = findSupplier(body.supplierCode);
    if (!s || !Array.isArray(s.rooms)) return { status: 404, error: 'Dit adres heeft geen kamers.' };
    if (s.settings && s.settings.ordersOpen === false) return { status: 409, error: s.name + ' neemt op dit moment geen boekingen aan.' };
    const kamer = s.rooms.find(r => r.id === String(body.roomId || '') && r.available);
    if (!kamer) return { status: 404, error: 'Deze kamer is er niet (meer).' };
    const aankomst = String(body.aankomst || '');
    const vertrek = String(body.vertrek || '');
    if (!isDatum(aankomst) || aankomst < vandaag(s)) return { status: 400, error: 'Kies een aankomstdatum vanaf vandaag.' };
    if (!isDatum(vertrek) || vertrek <= aankomst) return { status: 400, error: 'De vertrekdatum moet na de aankomst liggen.' };
    const nachten = nachtenTussen(aankomst, vertrek);
    if (nachten > 60) return { status: 400, error: 'Boeken kan tot zestig nachten in een keer.' };
    const bezet = overlapt(s.code, kamer.id, aankomst, vertrek, vervangt);
    if (bezet) return { status: 409, error: kamer.name + ' is bezet in die periode; vrij vanaf ' + bezet.vertrek + '.' };
    const totaal = Math.round((Number(kamer.price) || 0) * nachten * 100) / 100;
    /* Op rekening van zijn bedrijf: alleen als hij daar zelf om vraagt (./zakelijk.js). */
    const zaak = ctx.zakelijk.vraag(sess, body, { leverancier: s.code, roomId: kamer.id, aankomst, vertrek, totaal, vervangt });
    if (zaak && (zaak.error || zaak.herhaald)) return zaak;
    const personen = Math.min(10, Math.max(1, parseInt(body.personen, 10) || 2));
    const v = {
      id: id(), ref: 'RTG-V-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
      supplierCode: s.code, supplierName: s.name,
      roomId: kamer.id, roomName: kamer.name,
      customerKey: sess.key, codenaam, tier: sess.tier, koperPas: sess.tier || null, // de pas bij het boeken: ../commercie/huisverkopen.js
      aankomst, vertrek, nachten, personen,
      prijsPerNacht: Number(kamer.price) || 0,
      totaal,
      notitie: schoon(body.notitie, 140) || '',
      status: 'aangevraagd', at: nu()
    };
    if (zaak) Object.assign(v, { zakelijk: zaak.kenmerk, status: zaak.kenmerk.status === 'wacht' ? 'wacht-akkoord' : 'aangevraagd' });
    const alle = bak(); alle.unshift(v);
    if (alle.length > 50000) alle.length = 50000;
    save();
    if (zaak) ctx.zakelijk.gemaakt(v);
    if (v.status === 'aangevraagd') meldAanvraag(v);
    return { ok: true, verblijf: v };
  }
  /* Tot het akkoord van zijn bedrijf weet het hotel van niets; daarna krijgt het deze aanvraag. */
  function meldAanvraag(v) {
    notifySupplier(v.supplierCode, { icon: 'hotel', title: 'Nieuwe verblijfsaanvraag', body: v.codenaam + ': ' + v.roomName + ', ' + v.aankomst + ' tot ' + v.vertrek + ' (' + v.nachten + ' nacht(en), ' + v.personen + 'p)' + (v.zakelijk ? '. Zakelijk: de logies gaan op factuur naar ' + v.zakelijk.orgNaam + '.' : '') });
    sseToSupplier(v.supplierCode, 'sync', { scope: 'receptie' });
  }
  ctx.meldAanvraag = meldAanvraag;

  /* WAAR DIT VERBLIJF IS. Een verblijfsrecord draagt de zaak (`supplierCode`,
     `supplierName`) maar niet de plaats -- die staat bij de zaak zelf. De
     reiswereld las al `v.plaats`, en dat veld bestond niet: hotelovernachtingen
     stonden daar dus zonder bestemming, en De Reis (kern/reizen.js) kon ze
     daardoor bij geen enkele reis plaatsen.

     Hier opgelost en niet in de laag erboven: welk huis waar staat, weet dit
     domein. Zou de reiswereld de zaken zelf opzoeken, dan is er een tweede plek
     die dat bepaalt (LAT-regel 4). En niet bij het boeken meegeschreven, want
     dan zou het bestaande verblijven niet helpen en zou dezelfde waarheid op
     twee plekken staan. Is de zaak verdwenen, dan blijft de plaats leeg -- en
     dan zegt De Reis dat hij het onderdeel niet kan plaatsen, in plaats van te
     raden. */
  function mijnVerblijven(key) {
    return lijst().filter(v => v.customerKey === key).slice(0, 25).map(rij => {
      // wat het hotel aan RTG betaalt, is niet van de gast
      const { verkoopcommissie, koperBesluit, koperPas, ...v } = rij;
      const s = findSupplier(v.supplierCode);
      return s && s.city ? Object.assign({}, v, { plaats: s.city }) : v;
    });
  }

  function annuleer(key, vid) {
    const v = lijst().find(x => x.id === vid && x.customerKey === key);
    if (!v) return { status: 404, error: 'Verblijf niet gevonden.' };
    if (v.status === 'geannuleerd') return { ok: true, herhaald: true, verblijf: v };
    const kendeHuis = v.status !== 'wacht-akkoord';
    if (kendeHuis && !['aangevraagd', 'bevestigd'].includes(v.status)) return { status: 409, error: 'Dit verblijf is al ' + v.status + '.' };
    if (v.aankomst <= vandaag() && v.status === 'bevestigd') return { status: 409, error: 'Op de aankomstdag zelf annuleren gaat via het hotel.' };
    v.status = 'geannuleerd';
    save();
    ctx.zakelijk.gestopt(v);
    if (kendeHuis) notifySupplier(v.supplierCode, { icon: 'hotel', title: 'Verblijf geannuleerd', body: v.codenaam + ': ' + v.roomName + ', ' + v.aankomst + ' tot ' + v.vertrek });
    sseToSupplier(v.supplierCode, 'sync', { scope: 'receptie' });
    return { ok: true, verblijf: v };
  }
  return { boek, mijnVerblijven, annuleer };
};
