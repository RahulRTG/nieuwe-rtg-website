/* GEHEIMPADEN -- van welke verzoeken bewaart het handelingsspoor geen afdruk?

   Een lijst met paden veroudert zodra er een inlog bij komt, en dan staat er
   stil weer een afdruk van een wachtwoord in het spoor. Daarom wordt de lijst
   van server/lib/geheimpaden.js hier niet nagelezen maar NAGEMETEN:

     1. elke regel op de lijst hoort bij een route die bestaat;
     2. elke schrijfroute die een geheim uit zijn lijf leest, staat erop. De
        routes komen uit de router en hun bron uit scripts/lib/routes.js; het
        veld wordt in die bron gezocht (zonder commentaar);
     3. een hulpbestand zonder eigen route staat hieronder in DIEPER, met de
        routes die erin uitkomen. Komt er een bij, dan zakt toets 2 tot iemand
        dat heeft uitgezocht.

   GRENS. Toets 2 kent de veldnamen in GEHEIM en leest ze van req.body, b, body
   en lijf. Een route die zijn geheim `code` of `tekst` noemt, ziet hij niet; de
   deuren die dat doen staan bij naam in toets 4.

   Draai los: node --test test/geheimpaden.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { BOMEN, LOS, isGeheimpad, magAfdruk } = require('../server/lib/geheimpaden');
const { INLOG_PADEN } = require('../server/middleware/remmen');
const { alleRoutes } = require('../scripts/lib/routes');
const { zonderCommentaar } = require('../scripts/lib/bron');

const WORTEL = path.join(__dirname, '..');
const GEHEIM = /(?:\breq\.body|\(req\.body \|\| \{\}\)|\b(?:b|body|lijf))\s*(?:\?\.|\.)\s*(password|wachtwoord|huidig|pin|totp|clientSecret|gezinscode|staffCode|kassacode)\b/g;

/* Een bestand dat een geheim leest zonder zelf een route te hangen, en de
   deuren die erin uitkomen. */
const DIEPER = {
  'server/foundation/gezinstoegang.js': ['/api/foundation/gezin/inloggen', '/api/foundation/gezin/profiel/kies'],
  'server/foundation/gezinsuitnodiging.js': ['/api/foundation/gezin/uitnodiging/accepteer'],
  'server/kern/eenaccount/koppelen.js': ['/api/account/koppel'],
  'server/kern/eenaccount/starten.js': ['/api/account/start'],
  'server/kern/identiteit/demo-inlog.js': ['/api/supplier/login', '/api/account/koppel'],
  'server/kern/identiteit/herbevestiging.js': ['/api/mijn/toestel/bind', '/api/webauthn/registreer/opties'],
  'server/routes/auth/aanmeldcontrole.js': ['/api/auth/register']
};
/* Hetzelfde woord, maar niet te raden of geen geheim. */
const UITGEZONDERD = {
  '/api/rtf/connect/signaal': '`huidig` is hier de kring die nu openstaat (connect.kringZet), geen wachtwoord',
  '/api/partnertrips': 'de personeelscode is 128 bits uit randomBytes; daar is niet op te gokken',
  '/api/book': 'idem, en een boeking houdt zo haar afdruk'
};

const schrijfroutes = () => alleRoutes().filter(r => r.methode !== 'GET' && r.pad.startsWith('/api/'));

test('1. elke regel op de lijst hoort bij een schrijfroute die bestaat', () => {
  const paden = new Set(schrijfroutes().map(r => r.pad));
  assert.ok(paden.size > 1000, 'dit is geen kaart: ' + paden.size + ' paden');
  assert.deepEqual([...LOS].filter(p => !paden.has(p)), [], 'een los pad zonder route');
  assert.deepEqual(BOMEN.filter(b => ![...paden].some(p => p === b || p.startsWith(b + '/'))), [], 'een boom zonder route');
});

