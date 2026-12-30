'use strict';
/* DE ROLLENGRENS VAN WERK OS, OVER ELKE ROUTE (MARKETING.md par. 6.8).

   ROLPROEF.json zet de Werk OS-routes op "niet beproefbaar": de rolcontrole
   zit in de route zelf (werkPoort(req, res, recht)) en niet in een laag
   ervoor, dus de algemene proef kan er niet bij. Deze toets doet het binnen
   één werkruimte, met echte leden van elke rol uit rollen-register.js.

   1. Elke route die een recht vraagt: een lid met de rol "extern" (geen enkel
      recht) wordt geweigerd met dat recht in het antwoord. Voor dat recht
      neemt de toets dan een rol ZONDER het recht (geweigerd, met hetzelfde
      recht) en een rol MET het recht, waar mogelijk niet directie (langs de
      poort). Zo is per route bewezen dat precies dat recht de deur is.
   2. De routes die elk lid mag gebruiken (OPEN_VOOR_ELK_LID): daar beperkt de
      route zelf wat je ziet tot je rechten. De werkruimte krijgt een project,
      klant, ticket en taak met het woord GEHEIM; een extern lid ziet dat op
      geen van die routes, directie vindt het wel (de tegenproef).
   3. De lijst van open routes staat vast. Laat een nieuwe route ook "extern"
      door, dan zakt deze toets tot iemand hem bewust op de lijst zet.

   5. HET RECHT OP EEN ROUTE IS NIET HET RECHT OP ALLES WAT AAN EEN RIJ HANGT. Een taak draagt
      de afspraak met een leverancier, de overdracht en de uren mee, een vraag wat er met de klant
      is besproken, een dossier de reden van elke handeling. Elk daarvan heeft een eigen scherm met
      eigen rechten; de tweede toets zoekt ze op de andere wegen.

   Buiten deze toets: de routes die alleen het beheer-token aanneemt (ook
   directie-als-lid komt daar niet in, punt 4), de routes met een RTG-sessie
   (werkos-sessiegrens.test.js) en de twee sleutelroutes, die de sleutel van
   de aanroeper zelf intrekken of vernieuwen. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fixture = require('./lib/ondernemen');
const { alleRoutes } = require('../scripts/lib/routes');
const { ROLLEN } = require('../server/bedrijf/rollen-register');
const overdracht = require('./lib/werk-overdracht');
const { dagNa } = require('../server/bedrijf/overdracht-bron');
const { journaalRedenMag } = require('../server/bedrijf/gebeurtenis-zicht');

const OPEN_VOOR_ELK_LID = [
  // eigen gegevens van het lid
  '/api/bedrijf/koppeling', '/api/bedrijf/lid/ontkoppel', '/api/bedrijf/mijn-rechten', '/api/bedrijf/mijnwerk',
  '/api/bedrijf/rollen', '/api/bedrijf/start',
  // beperkt tot de soorten waar het lid recht op heeft (laagVoor / maakWerkRegister)
  '/api/bedrijf/dossier', '/api/bedrijf/gevolg', '/api/bedrijf/keuzes', '/api/bedrijf/samenhang', '/api/bedrijf/toen', '/api/bedrijf/toen/object',
  '/api/bedrijf/verloop', '/api/bedrijf/wandel', '/api/bedrijf/zoek',
  '/api/bedrijf/handeling/bonnen', '/api/bedrijf/handeling/doe', '/api/bedrijf/handeling/plan',
  '/api/bedrijf/keur', '/api/bedrijf/keuring',
  // zonder sleutel: aanmelden (daarna beslist het beheer) en een nieuwe werkruimte maken
  '/api/bedrijf/lid/aanmeld', '/api/bedrijf/werkruimte/maak',
].sort();
/* Wat een extern lid op de open routes vraagt om iets te kunnen zien. */
const LIJF = { '/api/bedrijf/zoek': { q: 'GEHEIM' }, '/api/bedrijf/keuzes': { type: 'ticket' }, '/api/bedrijf/start': { beeld: 'werkruimte' } };
/* Routes die meer vragen dan de weigering van "extern" noemt: het eerste
   recht weigert, het tweede staat daarna in de route (zonder rechtveld). */
