/* ============================================================================
   HET JOURNAAL VAN HET MARKETINGTEAM -- wat er namens een zaak is besloten.

   Elke dossierversie, elk voorstel en elk besluit op de balie krijgt hier een
   regel. Het journaal hangt aan de hashketen van het huis (server/lib/keten.js):
   wie achteraf een regel wijzigt of midden uit het journaal haalt, breekt de
   keten op een aanwijsbaar punt. Dat is de bedoeling: de vraag "wie heeft dit
   namens ons de deur uit laten gaan" moet over een jaar nog hetzelfde antwoord
   hebben.

   WAT DIT NIET IS, en het staat er met opzet bij (zie de kop van lib/keten.js):
   het houdt STILLE wijziging tegen, niet een beheerder die de hele keten opnieuw
   uitrekent, en het merkt niet als de nieuwste regels zijn weggegooid. Daarvoor
   moet de top naar buiten, en dat gebeurt hier nog niet.

   Het journaal bewaart geen concepttekst, alleen een vingerafdruk ervan: de
   tekst staat op de balie, en een tweede kopie is een tweede waarheid. De keten
   wordt aangereikt door ./index.js, niet hier opgehaald. */
'use strict';

const crypto = require('crypto');
const { datum } = require('../../lib/klok');

const MAX = 2000;

module.exports = ({ db, keten }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/marketing/journaal', bezit: { marketingjournaal: 'kaart' } });

  const afdruk = (tekst) => crypto.createHash('sha256').update(String(tekst || '')).digest('hex').slice(0, 16);

  /* Schrijft geen save(): de aanroeper slaat een keer op, met zijn eigen wijziging. */
  function noteer(code, regel) {
    const alles = eigen.bak('marketingjournaal');
    const rij = (alles[code] = alles[code] || []);
    return keten.noteerIn(rij, { ...regel, op: datum().toISOString() }, MAX);
  }

  function stand(code) {
    const rij = eigen.kijk('marketingjournaal')[code] || [];
    const v = keten.verifieer(rij);
    return { regels: rij.length, top: keten.top(rij), klopt: !!(v && v.ok) };
  }

  return { noteer, stand, afdruk };
};
