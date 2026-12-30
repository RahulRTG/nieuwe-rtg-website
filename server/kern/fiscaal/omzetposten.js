/* DE OMZETPOSTEN VAN EEN ZAAK: elke verkoop precies een keer, met zijn eigen moment.

   Geld komt op vier plekken binnen: bestellingen, kassabonnen, ritten en boekingen, en
   soms staat dezelfde verkoop op twee daarvan. Hier staat welke rij de omzet draagt. De
   maandboekhouding (./maandomzet.js) hangt er btw aan, het beeld van de onderneming
   (../onderneming/omzetmaand.js) telt de euro's; zo kunnen die twee niet uiteenlopen.

   TWEE GEBEURTENISSEN PER BON, ELK OP ZIJN EIGEN MOMENT. De verkoop telt op `paidAt`. Een
   terugstorting is een APARTE gebeurtenis en telt negatief op `refundedAt`, vaak in een
   andere maand. Wie daar `paidAt` gebruikt, verandert een afgesloten maand met terugwerkende
   kracht (scripts/omzetproef.js). Zonder `refundedAt` is er geen datum voor een
   tegenboeking: een bestelling blijft dan staan, een boeking telt niet mee.

   WAT NIET TELT, omdat de omzet al ergens anders staat (TAKEN.md 4.28):
   - bon `rtg`: hoort bij een bestelling;
   - bon `kamer` of `tafel`: uitstel, komt bij de check-out alsnog langs;
   - bon met `omzetElders`: het stuk van een tafelticket, de bestellingen zijn al geteld;
   - boeking met `deur`: een kaartje aan de deur, waarvan de kassabon de omzet draagt.

   `past(at)` kiest de periode voordat een bon in regels uiteenvalt. Een post is
   { at, bedrag } met `item` (de regel) of `cat` (rit, dienst); geen van beide is de
   gewone categorie van de zaak. */
'use strict';
const { bonomzet } = require('../kassa/bonregels');

const ELDERS = new Set(['rtg', 'kamer', 'tafel']);

function* omzetposten(s, { orders, kassabonnen, ritten, boekingen }, past) {
  for (const o of orders || []) {
    if (!o || o.supplierCode !== s.code || !o.paid) continue;
    const at = o.paidAt || o.at, regel = (item, teken, wanneer) =>
      ({ at: wanneer, item, bedrag: teken * (item.price || 0) * (item.qty || 1) });
    if (past(at)) for (const it of o.items || []) yield regel(it, 1, at);
    if (o.refunded && o.refundedAt && past(o.refundedAt)) for (const it of o.items || []) yield regel(it, -1, o.refundedAt);
  }
  for (const v of kassabonnen || []) {
    if (!v || v.omzetElders || ELDERS.has(v.method) || !past(v.at)) continue;
    if (v.items && v.items.length) for (const r of bonomzet(v)) yield { at: v.at, item: r.item, bedrag: r.bedrag };
    else yield { at: v.at, bedrag: v.total || 0 };
  }
  for (const r of ritten || []) {
    if (!r || r.supplierCode !== s.code || !r.paid || !past(r.paidAt || r.at)) continue;
    yield { at: r.paidAt || r.at, cat: s.type === 'jet' ? 'jet' : 'vervoer', bedrag: r.quote || 0 };
  }
  for (const b of boekingen || []) {
    if (!b || b.supplierCode !== s.code || !b.paid || b.deur || b.status === 'geweigerd') continue;
    if (b.refunded && !b.refundedAt) continue;
    if (past(b.paidAt || b.at)) yield { at: b.paidAt || b.at, cat: 'dienst', bedrag: b.price || 0 };
    if (b.refunded && past(b.refundedAt)) yield { at: b.refundedAt, cat: 'dienst', bedrag: -(b.price || 0) };
  }
}

module.exports = { omzetposten };