const MEER_NODIG = { '/api/bedrijf/loop/procedure/change': 'kennis+besluit', '/api/bedrijf/loop/runbook/change': 'kennis+besluit' };
/* Hier vraagt de route daarnaast een persoonlijk RTG-account (een sessie);
   de "met"-kant valt dus buiten deze toets, de "zonder"-kant niet. */
const OOK_SESSIE = ['/api/bedrijf/ondernemen/kassaldo'];
/* De titel die f.maakWerk het project geeft (test/lib/ondernemen.js). */
const PROJECTTITEL = 'Een workshop organiseren';
const SLEUTELROUTES = ['/api/bedrijf/sleutel/intrek', '/api/bedrijf/sleutel/roteer'];
const VELDEN = { '/api/bedrijf/herkomst': { soort: 'ticket' }, '/api/bedrijf/herkomst/zet': { soort: 'ticket' } };
const ROUTES = alleRoutes().filter(x => /^\/api\/bedrijf\//.test(x.pad)).map(x => x.pad)
  .filter((p, i, a) => a.indexOf(p) === i && !SLEUTELROUTES.includes(p)).sort();
const geweigerd = r => r.status === 401 || r.status === 403;

test('elk Werk OS-recht is de deur van zijn routes, en wie het mist ziet niets', { timeout: 900000 }, async () => {
  const f = await fixture({});
  try {
    const leden = {};
    for (const r of ROLLEN) leden[r.id] = (await f.lid('Rol ' + r.id, [r.id])).context;
    const rechtenVan = id => (ROLLEN.find(r => r.id === id).rechten || []);
    const vraag = (pad, ctx, extra = {}) => f.api(pad, { ...(VELDEN[pad] || {}), ...ctx, ...extra, idem: crypto.randomUUID() });

    // de werkruimte krijgt iets om niet te zien
    const geheimProject = await f.maakWerk('Klant GEHEIM');
    const vandaag = new Date().toISOString().slice(0, 10);
    const object = { type: 'project', id: geheimProject };
    Object.assign(LIJF, { '/api/bedrijf/dossier': object, '/api/bedrijf/toen/object': { ...object, datum: vandaag } });
    assert.equal((await f.api('/api/bedrijf/ticket/maak', { ...f.beheer, onderwerp: 'Ticket GEHEIM', idem: crypto.randomUUID() })).status, 200);
    assert.equal((await f.api('/api/bedrijf/taak/maak', { ...f.beheer, titel: 'Taak GEHEIM', idem: crypto.randomUUID() })).status, 200);

    const fouten = [];
    const open = [];
    for (const pad of ROUTES) {
      const ext = await vraag(pad, leden.extern);
      if (!geweigerd(ext)) { open.push(pad); continue; }
      let recht = MEER_NODIG[pad] || (ext.body && ext.body.recht);
      if (!recht) continue; // sessieroute (401) of alleen beheer: punt 4 en de sessietoets
      let nodig, heeft, met, rMet;
      for (let ronde = 0; ronde < 3; ronde++) {
        nodig = String(recht).split('+');
        heeft = id => nodig.every(n => rechtenVan(id).includes(n));
        met = ROLLEN.map(r => r.id).filter(id => id !== 'directie' && heeft(id))[0] || 'directie';
        rMet = await vraag(pad, leden[met]);
        // noemt de weigering een strenger recht, dan was dat de echte deur
        const strenger = rMet.status === 403 && rMet.body && rMet.body.recht;
        if (!strenger || String(strenger) === String(recht)) break;
        recht = strenger;
      }
      const zonder = ROLLEN.map(r => r.id).filter(id => id !== 'extern' && !heeft(id))[0];
      if (geweigerd(rMet) && !OOK_SESSIE.includes(pad)) fouten.push(pad + ': de rol "' + met + '" heeft [' + recht + '] maar wordt geweigerd (' + rMet.status + ' ' + JSON.stringify(rMet.body).slice(0, 100) + ')');
      if (zonder) {
        const rZonder = await vraag(pad, leden[zonder]);
        if (!geweigerd(rZonder)) fouten.push(pad + ': de rol "' + zonder + '" mist [' + recht + '] en komt toch langs (' + rZonder.status + ')');
      }
    }
    assert.deepEqual(open.sort(), OPEN_VOOR_ELK_LID,
      'de routes die ook een extern lid doorlaten zijn veranderd; zet een nieuwe alleen bewust in OPEN_VOOR_ELK_LID');

    // punt 2: op de open routes ziet extern niets van GEHEIM, directie wel
    for (const pad of OPEN_VOOR_ELK_LID) {
      const r = await vraag(pad, leden.extern, LIJF[pad] || {});
      if (JSON.stringify(r.body).includes('GEHEIM')) fouten.push('extern ziet GEHEIM op ' + pad);
    }
    for (const pad of ['/api/bedrijf/dossier', '/api/bedrijf/toen/object']) {
      const d = await vraag(pad, leden.directie, LIJF[pad]);
      assert.ok(d.status === 200 && JSON.stringify(d.body).includes(PROJECTTITEL), 'tegenproef: directie ziet het project via ' + pad + ' ' + d.status + ' ' + JSON.stringify(d.body).slice(0, 160));
      const e = await vraag(pad, leden.extern, LIJF[pad]);
      if (e.status === 200 || JSON.stringify(e.body).includes(PROJECTTITEL)) fouten.push('extern ziet het project via ' + pad + ' (' + e.status + ')');
    }
    const dir = await vraag('/api/bedrijf/zoek', leden.directie, { q: 'GEHEIM' });
    assert.ok(JSON.stringify(dir.body).includes('GEHEIM'), 'tegenproef: directie vindt GEHEIM via zoek ' + JSON.stringify(dir.body).slice(0, 200));

    const kies = await vraag('/api/bedrijf/keuzes', leden.directie, { type: 'ticket' });
    assert.ok(JSON.stringify(kies.body).includes('Ticket GEHEIM'), 'tegenproef: directie kiest het ticket wel');

    // punt 4: routes van het beheer-token: geen enkel lid komt erin, ook directie niet
    for (const pad of ['/api/bedrijf/leden', '/api/bedrijf/lid/rollen', '/api/bedrijf/werkruimte']) {
      const r = await vraag(pad, leden.directie);
      if (!geweigerd(r)) fouten.push(pad + ' is van het beheer-token, maar een lid komt erin (' + r.status + ')');
      const b = await vraag(pad, f.beheer);
      if (geweigerd(b)) fouten.push('tegenproef: het beheer-token strandt op ' + pad);
    }
    assert.deepEqual(fouten, [], fouten.join('\n'));
  } finally { await f.sluit(); }
});

test('een lijst, een klantkaart en een dossier tonen niet meer dan het gewone scherm van dezelfde lezer', { timeout: 120000 }, async () => {
  let f;
  try {
    f = await overdracht();
    const D = f.eigenaar.context, api = (pad, b, token) => f.api('/api/bedrijf/' + pad, b, token);
    const lukt = async (pad, b, token) => { const r = await api(pad, b, token); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body)); return r.body; };
    const lees = async (wie, pad, b = {}) => JSON.stringify(await lukt(pad, { ...wie.context, ...b }));
    const uren = (taakId, omschrijving) => lukt('uren/schrijf', { ...D, taakId, minuten: 60, datum: f.vandaag, factureerbaar: false, omschrijving, idem: crypto.randomUUID() });
    const buiten = await f.lid('Bureau Buiten', ['projectleider', 'financieel', 'verkoop'], { extern: true });
    const binnen = await f.lid('Ina Intern', ['projectleider', 'verkoop']), jurist = await f.lid('Jet Jurist', ['jurist']);

    // elk gegeven op zijn eigen scherm vastgelegd, met een zin om op te zoeken
    assert.equal((await f.schrijf({ ...await f.invoer('voorstellen'), toelichting: 'Zin instructie' })).status, 200);
    await uren(f.taakId, 'Zin uren');
    const werk = await f.maakWerk('Klant Twee');
    const stand = async () => (await f.beeld()).body.opdrachten.find(p => p.id === werk);
    let p = await stand();
    const marge = await f.doe('stap', { projectId: werk, versie: p.versie, stap: 'budget', budgetMinor: 5000, resterendMinor: 0,
      kostenBron: p.budget.kostenBron, akkoord: true, toelichting: 'Zin marge' });
    assert.equal(marge.status, 200, JSON.stringify(marge.body)); p = await stand();
    const lev = await f.doe('leverancier', { projectId: werk, versie: p.versie, actie: 'aanvragen', leverancier: 'Zaal Zes',
      onderdeel: 'Zaalhuur', voorwaarden: 'Zin inkoop', locatie: 'Haarlem', datum: dagNa(f.vandaag, 5), bedragMinor: 41300 });
    assert.equal(lev.status, 200, JSON.stringify(lev.body));
    const HANGT = ['Zin instructie', 'Zin uren', 'Zin inkoop'];
    const eigen = await lees(f.eigenaar, 'overdracht/beeld') + await lees(f.eigenaar, 'uren/beeld', { projectId: f.projectId }) + await lees(f.eigenaar, 'praktijk/beeld');
    HANGT.forEach(zin => assert.ok(eigen.includes(zin), 'de tegenproef: ' + zin + ' staat op zijn eigen scherm'));

    // de takenlijst en het project: de taak zelf, en niet wat eraan hangt; ook niet als hetzelfde verzoek nog eens komt
    const nieuw = { ...buiten.context, titel: 'Van buiten', projectId: f.projectId, idem: crypto.randomUUID() };
    await uren((await lukt('taak/maak', nieuw)).taak.id, 'Zin uren');
    for (const wie of [buiten, binnen, f.eigenaar]) {
      const uit = await lees(wie, 'taken') + await lees(wie, 'project', { projectId: f.projectId }) + await lees(wie, 'project', { projectId: werk });
      HANGT.forEach(zin => assert.ok(!uit.includes(zin), zin + ' reist niet mee in een lijst'));
    }
    await f.herstart();                                        // daarna antwoordt de route zelf en niet het geheugen ervoor
    const opnieuw = await lukt('taak/maak', nieuw);
    assert.equal(opnieuw.herhaald, true); assert.ok(!JSON.stringify(opnieuw).includes('Zin uren'), 'ook het herhaalde antwoord is de taak zelf');
    const taken = (await lukt('taken', buiten.context)).taken, taak = id => taken.find(t => t.id === id);
    assert.deepEqual([taak(f.taakId).uren, taak(f.taakId).extern, taak(lev.body.taakId).titel, taak(lev.body.taakId).extern], [1, false, 'Zaalhuur', true]);

    // hoe een budget zover kwam: op het project en in het dossier alleen voor wie Ondernemerssturing opent
    const budgetRegel = async wie => (await lukt('dossier', { ...wie.context, type: 'project', id: werk })).tijdlijn.find(r => r.wat === 'praktijk-budget');
    assert.ok((await lees(f.eigenaar, 'project', { projectId: werk })).includes('Zin marge'), 'de tegenproef: de directie leest haar');
    assert.ok(!(await lees(buiten, 'project', { projectId: werk })).includes('Zin marge'));
    assert.equal((await budgetRegel(f.eigenaar)).reden, 'Zin marge');
    for (const wie of [binnen, buiten]) { const r = await budgetRegel(wie); assert.deepEqual([r.reden, r.redenAfgeschermd, r.door], [null, true, 'Ondernemer']); }

    // de klantkaart: de kans zelf, en wat er is afgesproken alleen voor wie Dagelijks werk opent
    const klantId = (await lukt('klant', D)).klanten.find(k => k.naam === 'Klant Twee').id;
    const kaart = wie => lukt('klant', { ...wie.context, klantId }), verkoper = await f.lid('Vera Verkoop', ['verkoop']);
    const eigenKaart = await kaart(binnen);
    assert.equal(eigenKaart.kansen[0].praktijk.voorstel, 'Workshop inclusief locatie'); assert.doesNotMatch(eigenKaart.let, /Dagelijks werk/);
    for (const wie of [buiten, verkoper]) {
      assert.equal((await api('praktijk/beeld', wie.context)).status, 403);
      const k = await kaart(wie); assert.equal(k.kansen[0].klant, 'Klant Twee'); assert.equal(k.kansen[0].praktijk, undefined);
      assert.match(k.let, /staat in Dagelijks werk/, 'wat er niet staat, wordt gezegd');
    }

    // een besluit telt wat het raakt; het dossier van dat besluit noemt het dan ook niet
    const besluit = (await lukt('besluit/maak', { ...D, titel: 'Reorganisatie', onderbouwing: 'Zie bijlage' })).besluit;
    const { koppeling } = await lukt('besluit/raakt', { ...D, besluitId: besluit.id, type: 'klant', id: klantId });
    assert.equal((await lukt('besluit/geheugen', { ...jurist.context, besluitId: besluit.id })).verborgen, 1);
    const besluitDossier = await lukt('dossier', { ...jurist.context, type: 'besluit', id: besluit.id });
    assert.ok(besluitDossier.tijdlijn.some(r => r.wat === 'besluit-raakt')); assert.ok(!JSON.stringify(besluitDossier).includes('Klant Twee'));
    const journaal = (await lukt('journaal', { ...D, wat: 'besluit-raakt', reden: 'controle' })).regels;
    assert.deepEqual(journaal.map(r => r.reden), [koppeling.koppelId + ' (klant)'], 'het journaal bewaart het nummer en niet de naam');

    // een medewerker: zijn RTG-codenaam staat nergens naast zijn naam, zijn tekengrens en vertrek alleen waar dat hoort
    const wim = await f.lid('Wim Weg', ['medewerker']);
    const account = (await f.api('/api/auth/register', { name: 'Wim Weg', email: 'wim@voorbeeld.test', phone: '0612345678', password: 'Geheim123!', geboortedatum: '1980-01-01', tier: 'rtg', pasApp: 'rtg' })).body;
    const { codenaam } = await lukt('lid/koppel', wim.context, account.token); assert.ok(codenaam);
    await lukt('lid/tekengrens', { ...f.beheer, lidId: wim.id, bedrag: 2577 });
    await lukt('lid/uit-dienst', { ...f.beheer, lidId: wim.id, reden: 'Zin vertrek' });
    const hr = await f.lid('Hugo HR', ['hr']), hrBuiten = await f.lid('Hana HR', ['hr'], { extern: true });
    const ziet = async wie => {
      const d = await lukt('dossier', { ...wie.context, type: 'lid', id: wim.id }), feit = veld => d.feiten.find(x => x.veld === veld);
      assert.ok(!JSON.stringify(d).includes(codenaam)); assert.equal(feit('rtgCodenaam').kluis, true);
      return [feit('tekengrensCenten').waarde === '257700', d.tijdlijn.find(r => r.wat === 'tekengrens').reden === '2577.00', feit('uitReden').waarde === 'Zin vertrek',
        JSON.stringify(d).includes('2577') || JSON.stringify(d).includes('Zin vertrek')];
    };
    assert.deepEqual(await ziet(f.eigenaar), [true, true, true, true]);
    assert.deepEqual(await ziet(hr), [false, false, true, true]);
    assert.deepEqual(await ziet(hrBuiten), [false, false, false, false]);

    const alles = { rechten: ROLLEN.find(r => r.id === 'directie').rechten, l: { extern: false } };
    assert.equal(journaalRedenMag(alles, 'release'), true); assert.equal(journaalRedenMag(alles, 'iets-nieuws'), false, 'een handeling die niemand indeelde is dicht');
  } finally { if (f) await f.sluit(); }
});
