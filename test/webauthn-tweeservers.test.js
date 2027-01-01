/* EEN PASSKEY HOORT BIJ HET ACCOUNT, NIET BIJ DE SERVER WAAR HIJ IS GEMAAKT.

   Inloggen zonder naam: het toestel wijst zelf aan van wie het is, en de server zoekt de sleutel in de lijst van dat
   account. Die lijst is gedeeld; wat een andere server zojuist bewaarde, telt dus meteen. Twee servers zijn hier twee
   keer dezelfde module op dezelfde gegevens, met een toestel dat echt ondertekent (./webauthn-authenticator.js).
   Draai los: node --test test/webauthn-tweeservers.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakWebauthn } = require('../server/kern/webauthn');
const { maakAuthenticator, b64u } = require('./webauthn-authenticator');

const OORSPRONG = 'https://rtg.test', GAST = 'rtg.test', DOEL = 'passkey-nieuw';
const leden = { 7: { id: 7, codename: 'ZEVEN' }, 8: { id: 8, codename: 'ACHT' } };

function opzet(opslaan = () => {}) {
  const data = {};
  const db = { data, writable: true };
  const bewerkCollectie = require('../server/db/collectie-bewerken')({ store: 'json', db,
    saveDuurzaam: () => { opslaan(); return { duurzaam: true }; } });
  const server = () => maakWebauthn({ db, bewerkCollectie, schoon: String,
    accounts: { getUserById: (id) => leden[id] || null, findByLogin: () => null } });
  const registreer = async (s, lid, toestel) => {
    const { opties } = await s.webauthnRegOpties(lid, GAST, DOEL);
    toestel.gebruiker = opties.user.id;
    return s.webauthnRegMaak(lid, toestel.registratieAntwoord(opties.challenge, OORSPRONG), 'Telefoon', OORSPRONG, GAST, DOEL);
  };
  let teller = 0;
  const open = async (s, toestel, handvat) => {
    const { opties, ceremonie } = await s.webauthnLoginOpties('', GAST);
    const antwoord = toestel.loginAntwoord(opties.challenge, OORSPRONG, ++teller, { gebruiker: handvat || toestel.gebruiker });
    const r = await s.webauthnLoginMaak('', ceremonie, antwoord, OORSPRONG, GAST);
    return r.user ? r.user.codename : r.status;
  };
  return { data, een: server(), twee: server(), registreer, open, toestel: () => maakAuthenticator(GAST) };
}

test('wat op de ene server is gemaakt, opent op de andere, en wat daar is weggehaald, opent nergens meer', async () => {
  const w = opzet(), eerste = w.toestel(), tweede = w.toestel();
  assert.equal((await w.registreer(w.een, leden[7], eerste)).status, 200);
  assert.equal(await w.open(w.twee, eerste), 'ZEVEN');   // de andere server heeft de lijsten nu al eens gelezen
  assert.equal((await w.registreer(w.een, leden[8], tweede)).status, 200);
  assert.equal(await w.open(w.twee, tweede), 'ACHT');
  assert.equal(w.een.webauthnWeg(leden[8], b64u(tweede.credId)).laatste, true);
  assert.equal(await w.open(w.twee, tweede), 401);
  assert.equal(await w.open(w.twee, eerste), 'ZEVEN');
});

test('wat het toestel over zichzelf zegt is een aanwijzing: de sleutel moet bij dat account horen', async () => {
  const w = opzet(), toestel = w.toestel(), ander = w.toestel();
  await w.registreer(w.een, leden[7], ander);
  await w.registreer(w.een, leden[8], toestel);
  for (const handvat of [ander.gebruiker, b64u('rtg-999'), b64u('rtg-constructor'), b64u('rtg-__proto__'), b64u('8'), '%%', 12, {}, ['rtg-8']])
    assert.equal(await w.open(w.een, toestel, handvat), 401, JSON.stringify(handvat));
  assert.equal(await w.open(w.een, w.toestel(), ander.gebruiker), 401, 'een vreemde sleutel met het handvat van een lid');
  assert.deepEqual([await w.open(w.een, toestel), await w.open(w.een, ander)], ['ACHT', 'ZEVEN']);
});

test('dezelfde sleutel staat bij een account; is het vastleggen niet doorgegaan, dan kan hij alsnog', async () => {
  const w = opzet(), toestel = w.toestel();
  assert.equal((await w.registreer(w.een, leden[7], toestel)).status, 200);
  for (const s of [w.een, w.twee]) assert.equal((await w.registreer(s, leden[8], toestel)).status, 409);
  assert.deepEqual(Object.keys(w.data.webauthn), ['7'], 'een weigering laat niets achter');
  delete w.data.webauthn['7'];   // zoals de opslag het werk van een geweigerd verzoek terugdraait
  assert.equal((await w.registreer(w.een, leden[7], toestel)).status, 200);
  assert.equal(await w.open(w.een, toestel), 'ZEVEN');
});

for (const weg of ['login', 'stapop', 'pin', 'zwaar']) {
  test('intrekking tijdens verificatie sluit de lopende passkeyceremonie: ' + weg, async () => {
    const w = opzet(), toestel = w.toestel(), u = leden[7], s = w.een;
    assert.equal((await w.registreer(s, u, toestel)).ok, true);
    const poort = weg === 'pin' ? s.pinBeveiliging : s.zwaarBeveiliging;
    const actie = weg === 'pin' ? 'rtg-pin-vernieuw' : 'passkey-weg';
    const start = weg === 'login' ? await s.webauthnLoginOpties('', GAST) :
      weg === 'stapop' ? await s.webauthnStapOpOpties(u, GAST, 'concrete-handeling') :
        await poort.opties(u, actie, 'eigen-sessie', GAST);
    const antwoord = toestel.loginAntwoord(start.opties.challenge, OORSPRONG, 1, { gebruiker: toestel.gebruiker });
    const lopend = weg === 'login' ? s.webauthnLoginMaak('', start.ceremonie, antwoord, OORSPRONG, GAST) :
      weg === 'stapop' ? s.webauthnStapOpMaak(u, start.ceremonie, antwoord, OORSPRONG, GAST, 'concrete-handeling') :
        poort.maak(u, actie, 'eigen-sessie', start.ceremonie, antwoord, OORSPRONG, GAST);
    assert.equal((await w.twee.webauthnWeg(u, b64u(toestel.credId))).ok, true);
    const uit = await lopend;
    assert.equal(uit.status, 401, 'geen vrijgave na intrekking op de gedeelde stand');
    assert.equal(uit.ok, undefined);
    assert.deepEqual(w.data.webauthn[u.id], [], 'de oude credential keert niet terug');
  });
}


test('een mislukte duurzame tellercommit levert geen passkeylogin of halve teller op', async () => {
  let storing = false;
  const w = opzet(() => { if (storing) throw Error('duurzame schijf weigert'); });
  const toestel = w.toestel();
  assert.equal((await w.registreer(w.een, leden[7], toestel)).ok, true);
  const voor = JSON.stringify(w.data);
  const start = await w.een.webauthnLoginOpties('', GAST);
  storing = true;
  await assert.rejects(w.een.webauthnLoginMaak('', start.ceremonie,
    toestel.loginAntwoord(start.opties.challenge, OORSPRONG, 1, { gebruiker: toestel.gebruiker }), OORSPRONG, GAST), /duurzame schijf weigert/);
  assert.equal(JSON.stringify(w.data), voor);
});
