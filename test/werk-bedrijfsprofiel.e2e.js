'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stopHard, laadPlaywright, browserOpties, letOpFouten } = require('./helper');
test('WorkOS leest alleen het eigen gekoppelde Concern-profiel en toont de echte activiteiten', { timeout: 60000 }, async () => {
  let srv, browser;
  try {
    srv = await startServer({ env: { SMTP_URL: '' } });
    async function api(pad, body = {}, token, status = 200) {
      const r = await fetch(srv.base + '/api/' + pad, { method: 'POST', headers: {
        'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
      const d = await r.json(); assert.equal(r.status, status, pad + ': ' + JSON.stringify(d)); return d;
    }
    async function account(n) {
      return (await api('auth/register', { name: 'Profiel ' + n, email: 'profiel' + n + '@test.example',
        phone: '061234567' + n, password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).token;
    }
    const a = await account(1), b = await account(2);
    const w = await api('bedrijf/werkruimte/maak', { naam: 'Bedrijfsprofiel' });
    const beheer = { werkruimte: w.werkruimte, beheerToken: w.beheerToken };
    let eigenaarLid;
    async function lid(token, naam) {
      const l = await api('bedrijf/lid/aanmeld', { werkruimte: w.werkruimte, naam });
      if (naam === 'Eigenaar') eigenaarLid = l.lidId;
      await api('bedrijf/lid/besluit', { ...beheer, lidId: l.lidId, akkoord: true });
      await api('bedrijf/lid/rollen', { ...beheer, lidId: l.lidId, rollen: ['directie'] });
      const s = { werkruimte: w.werkruimte, lidToken: l.lidToken };
      await api('bedrijf/lid/koppel', s, token); return s;
    }
    const sa = await lid(a, 'Eigenaar'), sb = await lid(b, 'Andere beheerder');
    await api('agenda/toevoegen', { titel: 'Persoonlijke afspraak Alfa', datum: '2099-01-15', tijd: '10:00',
      notitie: 'Privé-inhoud die niet op de werktafel hoort' }, a);
    await api('agenda/toevoegen', { titel: 'Persoonlijke afspraak Bravo', datum: '2099-01-16', tijd: '11:00' }, b);
    const startA = await api('bedrijf/start', { ...sa, key: 'user-verzonnen', contextId: 'verzonnen' }, a);
    const startB = await api('bedrijf/start', sb, b);
    const agendaA = startA.blokken.agenda, agendaB = startB.blokken.agenda;
    assert.equal(startA.context.bindings.workspace.id, w.werkruimte);
    assert.equal(startA.context.bindings.membership.id, eigenaarLid);
    assert.notEqual(startA.context.id, startB.context.id);
    assert.equal(startA.context.brokerEnabled, false);
    assert.deepEqual(startA.context.authorityScope, []);
    assert.doesNotMatch(JSON.stringify(startA.context), /verzonnen/);
    await api('experience/projection', { world: 'work', contextId: startA.context.id }, a, 403);
    assert.equal(agendaA.openItems, 1); assert.equal(agendaB.openItems, 1);
    assert.deepEqual(agendaA.eerstvolgend.map(x => x.titel), ['Persoonlijke afspraak Alfa']);
    assert.deepEqual(agendaB.eerstvolgend.map(x => x.titel), ['Persoonlijke afspraak Bravo']);
    assert.doesNotMatch(JSON.stringify(agendaA), /Privé-inhoud|Bravo/);
    assert.equal((await api('bedrijf/start', beheer, a)).blokken.agenda, undefined,
      'een beheertoken projecteert geen persoonlijke agenda');
    assert.equal((await api('bedrijf/start', beheer, a)).context, null);
    const zakelijk = await api('bedrijf/start', { ...sa, beeld: 'werkruimte' }, a);
    assert.equal(zakelijk.beeld, 'werkruimte');
    assert.equal(zakelijk.context.id, startA.context.id);
    for (const naam of ['agenda', 'berichten', 'documenten']) {
      assert.equal(startA.bronContext[naam], 'persoonlijk');
      assert.equal(zakelijk.blokken[naam], undefined);
      assert.equal(zakelijk.nietGemeten.some(x => x.blok === naam), false);
    }
    for (const naam of ['taken', 'projecten', 'service', 'uitgaven', 'bouw', 'klanten',
      'mensen', 'contracten', 'kpi', 'it', 'goedkeuringen', 'nieuws']) {
      assert.equal(zakelijk.bronContext[naam], 'werkruimte', naam + ' heeft een expliciete broncontext');
      assert.deepEqual(zakelijk.blokken[naam], startA.blokken[naam]);
    }
    assert.equal(zakelijk.nietGemeten.some(x => x.stand === 'ongeclassificeerd'), false);
    assert.doesNotMatch(JSON.stringify(zakelijk), /Persoonlijke afspraak|Privé-inhoud/);
    const projectie = await api('experience/projection', { ...sa, world: 'work', contextId: startA.context.id,
      workspaceView: { beeld: 'werkruimte', blokken: { vals: 'clientdata' } } }, a);
    assert.equal(projectie.context.id, startA.context.id);
    assert.deepEqual(projectie.view.blokken, zakelijk.blokken);
    assert.equal(projectie.context.brokerEnabled, false);
    assert.deepEqual(projectie.context.authorityScope, []);
    assert.deepEqual(projectie.attention, []);
    assert.doesNotMatch(JSON.stringify(projectie), /Persoonlijke afspraak|Privé-inhoud|clientdata/);
    const echteTaak = (await api('bedrijf/taak/maak', { ...sa, titel: 'Echte Experience-taak',
      wie: 'Eigenaar', omschrijving: 'Niet in de projectie' }, a)).taak;
    const metTaak = await api('experience/projection', { ...sa, world: 'work' }, a);
    const taakObject = metTaak.objects.find(x => x.title === echteTaak.titel);
    assert.ok(taakObject);
    assert.equal(taakObject.ref.domain, 'work');
    assert.equal(taakObject.ref.type, 'werktaak');
    assert.equal(taakObject.source, 'workos.taken');
    assert.equal(taakObject.deepLink, '/apps/werk.html?werkruimte=' + w.werkruimte + '#dossier=taak:' + echteTaak.id);
    assert.doesNotMatch(JSON.stringify(metTaak), /Niet in de projectie/);
    const nogmaals = await api('experience/projection', { ...sa, world: 'work' }, a);
    assert.deepEqual(nogmaals.objects.find(x => x.title === echteTaak.titel).ref, taakObject.ref);
    assert.equal((await api('experience/projection', { ...sb, world: 'work' }, b)).objects
      .some(x => x.ref.id === taakObject.ref.id), false, 'een taak buiten de eigen bronselectie verschijnt niet');
    await api('bedrijf/taak/kolom', { ...sa, taakId: echteTaak.id, kolom: 'klaar' }, a);
    const afgerond = await api('experience/projection', { ...sa, world: 'work' }, a);
    assert.equal(afgerond.objects.some(x => x.ref.id === taakObject.ref.id), false,
      'de actuele bron bepaalt het verdwijnen, geen tweede objectopslag');
    await api('experience/projection', { ...sa, world: 'work' }, b, 403);
    await api('experience/projection', { ...beheer, world: 'work' }, a, 403);
    await api('experience/projection', { ...sa, world: 'living' }, a, 400);
    await api('experience/projection', { ...sb, world: 'work', contextId: startA.context.id }, b, 403);
    const andereWerkruimte = await api('bedrijf/werkruimte/maak', { naam: 'Afgeschermde werkruimte' });
    await api('experience/projection', { ...sa, werkruimte: andereWerkruimte.werkruimte,
      world: 'work', contextId: startA.context.id }, a, 403);
    await api('bedrijf/start', { ...sa, beeld: 'alles' }, a, 400);
    await api('bedrijf/bedrijfsprofiel', sa, null, 401);
    assert.equal((await api('bedrijf/bedrijfsprofiel', sa, a)).gekoppeld, false);
    const e = (await api('concern/entiteit/nieuw', { naam: 'Hotelgroep', land: 'NL' }, a)).entiteit;
    const v = (await api('concern/vestiging/nieuw', { entiteit: e.id, naam: 'Amsterdam' }, a)).vestiging;
    const code = 'MERIDIAAN';
    const roster = await api('supplier/roster', { code });
    const manager = roster.staff.find(s => s.role === 'manager');
    const token = (await api('supplier/login', { code, staffId: manager.id, pin: '1234' })).token;
    const invite = await api('supplier/staff/invite', { name: 'Eigenaar', role: 'manager', func: 'Eigenaar' }, token);
    await api('werving/verbind', { kassacode: invite.invite.kassacode }, a);
    const bron = (await api('concern/vestiging/zaak', { vestiging: v.id, code }, a)).vestiging.bedrijfsprofiel;
    await api('bedrijf/werkruimte/entiteit', { ...sa, entiteitId: e.id }, a);
    const gelezen = await api('bedrijf/bedrijfsprofiel', { ...sa, entiteitId: 'genegeerde-clientkeuze' }, a);
    assert.equal(gelezen.entiteit.id, e.id); assert.deepEqual(gelezen.vestigingen[0].bedrijfsprofiel, bron);
    await api('bedrijf/bedrijfsprofiel', sa, b, 403);
    const geweigerd = await api('bedrijf/bedrijfsprofiel', sb, b, 404);
    assert.equal(geweigerd.vestigingen, undefined);
    await api('bedrijf/bedrijfsprofiel', beheer, a, 403);
    // WorkOS-beheer alleen is niet genoeg. Concern kan afzonderlijk een
    // actueel beheerrecht geven dat tot precies één vestiging beperkt blijft.
    const tweede = (await api('concern/vestiging/nieuw', { entiteit: e.id, naam: 'Rotterdam' }, a)).vestiging;
    const uitnodiging = await api('concern/uitnodigen', { entiteit: e.id, vestiging: v.id,
      rol: 'directie', van: '2020-01-01' }, a);
    const aanvaard = await api('concern/uitnodiging/accepteer', { code: uitnodiging.code }, b);
    const emp = aanvaard.employment.id;
    const beperkt = await api('bedrijf/bedrijfsprofiel', sb, b);
    assert.equal(beperkt.inzage, 'scoped-beheer');
    assert.deepEqual(beperkt.vestigingen.map(x => x.id), [v.id]);
    assert.doesNotMatch(JSON.stringify(beperkt), /Rotterdam/);
    await api('concern/mens/zet', { employment: emp, scope: { soort: 'vestiging', id: tweede.id } }, a);
    assert.deepEqual((await api('bedrijf/bedrijfsprofiel', sb, b)).vestigingen.map(x => x.id), [tweede.id]);
    await api('concern/mens/zet', { employment: emp, scope: { soort: 'afdeling', id: tweede.id + '/keuken' } }, a);
    await api('bedrijf/bedrijfsprofiel', sb, b, 404);
    await api('concern/mens/zet', { employment: emp, scope: null, rol: 'projectleider' }, a);
    await api('bedrijf/bedrijfsprofiel', sb, b, 404);
    // Een afgewezen promotie mag niet alsnog de levende bevoegdheden wijzigen.
    await api('concern/mens/zet', { employment: emp, rol: 'directie',
      scope: { soort: 'entiteit', id: e.id }, vestiging: 'bestaat-niet' }, a, 404);
    await api('bedrijf/bedrijfsprofiel', sb, b, 404);
    await api('concern/mens/zet', { employment: emp, rol: 'directie' }, a);
    assert.equal((await api('bedrijf/bedrijfsprofiel', sb, b)).vestigingen.length, 1);
    await api('concern/mens/uitdienst', { employment: emp, per: '2021-01-01' }, a);
    await api('bedrijf/bedrijfsprofiel', sb, b, 404);
    const anderBedrijf = (await api('concern/entiteit/nieuw', { naam: 'Andere werkgever', land: 'NL' }, a)).entiteit;
    const andereUitnodiging = await api('concern/uitnodigen', { entiteit: anderBedrijf.id, rol: 'directie' }, a);
    await api('concern/uitnodiging/accepteer', { code: andereUitnodiging.code }, b);
    await api('bedrijf/bedrijfsprofiel', { ...sb, entiteitId: anderBedrijf.id }, b, 404);
    await api('concern/vestiging/sluit', { vestiging: tweede.id }, a);
    const pw = laadPlaywright(); assert.ok(pw);
    browser = await pw.chromium.launch(browserOpties(pw));
    const context = await browser.newContext({ storageState: { cookies: [], origins: [{ origin: srv.base,
      localStorage: [{ name: 'rtg_member_token', value: a }, { name: 'rtg_werk_sessie', value: JSON.stringify(sa) },
        { name: 'rtg_cookieinfo_v1', value: '1' }] }] } });
    const page = await context.newPage(), fouten = []; letOpFouten(page, fouten);
    await page.goto(srv.base + taakObject.deepLink, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.getElementById('mTitel').textContent === 'Echte Experience-taak');
    assert.match(await page.locator('#mLijst').textContent(), /Niet in de projectie/,
      'details komen pas na opnieuw geautoriseerde dossierlezing');
    assert.equal(await page.locator('#mTitel').evaluate(el => el === document.activeElement), true);
    await api('bedrijf/lid/rollen', { ...beheer, lidId: eigenaarLid, rollen: [] });
    await page.getByRole('button', { name: 'Dossier verversen', exact: true }).click();
    await page.waitForFunction(() => document.getElementById('mTitel').textContent === 'Dossier niet beschikbaar');
    assert.equal(await page.locator('#mLijst').textContent(), '');
    await api('bedrijf/lid/rollen', { ...beheer, lidId: eigenaarLid, rollen: ['directie'] });
    await page.getByRole('button', { name: 'Dossier verversen', exact: true }).click();
    await page.waitForFunction(() => document.getElementById('mTitel').textContent === 'Echte Experience-taak');
    await page.goto(srv.base + '/apps/werk.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.getElementById('wBlokken').textContent.includes('Persoonlijke afspraak Alfa'));
    assert.doesNotMatch(await page.locator('#wBlokken').textContent(), /Persoonlijke afspraak Bravo|Privé-inhoud/);
    await page.evaluate(() => document.querySelector('[data-wk="settings"]').click());
    await page.locator('[data-bedrijfsprofiel-open]').click();
    await page.waitForFunction(() => document.querySelector('[data-bedrijfsprofiel-uit]').textContent.includes('Amsterdam'));
    const tekst = await page.locator('[data-bedrijfsprofiel-uit]').textContent();
    for (const activiteit of bron.activiteiten) assert.ok(tekst.includes(activiteit.label));
    await api('concern/vestiging/sluit', { vestiging: v.id }, a);
    assert.deepEqual((await api('bedrijf/bedrijfsprofiel', sa, a)).vestigingen, []);
    await page.locator('[data-bedrijfsprofiel-open]').click();
    await page.waitForFunction(() => !document.querySelector('[data-bedrijfsprofiel-uit]').textContent.includes('Amsterdam'));
    await page.evaluate(() => RTGWerk.wis());
    assert.equal(await page.locator('[data-bedrijfsprofiel-uit]').textContent(), '');
    await api('bedrijf/werkruimte/entiteit', { ...sa, entiteitId: '' }, a);
    assert.equal((await api('bedrijf/bedrijfsprofiel', sa, a)).gekoppeld, false);
    await api('bedrijf/lid/rollen', { ...beheer, lidId: eigenaarLid, rollen: ['projectleider'] });
    const ingetrokken = await api('bedrijf/bedrijfsprofiel', sa, a, 403);
    assert.equal(ingetrokken.recht, 'werkruimte');
    const naRolwijziging = (await api('bedrijf/start', sa, a)).context;
    assert.equal(naRolwijziging.id, startA.context.id);
    assert.notEqual(naRolwijziging.authorityRevision, startA.context.authorityRevision);
    const nieuweProjectie = await api('experience/projection', { ...sa, world: 'work', contextId: startA.context.id }, a);
    assert.equal(nieuweProjectie.context.authorityRevision, naRolwijziging.authorityRevision);
    assert.equal(nieuweProjectie.view.blokken.contracten, undefined);
    assert.equal(nieuweProjectie.view.blokken.mensen, undefined);
    assert.ok(nieuweProjectie.view.blokken.kpi, 'projectleiding behoudt het bestaande cijferrecht');
    assert.notEqual(nieuweProjectie.snapshotHash, projectie.snapshotHash);
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); if (srv) await stopHard(srv.child); }
});
