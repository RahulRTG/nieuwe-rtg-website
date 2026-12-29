/* Luchthaven, deelbestand "vertraging": een vlucht schuift op, of loopt weer in.

   IN EEN TRANSACTIE, net als annuleren. Het bericht erna leest de orders in een eigen
   transactie, en op PostgreSQL gaat een gewone wijziging uit hetzelfde verzoek dan
   verloren.

   EEN KEER GETIKT IS EEN KEER OPGETELD. De minuten komen boven op wat er al stond, en
   ze liggen vast voordat het antwoord er is. Valt dat antwoord weg en tikt de leiding
   nog eens, dan herkent `vertraagIdem` die tik: er gaat niets bij, en wie nog geen
   bericht had, krijgt het dan. */
'use strict';

const V = require('./verbinding');
const { GESLOTEN } = require('./order-regels');
const { vertrek } = require('./reisinfo');
const ONTHOUD = 20;   // zoveel tikken per vlucht; een herhaling komt binnen een paar seconden

module.exports = ({ boardingPass, schoon, nu, publiek, vind, meld }) => ({
  async vluchtVertraag(actor, vid, minuten, reden, idem) {
    const m = Math.round(Number(minuten) || 0), sleutel = schoon(idem, 80);
    const uit = await boardingPass.metLuchthaven(l => {
      const v = boardingPass.toegang.vindVlucht(l, vid);
      if (!v) return { status: 404, error: 'Vlucht niet gevonden.' };
      const eerder = sleutel && (v.vertraagIdem || []).find(x => x.idem === sleutel);
      if (eerder) return eerder.minuten === m ? { ok: true, id: v.id, herhaald: true } : { status: 409, error: 'Deze herhaalsleutel hoort bij een andere vertraging.' };
      if (GESLOTEN.includes(v.status)) return { status: 409, error: 'Deze vlucht is al ' + v.status + '.' };
      /* Een aankomst die al vliegt landt later of eerder, maar vertrekt niet opnieuw. Van
         een aansluiting elders weten we dat niet: die kan nog aan de gate staan. */
      const was = v.vertraging || { minuten: 0 }, vliegt = v.soort === 'aankomst' && V.weg(V.stuk(v));
      /* Te veel doorgegeven, of ingelopen: met een min ervoor gaat er weer af. */
      if (Math.abs(m) < 5 || Math.abs(m) > 720 || was.minuten + m < 0) return { status: 400, error: 'Een vertraging is 5 tot 720 minuten. Eraf halen kan met een min ervoor, tot de geplande tijd.' };
      const minutenNu = was.minuten + m, lucht = vliegt ? (was.lucht || 0) + m : 0;
      v.vertraging = { gepland: was.gepland || vertrek(v).gepland, minuten: minutenNu, lucht, reden: schoon(reden, 120) || 'operationele redenen', door: actor || 'vluchtleiding', at: nu() };
      v.tijd = vertrek(v).nu;   // het echte moment, ook in de nacht dat de klok verspringt
      if (!minutenNu && !lucht) v.vertraging = null;
      if (sleutel) v.vertraagIdem = [...(v.vertraagIdem || []), { idem: sleutel, minuten: m }].slice(-ONTHOUD);
      return { ok: true, id: v.id };
    });
    return uit.error ? uit : Object.assign({ ok: true, gemeld: await meld(uit.id), vlucht: publiek(vind(uit.id)) }, uit.herhaald ? { herhaald: true } : {});
  }
});
