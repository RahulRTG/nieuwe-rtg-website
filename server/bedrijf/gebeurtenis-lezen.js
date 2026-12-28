/* RTG Werk OS: DE DRIE VRAGEN AAN DE GEBEURTENISLAAG.

   ./gebeurtenis.js is de schrijfkant. Dit is de leeskant, en hij beantwoordt
   precies drie vragen -- niet meer, want alles daarbuiten zou een afleiding
   zijn die deze laag niet kan waarmaken:

     1. BESTOND HET?        uit `at` op de rij zelf; een gemeten gegeven.
     2. WAT WAS DE TOESTAND? de huidige waarde, met elke gebeurtenis van NA die
                             dag teruggedraaid.
     3. HOE IS HET DAAR GEKOMEN? het wijzigingspad, met actor en reden.

   Die derde is waar het om begonnen is. "Status vertraagd" is een feit; "op 12
   februari op vertraagd gezet door Lisa, omdat leverancier X drie dagen
   vertraging meldde" is een geschiedenis. Het eerste kun je uit de huidige
   toestand lezen, het tweede alleen hieruit.

   TERUG EN NIET VOORUIT. De reconstructie start bij de huidige waarde -- die is
   zeker -- en draait terug. Vooruit opbouwen vanaf niets zou eisen dat het log
   compleet is vanaf het ontstaan van het object, en dat is voor alles wat vóór
   deze laag is aangemaakt niet zo. Wie vooruit opbouwt zonder dat te weten,
   toont een lege organisatie als een feit.

   HET VANGNET, EN WAAROM HET HIER STAAT EN NIET OP EEN TIMER. Een
   gebeurtenislaag die elke schrijfplek moet aanroepen is bij de volgende
   schrijfplek al niet meer compleet, en dan LIEGT de reconstructie: een
   ontbrekende gebeurtenis leest als "er is niets veranderd". Daarom vergelijkt
   `meetOngemeten()` bij elke lezing de huidige velden met de laatst bekende
   stand.

   KIJKEN SCHRIJFT NIETS OP. Wat hier wordt gevonden, hoort bij dit ene antwoord. In
   het log komt het pas als iemand dat veld weer wijzigt (werkVeld in
   ./gebeurtenis-veld.js). Zou een lezer het zelf bewaren, dan botst hij met wie er
   intussen doorwerkt, en krijgt hij "laad opnieuw" in plaats van de geschiedenis.

   EEN WIJZIGING ZONDER GESCHIEDENIS IS VANAF DEZE LAAG EEN FOUT, en op de vier
   gemigreerde families wordt hij dus ook als FOUT gerapporteerd (`defect`) en
   niet als een gewone regel. Voor de rest van het Werk OS is hij een
   waarschuwing: die modules zijn nog niet omgezet, en dat is bekend.

   Wat het vangnet NIET doet is een tijdstip verzinnen. De oude waarde weten we
   (die stond in de stand), het moment niet. Elke reconstructie die over zo'n
   gat kijkt geeft `zeker: false` met de reden erbij. */
'use strict';

const { plat, standSleutel, buitenom } = require('./gebeurtenis');

const IDENTITEIT = new Set(['id', 'naam', 'titel']);

/* Welke velden als toestand tellen, AFGELEID uit de soort. Elke soort in
   kern/werkcommand/soorten.js draagt al een `zoek`-lijst: de velden waarop je
   hem vindt, en dat zijn zijn kenmerken. Daar gaan de identiteitsvelden af.
   Een eigen lijst hier zou de tweede waarheid zijn -- een nieuw veld in
   soorten.js zou dan stil buiten de gebeurtenislaag vallen. */
function volgVelden(so) {
  return (so && Array.isArray(so.zoek) ? so.zoek : []).filter(v => !IDENTITEIT.has(v));
}

/* ---- 3. HET PAD ---- */
function gebeurtenissenVan(w, objectType, objectId) {
  return (w.gebeurtenissen || [])
    .filter(g => g.objectType === objectType && String(g.objectId) === String(objectId))
    .slice()
    .sort((a, b) => String(a.occurredAt || '').localeCompare(String(b.occurredAt || '')));
}

/* Het wijzigingspad, oud naar nieuw: de bedrijfsgeschiedenis van dit object.
   Regels zonder tijdstip (door het vangnet gevonden) staan apart en niet
   tussen de gedateerde in -- ze een plek in de volgorde geven zou een moment
   suggereren dat wij niet kennen. */
