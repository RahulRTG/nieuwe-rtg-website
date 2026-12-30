/* Het oefenbedrijf: leerlingen runnen een verzonnen zaak, week voor week.

   Dit is een oefening en geen WorkOS. Er is geen zaakcode, geen klant, geen
   betaling en geen verband met een echte ondernemer; alles staat in de klas.

   1. GEEN KANS EN GEEN MODEL. Dezelfde keuzes geven altijd dezelfde week. Elke
      stap staat in de uitslag, zodat een leerling hem kan narekenen.
   2. HET NIEUWS IS VOORAF BEKEND. De leraar kiest het, en iedereen leest het
      voordat hij beslist. Niemand verliest door een verrassing.
   3. EERST ZELF REKENEN. Na een week geeft de server de losse bedragen; de winst
      rekent de leerling uit. Hoe vaak dat misging, bewaren wij niet.
   4. GEEN RANGLIJST. Er is nergens een vergelijking tussen bedrijven.

   Bedragen zijn hele centen. De getallen per soort zijn oefengetallen van RTG;
   alleen het btw-tarief komt uit de tabel van het huis. */
'use strict';
const { TARIEVEN, SOORTEN, NIEUWS, RECLAME, euro } = require('./oefenbedrijf-soorten');
const { groepVan } = require('./opdracht');

/* Een prijs die 10 procent hoger is dan gewoon, kost 15 procent van de klanten. */
const PRIJSGEVOEL = 1.5;
const MIN_WEKEN = 2, MAX_WEKEN = 12, MAX_AANTAL = 5000, MAX_UREN = 400;

const eigen = (o, k) => (typeof k === 'string' && k in o ? o[k] : null);
const heel = (n, min, max) => (Number.isInteger(n) && n >= min && n <= max ? n : null);
const getallen = (spel) => spel.getallen;

/* De spelregels zoals de leraar ze klaarzet. De getallen gaan MEE in het spel:
   verandert RTG een soort, dan verandert een lopende oefening niet. */
function maakSpel(ruw) {
  const s = eigen(SOORTEN, ruw.soort);
  if (!s) return { error: 'Kies een soort bedrijf.' };
  const weken = heel(ruw.weken, MIN_WEKEN, MAX_WEKEN);
  if (!weken) return { error: 'Kies ' + MIN_WEKEN + ' tot ' + MAX_WEKEN + ' weken.' };
  const start = ruw.startCenten == null ? s.startCenten : heel(ruw.startCenten, 50000, 1000000);
  if (!start) return { error: 'Het startgeld ligt tussen 500 en 10.000 euro.' };
  const nieuws = {};
  for (const [week, id] of Object.entries(ruw.nieuws && typeof ruw.nieuws === 'object' ? ruw.nieuws : {})) {
    if (!id) continue;
    if (!heel(Number(week), 1, weken) || !eigen(NIEUWS, id)) return { error: 'Dit nieuws hoort niet bij deze weken.' };
    nieuws[Number(week)] = id;
  }
  const { naam, over, startCenten, ...rest } = s;
  return { spel: { soort: ruw.soort, weken, open: weken, nieuws, getallen: Object.assign(rest, { btw: TARIEVEN[s.btw], startCenten: start }) } };
}

const nieuwBedrijf = (spel, naam, leden) => ({ naam, leden, kas: getallen(spel).startCenten, btwPot: 0, lening: 0,
  voorraad: { aantal: 0, waarde: 0 }, bekend: 100, weken: [], terugblik: '' });
const bedrijfVan = (o, sleutel) => (o.bedrijven || []).find(b => b.leden.includes(sleutel)) || null;
const ledenVoor = (o, sleutel) => groepVan(o, sleutel).slice();

/* Waar is dit bedrijf? 'rekenen' = de vorige week wacht op de eigen som. */
function stand(spel, b) {
  const vorige = b.weken[b.weken.length - 1];
  if (vorige && !vorige.nagerekend) return { fase: 'rekenen', week: vorige.week };
  if (b.weken.length >= spel.weken) return { fase: 'klaar', week: spel.weken };
  const week = b.weken.length + 1;
  if (week > spel.open) return { fase: 'wacht', week };
  return { fase: b.kas < minimaal(spel, week) ? 'geldop' : 'beslissen', week };
}
const nieuwsVan = (spel, week) => NIEUWS[spel.nieuws[week]] || {};
const inkoopPrijs = (spel, week) => Math.round(getallen(spel).inkoop * (nieuwsVan(spel, week).inkoop || 1));
/* Zoveel is er nodig om de deur een week open te doen: vaste kosten, vijf uur
   werk en een tiende van de gewone inkoop. */
const minimaal = (spel, week) => getallen(spel).vast + (nieuwsVan(spel, week).extra || 0) + 5 * getallen(spel).loon +
  Math.ceil(getallen(spel).klanten / 10) * inkoopPrijs(spel, week);

