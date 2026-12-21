'use strict';
/* DE GRENS VAN DE WERK OS-ROUTES DIE EEN RTG-SESSIE VRAGEN (MARKETING.md par. 6.8).

   werkos-werkruimtegrens.test.js toetst elke route met een werkruimtesleutel,
   maar zonder RTG-sessie; deze zestien weigeren dan al met 401, voor A net zo
   goed, en bleven dus onbewezen. Hier krijgt iedereen een ECHT RTG-account
   (/api/auth/register), gekoppeld aan een lid van zijn eigen werkruimte.

   Drie soorten grens:
   1. Sessie + werkruimtesleutel (bedrijfsprofiel, herkomst/open, lid/koppel,
      post/*, zaakregie, de twee factuurherinneringen): B komt met haar eigen
      sessie en haar eigen sleutels niet in A; en waar de route belooft dat de
      sessie bij het lid hoort, helpt een gestolen lidsleutel van A met de
      sessie van B ook niet.
   2. Alleen de sessie (mijn): B's sessie toont nooit A's werkruimte.
   3. Een deellink (werk-gast/*, werk-leverancier/*): een link is de sleutel.
      Wie stukken van twee links verwisselt (A's werkruimte met B's id en
      token, of A's id met B's token), komt nergens.
   Elke soort heeft zijn tegenproef: A met haar eigen sessie, sleutel of link
   komt wel langs de poort. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fixture = require('./lib/ondernemen');

async function account(f, naam) {
  const login = 'grens-' + crypto.randomUUID() + '@example.test';
  const r = await f.api('/api/auth/register', { name: naam, email: login, password: 'Test-grens-123!',
    phone: '0612345678', geboortedatum: '1985-01-01', tier: 'rtg', pasApp: 'rtg' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.token;
}

/* Routes met sessie + werkruimtesleutel, met de velden die ze vóór de poort
   controleren (anders strandt ook A op 400 en wordt de poort niet getoetst). */
const SESSIE_SLEUTEL = {
  '/api/bedrijf/bedrijfsprofiel': {},
  '/api/bedrijf/herkomst/open': { soort: 'ticket' },
  '/api/bedrijf/lid/koppel': {},
  '/api/bedrijf/post/context': {},
  '/api/bedrijf/post/herkomst': {},
  '/api/bedrijf/post/omzetten': { soort: 'taak' },
  '/api/bedrijf/zaakregie': {},
  '/api/bedrijf/ondernemen/factuur/herinnering/voorbeeld': {},
  '/api/bedrijf/ondernemen/factuur/herinnering/verstuur': {},
};
/* Routes die beloven dat de sessie bij het lid hoort: daar helpt een
   gestolen lidsleutel van A met de sessie van B niet. */
const SESSIE_HOORT_BIJ_LID = ['/api/bedrijf/bedrijfsprofiel', '/api/bedrijf/post/omzetten', '/api/bedrijf/zaakregie'];
const GAST = ['/api/werk-gast/beeld', '/api/werk-gast/besluit', '/api/werk-gast/betaling/start', '/api/werk-gast/betaling/status'];
const LEVERANCIER = ['/api/werk-leverancier/beeld', '/api/werk-leverancier/besluit'];

