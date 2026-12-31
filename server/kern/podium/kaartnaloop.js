/* RTG Podium, deelbestand "kaartnaloop": EEN KAARTJE WAARVAN HET ANTWOORD OP DE BETALING WEGVIEL.

   Voor er geld beweegt staat de poging op het kanaal (`kaartPogingen`), met de sleutel van de
   betaling. Zegt RTG Pay ja, dan wordt zij een verkoop; zegt RTG Pay nee, dan gaat zij weg.
   Komt er geen antwoord, dan vraagt deze naloop het na bij het grootboek (`ontvangstStuur`):
     - het evenement staat nog: de koper krijgt zijn kaartje;
     - het gaat niet door, het is al uitgezonden, of hij had al een kaartje: het geld gaat terug
       langs de gewone weg van ./kaartterug.js.
   Zonder bewijs verandert er niets, en Mijn kaartjes zegt dat het nog niet zeker is.

   Krijgt de gedeelde ctx van kern/podium/index.js. */
'use strict';
const { blijvend } = require('../../db/blijvend');
const huisklok = require('../../lib/klok');
const RUST_MS = 120000; // zo lang kan de koper er zelf nog mee bezig zijn

module.exports = (ctx) => {
  const { save, nu, pay } = ctx, P = ctx.opslag;
  const pogingen = k => (k && k.kaartPogingen) || [];
  const zelfde = p => x => x.sleutel === p.sleutel && x.koper === p.koper; // twee kopers kunnen dezelfde sleutel sturen
  const bewijs = p => !!(pay.ontvangstStuur && pay.ontvangstStuur({ van: p.van, aanCodenaam: p.aan, centen: p.centen, idem: p.sleutel, soort: 'podium' }));
  const wis = (k, p) => { if (k && k.kaartPogingen) { k.kaartPogingen = k.kaartPogingen.filter(x => !zelfde(p)(x)); if (!k.kaartPogingen.length) delete k.kaartPogingen; } };

  const kanaal = kid => P.bak('podiumKanalen').find(k => k.id === kid);
  const begin = (kid, p) => blijvend(() => { const k = kanaal(kid); if (k && !pogingen(k).some(zelfde(p))) { k.kaartPogingen = pogingen(k).concat([p]); save(); } });
  const einde = (kid, p) => blijvend(() => { const k = kanaal(kid); if (pogingen(k).length) { wis(k, p); save(); } });

  const uitslag = v => ({ v, weg: v.stand === 'terug' || !!v.afgelast || !!v.laat });
  const eerder = (k, p) => { const v = (k.kaartVerkoop || []).find(zelfde(p)); return v ? uitslag(v) : null; };
  const lopend = (k, p) => pogingen(k).find(zelfde(p)) || p; // na een prijswijziging telt wat er is betaald

  /* Een betaalde poging wordt een verkoop, precies een keer: de verkoop draagt de sleutel. */
  async function boek(k, p) {
    const al = eerder(k, p);
    wis(k, p);
    if (al) { save(); return al; }
    const ev = p.ev && k.evenement && k.evenement.id === p.ev.id ? k.evenement : p.ev;
    const laat = ctx.evenement.heeftKaartje(k, p.koper, ev) ? 'U had al een kaartje.'
      : (ev && ev.uitgezonden && !k.live) || Date.parse(p.tot) < huisklok.nu() ? 'Uw betaling kwam binnen na de uitzending.' : null;
    k.verdiend = Math.round((k.verdiend || 0) + p.centen);
    if (!laat) (k.kaartjes = k.kaartjes || {})[p.koper] = p.tot;
    return ctx.evenement.verkocht(k, p.koper, p.centen, ev, p.tot, { sleutel: p.sleutel, laat });
  }

  /* Vraag na wat openstaat: van een kanaal, van een koper, of van iedereen. */
  async function vraagNa({ kanaalId, koper, meteen } = {}) {
    let n = 0;
    for (const { id } of P.kijk('podiumKanalen').filter(k => pogingen(k).length && (!kanaalId || k.id === kanaalId)))
      for (const p of pogingen(kanaal(id)).slice()) {
        if ((koper && p.koper !== koper) || (!meteen && huisklok.nu() - Date.parse(p.at) < RUST_MS)) continue;
        const k = kanaal(id);
        if (!pogingen(k).some(zelfde(p)) || !bewijs(p)) continue;
        await boek(k, p); n++;
      }
    return n;
  }

  const beeld = koper => P.kijk('podiumKanalen').flatMap(k => pogingen(k).filter(p => p.koper === koper).map(p => ({ id: p.sleutel, kanaal: k.naam,
    titel: p.ev ? p.ev.titel : k.naam, start: p.ev ? p.ev.start : null, tot: p.tot, centen: p.centen, at: p.at, stand: 'onzeker', kanTerug: false, kanWeg: false, annuleren: null,
    waarom: 'RTG Pay heeft uw betaling nog niet bevestigd. Is er afgeschreven, dan krijgt u vanzelf uw kaartje of uw geld terug.' })));

  return { begin, einde, eerder, lopend, bewijs, boek, vraagNa, beeld, nodig: () => P.kijk('podiumKanalen').some(k => pogingen(k).length) };
};