/* Een week spelen. Alles wordt aan het begin betaald; de opbrengst komt aan het
   eind. Dat is met opzet: daardoor voelt een leerling het verschil tussen winst
   en geld in kas. */
function speelWeek(spel, b, week, ruw) {
  const g = getallen(spel), n = nieuwsVan(spel, week), rec = eigen(RECLAME, ruw.reclame);
  const prijs = heel(ruw.prijs, 1, g.prijs * 5), inkoop = heel(ruw.inkoop, 0, MAX_AANTAL), uren = heel(ruw.uren, 0, MAX_UREN);
  if (prijs == null) return { error: 'Kies een prijs tussen 1 cent en ' + euro(g.prijs * 5) + '.' };
  if (inkoop == null) return { error: 'Koop een heel aantal in, van 0 tot ' + MAX_AANTAL + '.' };
  if (uren == null) return { error: 'Rooster een heel aantal uren in, van 0 tot ' + MAX_UREN + '.' };
  if (!rec) return { error: 'Kies of je reclame maakt.' };
  const kosten = { inkoop: inkoop * inkoopPrijs(spel, week), loon: uren * g.loon, vast: g.vast, reclame: rec.centen, extra: n.extra || 0 };
  const vooraf = Object.values(kosten).reduce((a, c) => a + c, 0);
  if (vooraf > b.kas) return { error: 'Dit kost ' + euro(vooraf) + ' en je hebt ' + euro(b.kas) + '. Koop minder in of rooster minder uren in.' };

  const door = { prijs: Math.max(0, 1 - PRIJSGEVOEL * (prijs / g.prijs - 1)), nieuws: n.klanten || 1, reclame: rec.klanten, bekend: b.bekend / 100 };
  const klanten = Math.round(g.klanten * door.prijs * door.nieuws * door.reclame * door.bekend);
  const gewerkt = Math.max(0, uren - (n.urenWeg || 0)), kunnen = gewerkt * g.perUur;
  const ligt = b.voorraad.aantal + inkoop, ligtWaarde = b.voorraad.waarde + kosten.inkoop;
  const verkocht = Math.min(klanten, kunnen, ligt), gemist = klanten - verkocht;
  const ontvangen = verkocht * prijs, omzet = Math.round(ontvangen * 100 / (100 + g.btw)), btw = ontvangen - omzet;
  const gebruikt = ligt ? Math.round(ligtWaarde * verkocht / ligt) : 0;
  const over = ligt - verkocht, overWaarde = ligtWaarde - gebruikt, weg = g.bederft ? overWaarde : 0;
  const bekend = klanten ? Math.min(120, Math.max(80, b.bekend + (gemist === 0 ? 5 : gemist > klanten / 10 ? -10 : 0))) : b.bekend;
  const winst = omzet - gebruikt - weg - kosten.loon - kosten.vast - kosten.reclame - kosten.extra;
  const uitslag = { klanten, kunnen, gewerkt, ligt, verkocht, gemist, over, ontvangen, omzet, btw, gebruikt, weg,
    loon: kosten.loon, vast: kosten.vast, reclame: kosten.reclame, extra: kosten.extra, inkoop: kosten.inkoop, vooraf, winst,
    rem: gemist === 0 ? null : kunnen <= ligt ? 'uren' : 'voorraad', bekendVoor: b.bekend, bekendNa: bekend };
  b.kas += omzet - vooraf; b.btwPot += btw; b.bekend = bekend;
  b.voorraad = g.bederft ? { aantal: 0, waarde: 0 } : { aantal: over, waarde: overWaarde };
  b.weken.push({ week, keuze: { prijs, inkoop, uren, reclame: ruw.reclame }, waarom: ruw.waarom, uitslag, kasNa: b.kas, nagerekend: false });
  return { ok: true };
}

/* Geld bijlenen kan alleen als het bedrijf anders stilstaat, en dan genoeg om
   verder te kunnen. Een tweede tik vindt een bedrijf dat weer open kan. */
function leenBij(spel, b, centen) {
  const s = stand(spel, b);
  if (s.fase !== 'geldop') return { error: 'Dit bedrijf heeft nog genoeg geld om verder te gaan.', status: 409 };
  if (!heel(centen, 1, 1000000)) return { error: 'Leen tot 10.000 euro.', status: 400 };
  const nodig = minimaal(spel, s.week) - b.kas;
  if (centen < nodig) return { error: 'Er is minstens ' + euro(nodig) + ' nodig om de deur weer open te doen.', status: 400 };
  b.kas += centen; b.lening += centen;
  return { ok: true };
}

module.exports = { MIN_WEKEN, MAX_WEKEN, maakSpel, nieuwBedrijf, bedrijfVan, ledenVoor, stand, speelWeek, leenBij, minimaal, inkoopPrijs };
