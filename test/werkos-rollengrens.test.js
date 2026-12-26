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

const OPEN_VOOR_ELK_LID = [
  // eigen gegevens van het lid
  '/api/bedrijf/koppeling', '/api/bedrijf/lid/ontkoppel', '/api/bedrijf/mijn-rechten', '/api/bedrijf/mijnwerk',
  '/api/bedrijf/rollen', '/api/bedrijf/start',
  // beperkt tot de soorten waar het lid recht op heeft (laagVoor / maakWerkRegister)
  '/api/bedrijf/dossier', '/api/bedrijf/gevolg', '/api/bedrijf/samenhang', '/api/bedrijf/toen', '/api/bedrijf/toen/object',
  '/api/bedrijf/verloop', '/api/bedrijf/wandel', '/api/bedrijf/zoek',
  '/api/bedrijf/handeling/bonnen', '/api/bedrijf/handeling/doe', '/api/bedrijf/handeling/plan',
  '/api/bedrijf/keur', '/api/bedrijf/keuring',
  // zonder sleutel: aanmelden (daarna beslist het beheer) en een nieuwe werkruimte maken
  '/api/bedrijf/lid/aanmeld', '/api/bedrijf/werkruimte/maak',
].sort();
/* Wat een extern lid op de open routes vraagt om iets te kunnen zien. */
const LIJF = { '/api/bedrijf/zoek': { q: 'GEHEIM' }, '/api/bedrijf/start': { beeld: 'werkruimte' } };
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
