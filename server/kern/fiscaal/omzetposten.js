/* DE OMZETPOSTEN VAN EEN ZAAK: elke verkoop precies een keer, met zijn eigen moment.

   Geld komt op vier plekken binnen: bestellingen, kassabonnen, ritten en boekingen, en
   soms staat dezelfde verkoop op twee daarvan. Hier staat welke rij de omzet draagt. De
   maandboekhouding (./maandomzet.js) hangt er btw aan, het beeld van de onderneming
   (../onderneming/omzetmaand.js) telt de euro's; zo kunnen die twee niet uiteenlopen.

   TWEE GEBEURTENISSEN PER BON, ELK OP ZIJN EIGEN MOMENT. De verkoop telt op `paidAt`. Een
   terugstorting is een APARTE gebeurtenis en telt negatief op `refundedAt`, vaak in een
   andere maand. Wie daar `paidAt` gebruikt, verandert een afgesloten maand met terugwerkende
   kracht (scripts/omzetproef.js). Zonder `refundedAt` is er geen datum voor een
   tegenboeking: een bestelling blijft dan staan, een rit of boeking telt niet mee.

   Tot 1 januari 2027 zette een annulering `paid` van een rit of boeking op false, en die
   rijen staan er nog. Daarom telt hier ook wat ooit
   betaald was en met een datum terugging; anders verdwijnt de verkoop uit de oude maand.

   EEN PRIJSVERSCHIL is een derde gebeurtenis: gaf de zaak een deel terug via de
   ledenprijsgarantie, dan daalt de omzet in de maand waarin zij dat betaalde. Wordt de
   verkoop later helemaal teruggestort, dan is dat deel al geteld en gaat alleen de rest af.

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

const { prijsverschillen } = require('../commercie/prijsverschil');

const ELDERS = new Set(['rtg', 'kamer', 'tafel']);

/* `post` maakt de rij: een gerecht houdt zijn eigen btw, een dienst zijn categorie. */
function* verschilposten(v, past, post) {
  for (const p of prijsverschillen(v)) {
    if (past(p.op)) yield { ...post(p), at: p.op, bedrag: -p.centen / 100 };
    if (v.refunded && v.refundedAt && past(v.refundedAt)) yield { ...post(p), at: v.refundedAt, bedrag: p.centen / 100 };
  }
}

const terug = v => !!(v.refunded && v.refundedAt);

function* omzetposten(s, { orders, kassabonnen, ritten, boekingen }, past) {
  for (const o of orders || []) {
    if (!o || o.supplierCode !== s.code || !o.paid) continue;
    const at = o.paidAt || o.at, regel = (item, teken, wanneer) =>
      ({ at: wanneer, item, bedrag: teken * (item.price || 0) * (item.qty || 1) });
    if (past(at)) for (const it of o.items || []) yield regel(it, 1, at);
    if (o.refunded && o.refundedAt && past(o.refundedAt)) for (const it of o.items || []) yield regel(it, -1, o.refundedAt);
    yield* verschilposten(o, past, p => ({ item: (o.items || []).find(it => it.id === p.itemId) || (o.items || [])[0] }));
  }
  for (const v of kassabonnen || []) {
    if (!v || v.omzetElders || ELDERS.has(v.method) || !past(v.at)) continue;
    if (v.items && v.items.length) for (const r of bonomzet(v)) yield { at: v.at, item: r.item, bedrag: r.bedrag };
    else yield { at: v.at, bedrag: v.total || 0 };
  }
  for (const r of ritten || []) {
    if (!r || r.supplierCode !== s.code || !(r.paid || terug(r)) || (r.refunded && !r.refundedAt)) continue;
    const cat = s.type === 'jet' ? 'jet' : 'vervoer';
    if (past(r.paidAt || r.at)) yield { at: r.paidAt || r.at, cat, bedrag: r.quote || 0 };
    if (!terug(r)) continue;
    /* Hield de vervoerder de afgesproken kosten, dan is dat deel nog omzet; gaf hij ook dat
       terug, dan gaat het eraf op die dag. */
    const k = r.ritKosten ? r.ritKosten.centen / 100 : 0;
    if (past(r.refundedAt)) yield { at: r.refundedAt, cat, bedrag: Math.round(((r.quote || 0) - k) * -100) / 100 };
    if (k && r.ritKosten.stand === 'terug' && past(r.ritKosten.klaarAt)) yield { at: r.ritKosten.klaarAt, cat, bedrag: -k };
  }
  for (const b of boekingen || []) {
    if (!b || b.supplierCode !== s.code || !(b.paid || terug(b)) || b.deur || (b.status === 'geweigerd' && !terug(b))) continue;
    if (b.refunded && !b.refundedAt) continue;
    if (past(b.paidAt || b.at)) yield { at: b.paidAt || b.at, cat: 'dienst', bedrag: b.price || 0 };
    if (b.refunded && past(b.refundedAt)) yield { at: b.refundedAt, cat: 'dienst', bedrag: -(b.price || 0) };
    yield* verschilposten(b, past, () => ({ cat: 'dienst' }));
  }
}

module.exports = { omzetposten };