test('een RTG-account komt via de sessieroutes niet in de werkruimte of het voorstel van een ander', { timeout: 600000 }, async () => {
  const f = await fixture({});
  try {
    const A = f.beheer.werkruimte;
    const geheimA = [f.beheer.beheerToken, f.eigenaar.context.lidToken, 'Ondernemerswerk', A];
    // A: haar eigenaar krijgt een RTG-account en koppelt het
    const sessieA = await account(f, 'Lid van A');
    assert.equal((await f.api('/api/bedrijf/lid/koppel', f.eigenaar.context, sessieA)).status, 200);
    // B: eigen werkruimte, eigen lid met alle rechten, eigen RTG-account, gekoppeld
    const rB = await f.maakRuimte('Ander bedrijf');
    const beheerB = { werkruimte: rB.werkruimte, beheerToken: rB.beheerToken };
    const am = (await f.api('/api/bedrijf/lid/aanmeld', { werkruimte: rB.werkruimte, naam: 'Lid van B' })).body;
    assert.equal((await f.api('/api/bedrijf/lid/besluit', { ...beheerB, lidId: am.lidId, akkoord: true })).status, 200);
    assert.equal((await f.api('/api/bedrijf/lid/rollen', { ...beheerB, lidId: am.lidId, rollen: ['directie'] })).status, 200);
    const lidB = { werkruimte: rB.werkruimte, lidToken: am.lidToken };
    const sessieB = await account(f, 'Lid van B');
    assert.equal((await f.api('/api/bedrijf/lid/koppel', lidB, sessieB)).status, 200);

    const fouten = [];
    const lekt = (wat, r) => { const t = JSON.stringify(r.body); for (const g of geheimA) if (t.includes(g)) fouten.push(wat + ' lekt iets van A'); };

    // 1. sessie + werkruimtesleutel
    for (const [pad, velden] of Object.entries(SESSIE_SLEUTEL)) {
      const eigen = await f.api(pad, { ...velden, ...f.eigenaar.context, idem: crypto.randomUUID() }, sessieA);
      if (eigen.status === 401 || eigen.status === 403) fouten.push('tegenproef: A zelf strandt op ' + eigen.status + ' ' + pad + ' ' + JSON.stringify(eigen.body).slice(0, 120));
      for (const [naam, lijf] of [['B: eigen lidsleutel', { werkruimte: A, lidToken: am.lidToken }],
        ['B: eigen beheersleutel', { werkruimte: A, beheerToken: rB.beheerToken }]]) {
        const r = await f.api(pad, { ...velden, ...lijf, idem: crypto.randomUUID() }, sessieB);
        if (r.status !== 401 && r.status !== 403) fouten.push(naam + ' strandt niet bij de poort maar op ' + r.status + ' ' + pad);
        lekt(naam + ' ' + pad, r);
      }
    }
    for (const pad of SESSIE_HOORT_BIJ_LID) {
      const r = await f.api(pad, { ...SESSIE_SLEUTEL[pad], ...f.eigenaar.context, idem: crypto.randomUUID() }, sessieB);
      if (r.status !== 401 && r.status !== 403) fouten.push('B met een gestolen lidsleutel van A komt langs ' + pad + ' (' + r.status + ')');
    }

    // 2. alleen de sessie
    const mijnB = await f.api('/api/bedrijf/mijn', {}, sessieB);
    assert.equal(mijnB.status, 200, JSON.stringify(mijnB.body));
    lekt('mijn van B', mijnB);
    const mijnA = await f.api('/api/bedrijf/mijn', {}, sessieA);
    assert.ok(JSON.stringify(mijnA.body).includes(A), 'tegenproef: A ziet haar eigen werkruimte in mijn');

    // 3. de deellinks: in elke werkruimte een echte gast- en leverancierslink
    const doeB = (soort, b = {}) => f.api('/api/bedrijf/praktijk/' + soort, { ...beheerB, idem: crypto.randomUUID(), ...b });
    assert.equal((await doeB('inrichten', { profiel: 'dienstverlening', land: 'NL', valuta: 'EUR', tijdzone: 'Europe/Amsterdam', versie: 0 })).status, 200);
    const links = async (doe) => {
      const aanbod = (await doe('aanbod', { naam: 'Workshop', soort: 'dienst', prijswijze: 'vast', bedragMinor: 12000, locatie: 'Haarlem' })).body.aanbodId;
      const p = (await doe('vraag', { aanbodId: aanbod, klant: 'Klant', vraag: 'Een workshop' })).body.projectId;
      const versie = async () => (await doe('beeld')).body.werk.find(x => x.id === p).versie;
      assert.equal((await doe('stap', { projectId: p, versie: await versie(), stap: 'voorstel', toelichting: 'Workshop', bedragMinor: 12000 })).status, 200);
      const gast = (await doe('delen', { projectId: p, versie: await versie() })).body.link.split('#gast=')[1];
      // een leveranciersopdracht vraagt een bevestigd project
      assert.equal((await doe('stap', { projectId: p, versie: await versie(), stap: 'akkoord', toelichting: 'Akkoord per telefoon' })).status, 200);
      const lr = await doe('leverancier', { projectId: p, versie: await versie(), actie: 'aanvragen', leverancier: 'Lokaal',
        onderdeel: 'Bezorgen', datum: '2027-03-01', locatie: 'Adres', bedragMinor: 500, voorwaarden: 'Geen' });
      assert.equal(lr.status, 200, 'leverancierslink: ' + JSON.stringify(lr.body));
      const lev = lr.body.link.split('#leverancier=')[1];
      assert.ok(gast && lev, 'een gast- en een leverancierslink');
      return { gast, lev };
    };
    const la = await links(f.doe), lb = await links(doeB);
    const knip = s => s.split('.');
    for (const [soort, paden, a, b] of [['gast', GAST, la.gast, lb.gast], ['leverancier', LEVERANCIER, la.lev, lb.lev]]) {
      const [codeA, idA] = knip(a), [, idB, tokB] = knip(b);
      const tegen = await f.api(paden[0], { sleutel: a }, sessieB);
      if (tegen.status !== 200) fouten.push('tegenproef: de echte ' + soort + 'link van A werkt niet (' + tegen.status + ')');
      for (const pad of paden) {
        for (const [naam, sleutel] of [['werkruimte van A met id en token van B', [codeA, idB, tokB].join('.')],
          ['id van A met token van B', [codeA, idA, tokB].join('.')]]) {
          const r = await f.api(pad, { sleutel, versie: 1, keuze: 'akkoord', akkoord: true, actie: 'bevestigen' }, sessieB);
          if (r.status !== 404) fouten.push(soort + 'link, ' + naam + ': ' + r.status + ' op ' + pad);
          lekt(soort + ' ' + naam + ' ' + pad, r);
        }
      }
    }
    assert.deepEqual(fouten, [], fouten.join('\n'));
  } finally { await f.sluit(); }
});