test('2. elke schrijfroute die een geheim uit haar lijf leest, staat op de lijst', () => {
  const perBestand = new Map();
  for (const r of schrijfroutes()) if (r.bestand) perBestand.set(r.bestand, (perBestand.get(r.bestand) || []).concat(r));

  const gemist = [], onbekend = [], geraakt = new Set(), uitzonderingGezien = new Set(), dieperGezien = new Set();
  for (const f of fs.readdirSync(path.join(WORTEL, 'server'), { recursive: true })) {
    const bestand = 'server/' + String(f).replace(/\\/g, '/');
    if (!bestand.endsWith('.js') || bestand.startsWith('server/data/')) continue;
    const bron = zonderCommentaar(fs.readFileSync(path.join(WORTEL, bestand), 'utf8'), { regelsHeel: true });
    for (const m of bron.matchAll(GEHEIM)) {
      const regel = bron.slice(0, m.index).split('\n').length;
      // de route(s) van de dichtstbijzijnde registratie erboven
      const erboven = (perBestand.get(bestand) || []).filter(r => r.regel <= regel);
      const dichtst = Math.max(...erboven.map(r => r.regel));
      const routes = erboven.filter(r => r.regel === dichtst).map(r => r.pad);
      if (!routes.length) {
        dieperGezien.add(bestand);
        if (!DIEPER[bestand]) onbekend.push(bestand + ':' + regel + ' leest `' + m[1] + '`');
      }
      for (const pad of routes) {
        if (UITGEZONDERD[pad]) uitzonderingGezien.add(pad);
        else if (!isGeheimpad(pad)) gemist.push(pad + ' leest `' + m[1] + '` (' + bestand + ':' + regel + ')');
        else geraakt.add(pad);
      }
    }
  }
  assert.deepEqual(gemist, [], 'deze routes krijgen een afdruk van een geheim: zet het pad in server/lib/geheimpaden.js');
  assert.deepEqual(onbekend, [], 'zoek uit welke routes hier uitkomen, zet ze in geheimpaden.js en hier in DIEPER');
  for (const [bestand, routes] of Object.entries(DIEPER))
    assert.deepEqual(routes.filter(p => !isGeheimpad(p)), [], bestand);
  /* De meter meet zichzelf: ziet hij niets meer, dan is hij stuk en niet schoon. */
  assert.ok(geraakt.size >= 30, 'de scan ziet nog maar ' + geraakt.size + ' routes met een geheim');
  assert.deepEqual(Object.keys(DIEPER).filter(b => !dieperGezien.has(b)), [], 'een regel in DIEPER die nergens meer op slaat');
  assert.deepEqual(Object.keys(UITGEZONDERD).filter(p => !uitzonderingGezien.has(p)), [], 'een uitzondering die nergens meer op slaat');
});

test('3. het pad wordt gelezen zoals de router het leest, en de buren houden hun afdruk', () => {
  for (const p of [...LOS, ...INLOG_PADEN, ...BOMEN]) {
    assert.equal(isGeheimpad(p), true, p);
    assert.equal(isGeheimpad(p + '/'), true, p + '/ komt bij dezelfde handler');
  }
  for (const p of ['/api/staff/clock', '/api/account/ontkoppel', '/api/techniek/archief', '/api/authenticiteit',
    '/api/pinnen', '/api/foundation/gezinsdag', '/api/member/boek', '/api/concern/nieuw', '/', '', null, undefined])
    assert.equal(isGeheimpad(p), false, String(p));
});

test('4. de deuren waar het geheim een gewoon woord heet, staan er bij naam op', () => {
  const bestaat = new Set(schrijfroutes().map(r => r.pad));
  for (const [pad, wat] of Object.entries({
    '/api/kantoor/gesprek/zeg': 'tekst: de kantoorcode en de tweede factor',
    '/api/aanmeld/zeg': 'tekst: de sleutelwoorden of het wachtwoord',
    '/api/techniek/inloggen': 'bewijs en code',
    '/api/auth/verify-email': 'token',
    '/api/auth/tweede': 'bewijs en code',
    '/api/sso/wissel': 'sso',
    '/api/pin/zet': 'een pincode die als heel lijf naar kern/algpin.js gaat',
    '/api/pin/herstel': 'token en pin',
    '/api/sleutelwoorden/zet': 'woorden',
    '/api/mijn/tweefactor/bevestig': 'code',
    '/api/mijn/herstelkanaal/email/bevestig': 'token',
    '/api/veiligheid/codewoord/zet': 'de zin zelf',
    '/api/herstel/eigenaar/start': 'de hersteldelen',
    '/api/webauthn/login': 'het passkey-antwoord',
    '/api/rtgid/bevestig': 'idem, voor een inlog elders',
    '/api/foundation/gezin/uitnodiging/bekijk': 'de uitnodigingssleutel'
  })) {
    assert.ok(bestaat.has(pad), pad + ' bestaat niet (meer); hier stond: ' + wat);
    assert.equal(isGeheimpad(pad), true, pad + ': ' + wat);
  }
});

test('5. een wachtwoordveld op een ander pad is de achtervang, op elke diepte', () => {
  assert.equal(magAfdruk('/api/concern/nieuw', { naam: 'RTG' }), true);
  for (const lijf of [{ password: 'x' }, { Wachtwoord: 'x' }, { a: [{ b: { password: 'x' } }] }])
    assert.equal(magAfdruk('/api/concern/nieuw', lijf), false, JSON.stringify(lijf));
});
