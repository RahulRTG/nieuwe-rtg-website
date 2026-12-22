'use strict';
/* Gedeelde opstelling voor de sleutelwoordentoetsen: de echte modules, het echte
   gedeelde slot, echte scrypt op de kosten van productie en de echte afleiding van
   de zegelsleutel. Alleen de accounttabel is een kaartje in het geheugen. */
const crypto = require('node:crypto');
const { maakSleutelwoorden } = require('../../server/kern/sleutelwoorden');
const { maakPinSlot } = require('../../server/pinslot');
const { afleidSleutel } = require('../../server/accounts/kluis');
const { geheimkosten, SCRYPT_N, SCRYPT_R, SCRYPT_P } = require('../../server/accounts/wachtwoord');

const WOORDEN = ['lavendel', 'kompas', 'orkaan', 'veranda'];

/* `users`: inlognaam -> { id }. `db`, `geheim` en `slot` zijn mee te geven om een
   tweede start na te doen. De collectietransactie is die van een lokale opslag:
   een kopie, en pas terugzetten als er iets veranderde. */
function maakProef({ users = {}, db = { data: {} }, geheim = crypto.randomBytes(32).toString('hex'), beveilig, slot } = {}) {
  const meldingen = [];
  slot = slot || maakPinSlot({ beveilig: beveilig || { meld: (...a) => meldingen.push(a) } });
  const accounts = {
    findByLogin: (login) => users[String(login || '').toLowerCase().trim()] || null,
    sleutelVoor: (doel) => afleidSleutel(geheim, doel), geheimkosten
  };
  const bewerkCollectie = (naam, werk) => {
    const kopie = JSON.parse(JSON.stringify(db.data[naam] || {}));
    const uit = werk(kopie);
    if (JSON.stringify(kopie) !== JSON.stringify(db.data[naam] || {})) { db.data[naam] = kopie; tel.commits++; }
    return uit;
  };
  const tel = { commits: 0 };
  const sw = maakSleutelwoorden({ db, save: () => {}, crypto, accounts, slot, bewerkCollectie });
  return { sw, db, slot, accounts, geheim, meldingen, tel, bewerkCollectie };
}

/* Schrijf mee wat er tijdens `werk` echt aan scrypt gerekend wordt: welke kosten
   (N r p), in welke volgorde. Dezelfde reeks is dezelfde rekentijd; een gelijk
   aantal of een gelijk gewicht is dat niet. De berekening zelf gaat gewoon door. */
async function telScrypt(werk) {
  const echt = crypto.scrypt, reeks = [];
  crypto.scrypt = (w, zout, lengte, o, klaar) => { reeks.push([o.N, o.r, o.p].join(' ')); return echt(w, zout, lengte, o, klaar); };
  try { return { uit: await werk(), aantal: reeks.length, reeks }; }
  finally { crypto.scrypt = echt; }
}

/* Een rij zoals die er tot nu toe lag: de kale scrypt-uitkomst op N=16384. */
const oudeRij = (woorden = WOORDEN) => ({ at: '2026-09-01T10:00:00.000Z', woorden: woorden.map((w) => {
  const zout = crypto.randomBytes(16);
  return { zout: zout.toString('base64'), hash: crypto.scryptSync(w, zout, 32, { N: 16384, r: 8, p: 1 }).toString('base64') };
}) });

const NU = [SCRYPT_N, SCRYPT_R, SCRYPT_P].join(' '), TOEN = '16384 8 1';

/* Welke posities Rahul in zijn zin vraagt, als plek in WOORDEN. */
const ORD = ['eerste', 'tweede', 'derde', 'vierde'];
const gevraagd = (tekst) => [...String(tekst).matchAll(/eerste|tweede|derde|vierde/g)].map(m => ORD.indexOf(m[0]));

module.exports = { WOORDEN, maakProef, telScrypt, oudeRij, gevraagd, NU, TOEN };