function pad(w, objectType, objectId) {
  const alle = gebeurtenissenVan(w, objectType, objectId);
  const gedateerd = alle.filter(g => g.occurredAt && !g.ongemeten);
  const zonder = alle.filter(g => !g.occurredAt || g.ongemeten);
  return {
    pad: gedateerd.map(g => ({
      op: String(g.occurredAt).slice(0, 10), tijd: g.occurredAt,
      wat: g.eventType, van: g.van, naar: g.naar,
      door: g.actor, reden: g.reden, bron: g.bron })),
    ongedateerd: zonder.length,
    let: zonder.length
      ? zonder.length + ' wijziging(en) zijn buiten de gebeurtenislaag om gegaan; daarvan is de oude waarde bekend en het moment niet.'
      : null
  };
}

/* ---- 2. DE TOESTAND OP EEN DAG ---- */
function toestandOp(w, so, rij, datum) {
  const velden = volgVelden(so);
  const objectType = so.type, id = rij[so.sleutel || 'id'];
  const toestand = {};
  for (const v of velden) toestand[v] = plat(rij[v]) === undefined ? null : rij[v];

  const grens = datum + 'T23:59:59.999Z';
  const eigen = gebeurtenissenVan(w, objectType, id)
    .slice()
    .sort((a, b) => String(b.occurredAt || '9999').localeCompare(String(a.occurredAt || '9999')));

  // wat buitenom ging en nog door niemand is opgeschreven, telt net zo goed mee
  let onzeker = velden.filter(v => buitenom(w, objectType, id, v, plat(rij[v]))).length;
  for (const g of eigen) {
    if (g.ongemeten || !g.occurredAt) {             // telt alleen als het een veld is dat hier staat
      if (Object.keys(g.van || {}).some(v => velden.includes(v))) onzeker++;
      continue;
    }
    if (String(g.occurredAt) <= grens) continue;
    /* Terugdraaien: de `van` van een gebeurtenis is de toestand van ervoor.
       Alleen velden die deze laag volgt; een gebeurtenis als `project.gekoppeld`
       draagt geen veld en verandert de toestand dus niet. */
    for (const [veld, waarde] of Object.entries(g.van || {})) {
      if (velden.includes(veld)) toestand[veld] = waarde;
    }
  }

  /* ZEKER IS EEN BEWERING, en die rust op twee dingen: het log kent het ontstaan van dit
     object, en van elk gevolgd veld is een stand bekend. Dan staat elke wijziging erin. Een
     object van voor deze laag, een soort die nog niet is omgezet of een ingekort log mist er
     een: de waarde klopt dan meestal, maar te bewijzen is het niet. */
  const st = w.gebeurtenisStand || {};
  const gevolgd = eigen.some(g => g.eventType === objectType + '.aangemaakt')
    && velden.every(v => plat(rij[v]) === undefined || Object.hasOwn(st, standSleutel(objectType, id, v)));

  const bestond = !rij.at || String(rij.at) <= grens;
  return { toestand, bestond, onzeker, zeker: gevolgd && onzeker === 0,
    let: onzeker
      ? onzeker + ' wijziging(en) aan dit object zijn buiten de gebeurtenislaag om gegaan; '
        + 'wij weten niet wanneer ze plaatsvonden, dus deze toestand kan afwijken.'
      : gevolgd ? null : 'Dit object wordt niet vanaf zijn ontstaan gevolgd. Dit is de stand van nu, teruggerekend '
        + 'met de wijzigingen die wij kennen: meestal juist, niet te bewijzen.' };
}

/* ---- HET VANGNET ----

   De wijzigingen die er wel zijn en niet in het log staan, als dezelfde regels die een
   schrijver er later van maakt: zelfde id, zelfde oude waarde, geen tijdstip. Van een veld
   waarvan geen stand bekend is, valt niets te zeggen; dat levert dus geen regel op.

   ELK VELD MET EEN STAND TELT MEE, ook als je er niet op zoekt. De rollen van een lid en de
   opzegtermijn van een contract staan niet in `zoek`; keek het vangnet alleen daar, dan zei
   het "niets gemist" terwijl er buitenom een rol was veranderd. */
function meetOngemeten(w, soorten) {
  const regels = [], metStand = new Map();
  for (const s of Object.keys((w && w.gebeurtenisStand) || {})) {
    if (s.endsWith(' #')) continue;                 // de teller naast de stand
    const type = s.slice(0, s.indexOf(' '));
    if (!metStand.has(type)) metStand.set(type, new Set());
    metStand.get(type).add(s.slice(s.lastIndexOf(' ') + 1));
  }
  for (const so of (soorten || [])) {
    const b = w && w[so.veld], velden = metStand.get(so.type);
    if (!velden || !b || typeof b !== 'object') continue;
    for (const rij of Object.values(b)) {
      const id = rij && rij[so.sleutel || 'id'];
      if (!id) continue;
      for (const veld of velden) {
        const regel = buitenom(w, so.type, id, veld, plat(rij[veld]));
        if (regel) regels.push(regel);
      }
    }
  }
  return regels;
}

module.exports = { volgVelden, gebeurtenissenVan, pad, toestandOp, meetOngemeten };
