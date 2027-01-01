/* Foundation OS: EEN KOOP WAARVAN HET ANTWOORD OP DE BETALING WEGVIEL (zie ./winkel.js).

   Een bestelling bestaat pas als er is betaald. Viel het antwoord van RTG Pay weg, dan was er
   dus geld afgeschreven zonder dat er iets stond. Daarom staat de poging er voor de betaling
   (`winkelpogingen`), tot RTG Pay ja of nee zegt. Blijkt zij later betaald (`ontvangstPartner`),
   dan wordt zij alsnog de bestelling; is het artikel intussen op, of wist de koper zijn account,
   dan gaat het geld terug langs de gewone weg van ./winkel-orders.js. Precies een keer: de
   bestelling draagt de sleutel van de betaling. */
'use strict';
const { blijvend } = require('../../db/blijvend');
const klok = require('../../lib/klok');
const RUST_MS = 120000; // zo lang kan de koper er zelf nog mee bezig zijn

module.exports = (ctx, { A, B, orders }) => {
  const { rid, S, audit, euro, save } = ctx;
  const nu = () => new Date(klok.nu()).toISOString();
  const lijst = () => S().winkelpogingen || [];
  const zelfde = (codenaam, idem) => x => x.codenaam === codenaam && x.idem === idem;
  const vind = (codenaam, idem) => lijst().find(zelfde(codenaam, idem)) || null;
  const bewijs = p => !!(p && ctx.pay && ctx.pay.ontvangstPartner && ctx.pay.ontvangstPartner({ codenaam: p.codenaam, supplierCode: p.ontvanger, centen: p.centen, idem: p.idem }));
  const wis = p => { S().winkelpogingen = lijst().filter(x => !zelfde(p.codenaam, p.idem)(x)); };

  const begin = p => blijvend(() => { if (!vind(p.codenaam, p.idem)) { S().winkelpogingen = lijst().concat([{ ...p, at: nu() }]); save(); } });
  const einde = p => blijvend(() => { if (vind(p.codenaam, p.idem)) { wis(p); save(); } });

  /* Er is betaald: de bestelling, of het geld terug (`geldTerug`, of als het op is). */
  async function boek(p, geldTerug) {
    const al = B().find(zelfde(p.codenaam, p.idem));
    if (al) { wis(p); save(); return al; }
    const a = A().find(x => x.id === p.artikelId), op = !a || a.voorraad < p.aantal;
    if (!op) a.voorraad -= p.aantal;
    const o = { id: rid(), codenaam: p.codenaam, key: p.key, idem: p.idem, ontvanger: p.ontvanger, artikelId: p.artikelId, naam: p.naam,
      aantal: p.aantal, centen: p.centen, stand: 'klaar', at: nu(), bron: null, ...(op ? { op: true } : {}) };
    B().push(o); wis(p);
    audit(p.codenaam, 'winkel.koop', o.id, p.naam + ' x' + p.aantal + ', ' + euro(p.centen));
    save();
    if (op || geldTerug) await orders.geefTerug(o);
    return o;
  }

  /* De koop zelf: de poging, de betaling, de bestelling. */
  async function reken(nieuw) {
    begin(nieuw);
    let r = null;
    try {
      r = await ctx.pay.partnerIn({ supplierCode: nieuw.ontvanger, codenaam: nieuw.codenaam, centen: nieuw.centen,
        oms: 'RTFoundation winkel -- ' + nieuw.naam, soort: 'winkel', idem: nieuw.idem });
    } catch (e) { r = null; }
    const p = vind(nieuw.codenaam, nieuw.idem) || nieuw;
    if ((!r || r.error) && !bewijs(p)) {
      if (!r || r.status >= 500) return { status: 503, error: 'De betaling kon niet worden bevestigd. Probeer het opnieuw; je betaalt nooit dubbel. Bij je aankopen zie je de stand.' };
      einde(p);
      return r;
    }
    const al = B().some(zelfde(p.codenaam, p.idem)), o = await boek(p); // `al`: de tweede tik van dezelfde koop
    return o.op ? { status: 409, error: 'Dit artikel is net uitverkocht. Je geld gaat terug.' } : { o, al, kosten: (r && r.kosten) || 0 };
  }

  async function een(p, nuMeteen) {
    if ((!nuMeteen && klok.nu() - Date.parse(p.at) < RUST_MS) || !bewijs(p) || !vind(p.codenaam, p.idem)) return 0;
    const o = await boek(p, nuMeteen);
    if (o.stand === 'klaar' && !o.op) orders.zeg(o, 'Je aankoop is gelukt', o.naam + ': RTG Pay heeft je betaling bevestigd. De stichting legt het klaar.');
    return 1;
  }
  // een uitverkocht artikel waarvan het geld nog terug moet
  const nogTerug = () => B().filter(o => o.op && o.stand === 'klaar');
  async function ronde() {
    let n = 0;
    for (const p of lijst().slice()) n += await een(p);
    for (const o of nogTerug()) if ((await orders.geefTerug(o)).ok) n++;
    return n;
  }
  async function vertrek(codenaam) { for (const p of lijst().filter(x => codenaam && x.codenaam === codenaam)) await een(p, true); }

  // wat hij hoort voor hij zijn account wist (opzet/geldbijwissen.js)
  const onzeker = codenaam => lijst().filter(p => codenaam && p.codenaam === codenaam && !bewijs(p)).map(p => ({ wat: p.naam + ' uit de winkel van de Foundation' }));
  const beeld = codenaam => lijst().filter(p => p.codenaam === codenaam).map(p => ({ id: p.idem, artikel: p.naam, aantal: p.aantal, euro: euro(p.centen), stand: 'onzeker', at: p.at,
    afhalen: null, magAnnuleren: false, reden: 'RTG Pay heeft je betaling nog niet bevestigd. Is er afgeschreven, dan komt je bestelling hier vanzelf te staan of krijg je je geld terug.' }));
  function vergeet(codenaam) { if (lijst().some(p => p.codenaam === codenaam)) { S().winkelpogingen = lijst().filter(p => p.codenaam !== codenaam); save(); } }

  return { vind, bewijs, reken, boek, ronde, vertrek, onzeker, vergeet, beeld, nodig: () => lijst().length > 0 || nogTerug().length > 0 };
};
