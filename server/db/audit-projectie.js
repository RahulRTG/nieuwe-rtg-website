'use strict';
// Een projectie bezit de bytes van haar SQLite-snapshot, nooit een latere query.
// Gesloten pagina's delen onveranderlijke, gecomprimeerde bytes. Alleen de korte
// staart groeit; hoogstens vier pagina's blijven tegelijk als objecten in RAM.
const { deflateRawSync, inflateRawSync } = require('node:zlib');
const { createHash } = require('node:crypto');
const OMVANG = 128, CACHE = 4;
/* DE AFLEIDING PER RIJ, EEN KEER PER PAGINA (lijst[AFGELEID]).

   Een eigenaar die over iedere rij iets uitrekent -- de zegelketen van het
   API-spoor rekent per rij een sha256 na -- las daarvoor het hele venster door
   de lijstproxy: 39 gesloten pagina's opnieuw uitpakken en 5000 rijen door de
   alleen-lezen wikkel, bij iedere vraag. Gemeten in de storm van 16 december
   2026: 946 ms in 150 s onder /api/command/apispoor, 33 tot 63 ms per keer op
   de lus, terwijl er tussen twee vragen een paar honderd rijen bij kwamen.

   WAAR HET ONTHOUDEN OP RUST: TWEE INVARIANTEN, EN BEIDE WONEN IN DIT BESTAND.
   1. De tekst van een pagina verandert nooit. volgende() bouwt nieuwe
      pagina-objecten en schrijft niet in een oude: een toevoeging, een
      herschrijving of vervanging (nieuw epoch, alles vanaf null) en een
      voorlopig beeld in een bundel zijn dus ANDERE pagina-objecten. Retentie
      verandert geen byte; zij verschuift `begin`. Dat wordt hier niet
      GELOOFD maar bij iedere vraag nagerekend: naast een uitkomst staat de
      sha256 van de inhoud waar zij uit komt, en zij telt alleen zolang de
      pagina nu dezelfde afdruk geeft. De oude controle las de bytes iedere
      keer; een pagina die in het geheugen beschadigd of vervangen is, valt zo
      nog steeds bij de eerstvolgende vraag op. De afdruk kost ongeveer 0,3 ms
      per vraag bij 5000 regels (gemeten op 17 december 2026).
   2. De rij die de lijst uitdeelt, komt uit de tekst van haar EIGEN pagina.
      Dat was niet zo. De identiteitskaart (`refs`, op rijnummer) werd langs de
      hele staartlijn gedeeld, terwijl twee beelden op hetzelfde vastgelegde
      beeld onder hetzelfde nummer een andere regel kunnen dragen: de
      voorlopige regel van een bundel die mislukt of wordt ingehaald, en daarna
      de regel die werkelijk is vastgelegd. Wie het voorbeeld had gelezen,
      kreeg daarna de regel die nooit is vastgelegd. volgende() geeft een
      staart die rijen erbij krijgt daarom een eigen kopie van de kaart. Een
      kaart wordt zo alleen gedeeld door pagina's met dezelfde tekst per nummer.
      Wat VOOR de toevoeging is uitgedeeld, blijft in beide beelden dezelfde
      rij; wat daarna voor het eerst gelezen wordt, hoort bij dat ene beeld.
   Samen: wat uit de tekst van een pagina is afgeleid, geldt voor de rijen die
   een lezer van die pagina krijgt, zolang het pagina-object leeft. Sneuvelt
   een van de twee, dan keurt een onthouden ketencontrole iets anders goed dan
   de lezer ziet (test/sqlite-audit-snapshot en sqlite-audit-rijen).

   HET GEHEUGEN BLIJFT BINNEN. De uitkomsten hangen aan `bereken` zelf en
   daaronder aan het pagina-object (WeakMap in WeakMap): wie de functie niet
   in handen heeft, kan ze lezen noch vervangen, en een pagina-object gaat deze
   module niet uit. `bereken` krijgt een VERSE rij uit de tekst, niet de
   gedeelde leeskopie, en verder niets. Gooit hij, dan is van die pagina niets
   onthouden.

   `hoogstens` begrenst hoeveel nog onbekende pagina's een aanroep uitrekent;
   is dat op, dan komt er null terug en blijft het gedane werk onthouden. Zo
   kan een eigenaar een koud venster in stappen voorrekenen, met de lus ertussen
   vrij. Zonder die grens rekent een aanroep alles uit en komt de rij terug. */
const AFGELEID = Symbol.for('rtg.audit.afgeleid');

