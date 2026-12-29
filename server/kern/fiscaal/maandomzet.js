/* De omzet van een maand per belastingcategorie en historisch tarief.
   Deze leesprojectie bewaakt betaalmomenten, terugstortingen, bundelbonnen en
   afronding per regel. Personeelskosten, kaartverplichtingen en rapporttekst
   blijven bij het maandrapport; dit bestand schrijft geen boekingen. */
'use strict';
const tarief = require('./tarief');
const { FIN_CAT } = require('./landen');
const { datumVan, inMaandVan } = require('../tijdzone');
/* Dezelfde afrondregel als de aangifte, altijd per regel. */
const { btwCenten } = require('../afgeleid');
const { bonomzet } = require('../kassa/bonregels');

module.exports = ({ regelbron }) => (s, landCode, maand, bronnen) => {
  /* DEZELFDE KALENDER ALS DE FACTUUR. Een betaalmoment staat in UTC, de factuur draagt
     de Nederlandse dag. Uit de UTC-tekst gesneden viel een bon van net na middernacht
     op de eerste nog in de vorige maand, terwijl de aangifte hem in de nieuwe telt.
     Het tarief volgt dezelfde dag; de klok verspringt op hele uren, dus een uur is
     een keer opzoeken genoeg. */
  const inMaand = inMaandVan(maand), dagen = new Map();
  const dagVan = iso => {
    const uur = String(iso || '').slice(0, 13);
    if (!dagen.has(uur)) dagen.set(uur, datumVan(iso) || '');
    return dagen.get(uur);
  };
  /* De categorie en het tarief komen uit ./tarief.js -- DEZELFDE routine als
     waarmee kern/facturatie/motor.js de bon van de klant opmaakt. Ze stonden
     hier los van elkaar en liepen uiteen zodra de zaak buiten Nederland zat;
     zie de kop daar. */
  const basisCat = tarief.basisCat(s, bronnen.caps);
  /* Omzet per belastingcategorie EN PER TARIEF. Bar-items zijn drank,
     keuken-items eten -- en het percentage komt van de dag van de transactie
     zelf, niet van vandaag.

     DAAROM IS DE POT-SLEUTEL CATEGORIE + TARIEF. Verandert een tarief
     halverwege de maand, dan hoort de omzet van voor en na die dag niet op
     een hoop: dat zou een van beide helften tegen het verkeerde percentage
     afdragen. Twee regels in het overzicht is dan het juiste antwoord, en het
     is ook hoe de btw-aangifte zijn potten maakt (kern/fiscaal/btwtelling.js
     telt per tarief, niet per categorie). Verandert er niets, dan is er per
     categorie precies een pot en ziet niemand verschil. */
  const potten = {};
  const catVan = (naam, regel) => tarief.catVanItem(s, naam, basisCat, regel);
  const tel = (cat, bedrag, datum) => {
    /* Een tegenboeking is een negatief bedrag en moet dezelfde btw-pot weer
       verlagen. Alleen nul en ongeldige invoer dragen niets bij. */
    if (!Number.isFinite(bedrag) || bedrag === 0) return;
    const t = regelbron.tariefOp(landCode, cat, dagVan(datum));
    const sleutel = cat + '@' + t;
    const p = potten[sleutel] || (potten[sleutel] = { cat, tarief: t, omzet: 0, btwC: 0 });
    p.omzet += bedrag;
    /* DE BTW WORDT HIER AFGEROND EN NIET STRAKS OVER DE SOM. `tel()` wordt per
       REGEL aangeroepen, net als de aangifte per factuurregel telt, dus met
       dezelfde afrondregel (kern/afgeleid.js) komen beide kanten op exact
       hetzelfde getal uit. Splitsen over de opgetelde omzet deed dat niet: bij
       9% liep de aangifte er een cent naast. */
    p.btwC += btwCenten(bedrag, t);
  };
  /* TWEE GEBEURTENISSEN PER BON, ELK IN ZIJN EIGEN MAAND.

     De verkoop telt in de maand waarin er betaald is. Een terugstorting is een
     APARTE economische gebeurtenis met een eigen datum en telt negatief in de
     maand waarin zij plaatsvond -- vaak een andere. `tel()` is daarvoor
     gemaakt: "een tegenboeking is een negatief bedrag en moet dezelfde btw-pot
     weer verlagen".

     Hier stond alleen de eerste lus, op `o.paid`, en /api/supplier/refund zette
     die vlag op false. De verkoop verdween dus uit zijn eigen maand in plaats
     van een tegenboeking te krijgen, en een afgesloten maand veranderde met
     terugwerkende kracht. Gemeten met scripts/omzetproef.js.

     LET OP WELKE DATUM WELKE LUS STUURT: de eerste leest `paidAt`, de tweede
     `refundedAt`. Wie in de tweede lus per ongeluk `paidAt` gebruikt, boekt de
     correctie terug de geschiedenis in en is precies weer waar we vandaan
     kwamen -- alleen minder zichtbaar. */
  for (const o of bronnen.orders) {
    if (o.supplierCode !== s.code || !o.paid) continue;
    if (inMaand(o.paidAt || o.at)) {
      for (const it of o.items || []) tel(catVan(it.name, it), (it.price || 0) * (it.qty || 1), o.paidAt || o.at);
    }
    /* De tegenboeking. Zonder `refundedAt` is er geen datum om hem aan op te
       hangen; dan telt hij niet mee en dat is eerlijker dan hem op de
       verkoopdatum te zetten. Oude bonnen van voor deze wijziging dragen geen
       refundedAt en staan bovendien al op `paid: false` -- die vallen dus
       hierboven al weg en worden niet dubbel gecorrigeerd. */
    if (o.refunded && o.refundedAt && inMaand(o.refundedAt)) {
      for (const it of o.items || []) tel(catVan(it.name, it), -((it.price || 0) * (it.qty || 1)), o.refundedAt);
    }
  }
  /* Vier soorten kassabonnen tellen hier niet mee, alle vier omdat hun omzet
     al ergens anders in deze telling staat (TAKEN.md 4.28): `rtg` hoort bij
     een bestelling hierboven; `kamer` en `tafel` zijn open rekeningen die pas
     bij de check-out binnenkomen; en `omzetElders` merkt een gebundelde bon
     waarvan de onderdelen al geteld zijn. Dat laatste is een merk en geen
     methode: de methode moet blijven zeggen hoe er echt betaald is. */
  for (const v of bronnen.kassabonnen) {
    /* `omzetElders` is het merk van een kassabon die alleen HET STUK is en
       niet de omzet: het tafelticket bundelt bonnen die hierboven al per
       bestelling zijn geteld. Zonder deze regel stond de maand van een zaak
       die tafels contant laat afrekenen twee keer zo hoog (TAKEN.md 4.28). */
    if (v.omzetElders || v.method === 'rtg' || v.method === 'kamer' || v.method === 'tafel' || !inMaand(v.at)) continue;
    if (v.items && v.items.length) for (const r of bonomzet(v)) tel(catVan(r.item.name, r.item), r.bedrag, v.at);
    else tel(basisCat, v.total || 0, v.at);
  }
  for (const r of bronnen.ritten) {
    if (r.supplierCode !== s.code || !r.paid || !inMaand(r.paidAt || r.at)) continue;
    tel(s.type === 'jet' ? 'jet' : 'vervoer', r.quote || 0, r.paidAt || r.at);
  }
  for (const b of bronnen.boekingen) {
    if (b.supplierCode !== s.code || !b.paid || b.status === 'geweigerd' || !inMaand(b.paidAt || b.at)) continue;
    tel('dienst', b.price || 0, b.paidAt || b.at);
  }
  return Object.values(potten)
    .map(p => {
      const omzet = Math.round(p.omzet * 100) / 100;
      const btwBedrag = p.btwC / 100;
      return { cat: p.cat, label: FIN_CAT[p.cat] || p.cat, omzet, tarief: p.tarief,
        grondslag: Math.round((omzet - btwBedrag) * 100) / 100, btw: btwBedrag };
    })
    .sort((a, b) => b.omzet - a.omzet);
};
