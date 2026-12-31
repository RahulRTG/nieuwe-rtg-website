/* Foundation OS, deel "gift-periodiek", de kant van de stichting (zie ./gift-periodiek.js
   voor de vier grendels).

   Het scherm beloofde "de stichting legt de overeenkomst vast", en er was geen plek waar dat
   kon. Hier staat het: een mens legt vast met een vindbaar kenmerk, of legt het voorstel weg
   met een reden, en in beide gevallen hoort de gever het. Antwoordt niemand binnen ZESTIG
   dagen, dan sluit het voorstel vanzelf; anders bleef de gever denken dat er iets liep.

   In geen enkel bericht staat een bedrag, en nergens staat dat iets aftrekbaar is: dat hangt
   aan de ANBI-stand en aan de overeenkomst, niet aan deze handeling. */
'use strict';
const klok = require('../../lib/klok');
const DAG = 86400000, SLUIT = 60;

module.exports = (ctx, { lijstVan, beeld, jaarVan }) => {
  const { schoon, audit, euro, save, meld = () => {} } = ctx;
  const nu = () => new Date(klok.nu()).toISOString();
  const vind = id => lijstVan().find(x => x.id === String(id || '')) || null;
  const zeg = (p, title, body) => meld(p.key, { icon: 'foundation', title, body, link: '/apps/foundation/geven.html' });
  const dagen = p => Math.floor((klok.nu() - Date.parse(p.at)) / DAG);

  const lijst = () => ({ ok: true, sluitNaDagen: SLUIT, plannen: lijstVan().slice(-500).reverse()
    .map(p => Object.assign(beeld(p), { gever: p.codenaam || 'account gewist', dagen: dagen(p) })) });

  function sluit(p, door, reden) {
    p.stand = 'gestopt'; p.gestoptOm = reden; p.gestoptDoor = door; p.gestoptAt = nu();
    if (ctx.giftMachtigingWeg) ctx.giftMachtigingWeg(p.id, door);
  }

  function vastleggen(b, wie) {
    b = b || {};
    const p = vind(b.id);
    if (!p) return { status: 404, error: 'Dit plan bestaat niet.' };
    if (p.stand === 'gestopt') return { status: 409, error: 'Dit plan is gestopt.' };
    const kenmerk = schoon(b.kenmerk, 60);
    if (!kenmerk) return { status: 400, error: 'Wat is het kenmerk van de overeenkomst? Zonder vindbaar stuk is er niets vastgelegd.' };
    const tot = schoon(b.tot, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tot) || !Number.isFinite(Date.parse(tot))) return { status: 400, error: 'Tot wanneer loopt de overeenkomst?' };
    const laatste = jaarVan(p.at) + p.jaren - 1;
    if (jaarVan(tot) < laatste) return { status: 400, error: 'De overeenkomst moet doorlopen tot en met ' + laatste + ': de gever stelde ' + p.jaren + ' jaar voor.' };
    if (p.stand === 'vastgelegd' && p.kenmerk === kenmerk && p.tot === tot) return { ok: true, al: true, plan: beeld(p) };
    const beter = p.stand === 'vastgelegd';
    Object.assign(p, { stand: 'vastgelegd', kenmerk, tot, door: schoon(wie, 60) || 'kantoor', vastgelegdAt: nu() });
    audit(p.door, beter ? 'giftplan.verbeterd' : 'giftplan.vastgelegd', p.id, kenmerk + ' tot ' + tot);
    save();
    zeg(p, beter ? 'Je overeenkomst is verbeterd' : 'Je overeenkomst is vastgelegd', 'De RTFoundation legde je meerjarige gift vast onder kenmerk ' + kenmerk +
      ', tot ' + tot + '. Er wordt niets automatisch afgeschreven. Elke termijn bevestig je zelf.');
    return { ok: true, plan: beeld(p) };
  }

  function giftplanAfwijzen(b, wie) {
    b = b || {};
    const p = vind(b.id);
    if (!p) return { status: 404, error: 'Dit plan bestaat niet.' };
    if (p.stand === 'gestopt' && p.gestoptDoor === 'stichting') return { ok: true, al: true, plan: beeld(p) };
    if (p.stand !== 'voorgesteld') return { status: 409, error: 'Alleen een voorstel kunt u weigeren. Een vastgelegde overeenkomst stopt de gever zelf.' };
    const reden = schoon(b.reden, 200);
    if (reden.length < 5) return { status: 400, error: 'Schrijf waarom. De gever leest dit.' };
    sluit(p, 'stichting', reden);
    audit(schoon(wie, 60) || 'kantoor', 'giftplan.geweigerd', p.id, reden);
    save();
    zeg(p, 'Je voorstel is niet vastgelegd', reden + ' Wat je al gaf, blijft een gewone gift. Je kunt altijd een nieuw voorstel doen.');
    return { ok: true, plan: beeld(p) };
  }

  /* De ronde (server/opzet/verloopronde.js). */
  function ronde() {
    let gedaan = 0;
    for (const p of lijstVan()) {
      if (p.stand === 'voorgesteld' && dagen(p) >= SLUIT) {
        sluit(p, 'ronde', 'De stichting heeft het voorstel niet binnen ' + SLUIT + ' dagen vastgelegd.');
        zeg(p, 'Je voorstel is gesloten', 'De RTFoundation heeft je voorstel niet op tijd vastgelegd. Er loopt geen overeenkomst. Je kunt een nieuw voorstel doen.');
      } else if (p.stand === 'vastgelegd' && p.tot < nu().slice(0, 10)) {
        sluit(p, 'looptijd', 'De looptijd is voorbij.');
        zeg(p, 'Je meerjarige gift is afgelopen', 'De overeenkomst met kenmerk ' + p.kenmerk + ' liep tot ' + p.tot + '. Je hoeft niets te doen.');
      } else continue;
      audit('ronde', 'giftplan.gesloten', p.id, p.gestoptDoor); gedaan++;
    }
    if (gedaan) save();
    return { gedaan };
  }

  /* Het account wordt gewist: het plan stopt en de persoon gaat eruit. Bedrag, kenmerk en
     betaalde termijnen blijven, want die staan in de boeken van de stichting. */
  function vergeet(codenaam) {
    const eigen = lijstVan().filter(p => codenaam && p.codenaam === codenaam);
    for (const p of eigen) {
      if (p.stand !== 'gestopt') sluit(p, 'gewist', null);
      Object.assign(p, { codenaam: null, key: null, idem: null, gestoptOm: null });
    }
    if (eigen.length) save();
    return eigen.length;
  }
  const uitvoer = codenaam => lijstVan().filter(p => p.codenaam === codenaam).map(p => ({ sinds: p.at, stand: p.stand, jaren: p.jaren,
    euroPerJaar: euro(p.centenPerJaar), kenmerk: p.kenmerk, tot: p.tot, betaald: p.betaald.map(x => ({ jaar: x.jaar, at: x.at })), gestoptOm: p.gestoptOm || null }));

  return { lijst, vastleggen, afwijzen: giftplanAfwijzen, ronde, vergeet, uitvoer };
};