module.exports = () => {
  const gelezen = new Map(), afleidingen = new WeakMap();
  const vers = pagina => pagina.bytes ? JSON.parse(inflateRawSync(pagina.bytes).toString('utf8'))
    : pagina.tekst.map(t => JSON.parse(t));
  // JSON-tekst kent geen kale regelovergang: de naad tussen twee rijen is eenduidig.
  const afdruk = pagina => createHash('sha256').update(pagina.bytes || pagina.tekst.join('\n')).digest('base64');
  function waarden(pagina) {
    let lijst = gelezen.get(pagina);
    if (lijst) gelezen.delete(pagina);
    else {
      // Een nog vastgehouden rij behoudt haar identiteit, ook na cacheverdringing.
      lijst = vers(pagina).map((v, i) => {
        if (!v || typeof v !== 'object') return v;
        const nr = pagina.nummers[i], oud = pagina.refs.get(nr)?.deref();
        if (oud) return oud;
        pagina.refs.set(nr, new WeakRef(v)); return v;
      });
    }
    gelezen.set(pagina, lijst);
    if (gelezen.size > CACHE) gelezen.delete(gelezen.keys().next().value);
    return lijst;
  }
  function pagina(rijen, dicht) {
    const tekst = rijen.map(r => r.tekst);
    let inhoud = { tekst };
    if (dicht) {
      const geperst = deflateRawSync('[' + tekst.join(',') + ']');
      // zlib kan een kleine view op een grote werkbuffer teruggeven. De
      // snapshot bewaart alleen de inhoud, niet die ongebruikte capaciteit.
      const bytes = Buffer.alloc(geperst.length);
      geperst.copy(bytes);
      inhoud = { bytes };
    }
    return { nummers: rijen.map(r => r.nr), refs: rijen.find(r => r.refs)?.refs || new Map(), ...inhoud };
  }
  function volgende(oud, nieuw, minimum) {
    if (minimum === null) { oud = null; nieuw = []; }
    if (!oud) gelezen.clear();
    const paginas = (oud?.paginas || []).filter(p => p.nummers.at(-1) >= minimum);
    const staart = oud?.staart;
    // Een korte staart kan door retentie nooit vol raken. Deel dan niet eeuwig
    // haar oude Mapkeys/WeakRef-cellen; oude snapshots behouden hun eigen kaart.
    // Komen er rijen bij, dan krijgt de nieuwe staart een eigen kopie: zie
    // invariant 2 bovenaan. Zonder nieuwe rij is de tekst gelijk en deelt zij.
    const refs = staart && staart.nummers[0] < minimum
      ? new Map([...staart.refs].filter(([nr]) => nr >= minimum))
      : staart && nieuw.length ? new Map(staart.refs) : staart?.refs;
    const rijen = staart ? staart.nummers.flatMap((nr, i) => nr >= minimum
      ? [{ nr, tekst: staart.tekst[i], refs }] : []) : [];
    rijen.push(...nieuw);
    while (rijen.length >= OMVANG) paginas.push(pagina(rijen.splice(0, OMVANG), true));
    const over = rijen.length ? pagina(rijen, false) : null;
    let lengte = 0;
    const delen = [...paginas, ...(over ? [over] : [])].map(p => {
      const begin = p.nummers.findIndex(nr => nr >= minimum);
      const vanaf = lengte; lengte += p.nummers.length - begin;
      return { pagina: p, begin, vanaf, einde: lengte };
    });
    return { paginas, staart: over, delen, lengte };
  }
  function afgeleid(snapshot, omgekeerd, bereken, hoogstens) {
    if (typeof bereken !== 'function') throw new TypeError('Een afleiding vraagt een functie per rij.');
    let kaart = afleidingen.get(bereken);
    if (!kaart) afleidingen.set(bereken, kaart = new WeakMap());
    const uit = [];
    let erbij = 0;
    for (const deel of snapshot.delen) {
      const nu = afdruk(deel.pagina), oud = kaart.get(deel.pagina);
      let per = oud && oud.afdruk === nu ? oud.per : null;
      if (!per) {
        if (erbij++ >= hoogstens) return null;
        per = vers(deel.pagina).map(rij => bereken(rij)); kaart.set(deel.pagina, { afdruk: nu, per });
      }
      for (let i = deel.begin; i < per.length; i++) uit.push(per[i]);
    }
    return omgekeerd ? uit.reverse() : uit;
  }
  function lijst(snapshot, omgekeerd) {
    const doel = [];
    const leid = (bereken, hoogstens) => afgeleid(snapshot, omgekeerd, bereken, hoogstens);
    const index = k => typeof k === 'string' && /^(0|[1-9][0-9]*)$/.test(k)
      && Number(k) < snapshot.lengte ? Number(k) : -1;
    function lees(i) {
      const positie = omgekeerd ? snapshot.lengte - 1 - i : i;
      let laag = 0, hoog = snapshot.delen.length - 1;
      while (laag < hoog) {
        const midden = (laag + hoog) >>> 1;
        if (snapshot.delen[midden].einde <= positie) laag = midden + 1; else hoog = midden;
      }
      const deel = snapshot.delen[laag];
      return waarden(deel.pagina)[deel.begin + positie - deel.vanaf];
    }
    return new Proxy(doel, {
      get: (o, k) => k === 'length' ? snapshot.lengte : k === AFGELEID ? leid
        : index(k) < 0 ? Reflect.get(o, k) : lees(index(k)),
      has: (o, k) => index(k) >= 0 || Reflect.has(o, k),
      ownKeys: () => [...Array.from({ length: snapshot.lengte }, (_, i) => String(i)), 'length'],
      getOwnPropertyDescriptor: (o, k) => k === 'length'
        ? { ...Reflect.getOwnPropertyDescriptor(o, k), value: snapshot.lengte }
        : index(k) < 0 ? Reflect.getOwnPropertyDescriptor(o, k)
        : { value: lees(index(k)), writable: false, enumerable: true, configurable: true }
    });
  }
  return { volgende, lijst };
};
module.exports.AFGELEID = AFGELEID;
