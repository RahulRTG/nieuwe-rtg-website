'use strict';
/* DE WERKRUIMTEGRENS VAN WERK OS, OVER ELKE ROUTE (MARKETING.md par. 6.8).

   IDOR.json zette 98 van de Werk OS-routes op "onbereikbaar": de automatische
   proef heeft geen sleutel van een werkruimte, dus hij kwam er niet in en kon
   niets bewijzen. Deze toets doet het wel. Werkruimte B maakt een echt lid met
   alle rechten (directie) en een eigen beheersleutel, en spreekt daarmee
   werkruimte A aan, op elke Werk OS-route die de server kent (alleRoutes(),
   dus een nieuwe route doet vanzelf mee).

   Wat hij eist: geen enkel antwoord onder de 400, en in geen antwoord iets van
   A (haar naam, een van haar sleutels). De lidsleutel en de beheersleutel
   gaan apart, zodat de ene niet verbergt dat de andere doorlaat.

   De tegenproef staat erbij, anders bewijst een rij weigeringen niets: een
   route zonder velden zegt ook tegen A "400". Daarom gaat eerst A met haar
   EIGEN lidsleutel langs elke route; waar zij langs de poort komt (geen
   401/403), moet B juist met 401/403 bij die poort stranden.

   Ook buiten deze toets: de routes die een RTG-SESSIE vragen in plaats van
   een werkruimtesleutel (mijn, lid/koppel, zaakregie, post/*, de
   factuurherinneringen, werk-gast/*, werk-leverancier/*). Zonder sessie
   weigeren ze met 401, voor A net zo goed; hun grens is het account en die
   bewijzen eigen toetsen (werkos-factuur-idor.test.js, de handpoorten in
   kern/handlerpoorten/buiten-routes.js). Buiten de grens van deze toets
   verder: productie, waar de sessie (passkey) en niet
   een sleutel in het verzoek het lid draagt (werkcommand-productie.e2e.js), en
   /api/tenant, dat niet onder Werk OS valt. */
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fixture = require('./lib/ondernemen');
const { alleRoutes } = require('../scripts/lib/routes');

/* Twee routes vragen met opzet geen sleutel: aanmelden (daarna beslist het
   beheer van die werkruimte, leden.js) en een NIEUWE werkruimte maken. Daar
   is geen grens om te bewaken; ze doen alleen mee aan de eis dat er niets van
   A uitlekt en dat B er niets mee wint (geen 2xx met A's werkruimte erin). */
const ZONDER_SLEUTEL = new Set(['/api/bedrijf/lid/aanmeld', '/api/bedrijf/werkruimte/maak']);
/* Velden die een route vóór de poort controleert. Zonder dat veld krijgen A
   en B allebei 400 en wordt de poort zelf niet getoetst (herkomst.js). */
const VELDEN = { '/api/bedrijf/herkomst': { soort: 'ticket' }, '/api/bedrijf/herkomst/zet': { soort: 'ticket' } };

const ROUTES = alleRoutes().filter(x => /^\/api\/(bedrijf|werk-gast|werk-leverancier)(\/|$)/.test(x.pad))
  .map(x => x.pad).filter((p, i, a) => a.indexOf(p) === i).sort();

test('werkruimte B komt met geen enkele sleutel in werkruimte A, op geen enkele Werk OS-route', { timeout: 900000 }, async () => {
  const f = await fixture({});
  try {
    assert.ok(ROUTES.length >= 150, 'de routelijst is leeg of afgebroken: ' + ROUTES.length);
    const A = f.beheer.werkruimte;
    const geheimA = [f.beheer.beheerToken, f.eigenaar.context.lidToken, 'Ondernemerswerk'];
    const rB = await f.maakRuimte('Ander bedrijf');
    const beheerB = { werkruimte: rB.werkruimte, beheerToken: rB.beheerToken };
    const am = (await f.api('/api/bedrijf/lid/aanmeld', { werkruimte: rB.werkruimte, naam: 'Lid van B' })).body;
    assert.equal((await f.api('/api/bedrijf/lid/besluit', { ...beheerB, lidId: am.lidId, akkoord: true })).status, 200);
    assert.equal((await f.api('/api/bedrijf/lid/rollen', { ...beheerB, lidId: am.lidId, rollen: ['directie'] })).status, 200);
    // B's sleutels zijn echt: in haar eigen werkruimte werken ze
    assert.equal((await f.api('/api/bedrijf/ondernemen', { werkruimte: rB.werkruimte, lidToken: am.lidToken })).status, 200);

    const pogingen = [
      ['lidsleutel van B', { werkruimte: A, lidToken: am.lidToken }],
      ['beheersleutel van B', { werkruimte: A, beheerToken: rB.beheerToken }],
    ];
    // eerst A met haar eigen sleutel: op welke routes komt een echt lid van A
    // langs de poort (geen 401/403)? Daar moet B juist BIJ de poort stranden,
    // zodat een weigering aantoonbaar van de grens komt en niet van een
    // ontbrekend veld (400) dat A even goed zou krijgen.
    // sleutel/intrek en sleutel/roteer maken de sleutel waarmee ze komen
    // onbruikbaar. In de tegenproef krijgen ze elk een vers lid van A, anders
    // toetst alles daarna met een dode sleutel (en lijkt de poort sterker dan
    // hij is). Routes die het beheer vragen probeert A met haar beheersleutel.
    const EIGEN_SLEUTEL = new Set(['/api/bedrijf/sleutel/intrek', '/api/bedrijf/sleutel/roteer']);
    const langsPoort = new Set();
    for (const pad of ROUTES) {
      const ctx = EIGEN_SLEUTEL.has(pad) ? (await f.lid('Proeflid ' + pad.slice(-6), ['directie'])).context : f.eigenaar.context;
      let r = await f.api(pad, { ...(VELDEN[pad] || {}), ...ctx, idem: crypto.randomUUID() });
      if (r.status === 403 && /beheer-token/.test(String(r.body && r.body.error))) {
        r = await f.api(pad, { ...(VELDEN[pad] || {}), ...f.beheer, idem: crypto.randomUUID() });
      }
      if (!ZONDER_SLEUTEL.has(pad) && r.status !== 401 && r.status !== 403) langsPoort.add(pad);
    }
    assert.equal((await f.api('/api/bedrijf/ondernemen', f.eigenaar.context)).status, 200,
      'A\'s eigen sleutel werkt na de tegenproef niet meer: dan toetste die met een dode sleutel');
    assert.ok(langsPoort.size >= 130, 'A kwam maar op ' + langsPoort.size + ' routes langs de poort: de tegenproef bewijst dan te weinig');

    const door = [];
    for (const pad of ROUTES) {
      for (const [naam, sleutel] of pogingen) {
        const r = await f.api(pad, { ...(VELDEN[pad] || {}), ...sleutel, idem: crypto.randomUUID() });
        const tekst = JSON.stringify(r.body);
        if (r.status < 400) door.push(naam + ' -> ' + r.status + ' ' + pad);
        else if (langsPoort.has(pad) && r.status !== 401 && r.status !== 403) door.push(naam + ' strandt niet bij de poort maar op ' + r.status + ' ' + pad);
        for (const g of geheimA) if (tekst.includes(g)) door.push(naam + ' lekt iets van A op ' + pad);
      }
    }
    assert.deepEqual(door, [], 'werkruimte B kwam in A:\n' + door.join('\n'));
  } finally { await f.sluit(); }
});
