/* Wachtwoordonderhoud en sessie-intrekking voor een bestaand account.
   Een hash opwaarderen is een andere handeling dan het wachtwoord wijzigen.
   De token- en herstelbewijscontrole blijven bij tokens en herstel. */
'use strict';
const S = require('./state');
const kluis = require('./kluis');
const mirror = require('./mirror');

module.exports = (getUserById) => {
  /* Het schrijven zelf, los van waar de hash vandaan komt. Twee kopieen van deze
     UPDATE lopen uiteen zodra de sessiegrens verandert (LAT.md regel 4). */
  function zetWachtwoordHash(userId, hash) {
    // ook hier de sessiegrens, en om dezelfde reden als in tokens.js setPassword:
    // twee wegen naar hetzelfde wachtwoord horen niet twee verschillende dingen
    // met de lopende sessies te doen
    S.zin('UPDATE users SET password_hash = ?, reset_hash = NULL, reset_expires = NULL, sessies_vanaf = ? WHERE id = ?')
      .run(hash, Date.now(), userId);
    mirror.markUser(userId);
    return getUserById(userId);
  }
  /* ALLEEN DE SESSIEGRENS VERZETTEN, zonder aan het wachtwoord te komen.

     Nodig voor het eigenaarsherstel (kern/eigenaarherstel.js): wie met een quorum
     terugkomt, moet de sessies van wie dan ook kunnen doorsnijden -- een herstel
     dat de sessie van de indringer laat staan, herstelt niets. Het wachtwoord
     hoort daar NIET bij: dat is een tweede handeling met een eigen bewijslast, en
     ze hier samenvoegen zou betekenen dat een herstel stilzwijgend ook het
     wachtwoord vervangt.

     Zelfde kolom en dezelfde betekenis als in zetWachtwoordHash, met opzet: twee
     manieren om sessies te verlopen zouden op een dag twee verschillende
     antwoorden geven op "vanaf wanneer telt een token niet meer". */
  function zetSessiegrens(userId) {
    S.zin('UPDATE users SET sessies_vanaf = ? WHERE id = ?').run(Date.now(), userId);
    mirror.markUser(userId);
    return getUserById(userId);
  }
  /* DE DEMO IS VOORBIJ, en dit account bestond toen al (kern/initdata/demo-accounts.js). Elke sessie van
     toen vervalt. Een wachtwoord dat de demostart zette opent niets meer: wat er dan komt te staan is
     geen hash, en dan faalt de controle dicht (./wachtwoord.js leesHash). Een wachtwoord dat de eigenaar
     daarna zelf koos blijft, anders sluit dit hem van zijn eigen draaiende server buiten. Geeft terug of
     het wachtwoord dicht ging; een nieuw zetten gaat via "wachtwoord vergeten". */
  const GESLOTEN = 'gesloten';
  function sluitDemo(userId) {
    const { password_hash: hash } = getUserById(userId);
    const dicht = hash === GESLOTEN || kluis.wachtwoordUitDemo(hash);
    if (dicht) zetWachtwoordHash(userId, GESLOTEN); else zetSessiegrens(userId);
    return dicht;
  }
  /* Wachtwoord zetten zonder await, voor het opstart-seed; verder gelijk aan
     setPassword. Blokkeren kan daar geen kwaad: dit draait voor 'listen'. */
  function setPasswordSync(userId, password) {
    return zetWachtwoordHash(userId, kluis.hashPasswordSync(password));
  }
  /* Alleen voor de demo-seed: de eigenaar krijgt bij elke start zijn bekende
     wachtwoord terug. Zie kluis.zaaiHash. */
  function setPasswordZaai(userId, password) {
    return zetWachtwoordHash(userId, kluis.zaaiHash(password));
  }

  /* DE HASH OPWAARDEREN ZONDER IEMAND UIT TE LOGGEN.

     Lijkt op setPassword en mist met opzet een ding: `sessies_vanaf`. Daar hoort
     dat wel -- wie zijn wachtwoord WIJZIGT gooit elke sessie eruit. Hier is het
     wachtwoord onveranderd en gaan alleen de scrypt-kosten omhoog (zie
     ./wachtwoord.js); zou dit sessies_vanaf zetten, dan vloog elk lid met een
     oude hash er bij zijn volgende inlog overal uit en voelde een stille
     verbetering als een storing. reset_hash blijft er om dezelfde reden af.

     De klaartekst is er alleen bij een GESLAAGDE inlog; daarom staat de aanroep
     daar en nergens anders. */
  async function vernieuwWachtwoordHash(userId, password) {
    const u = getUserById(userId);
    if (!u || !kluis.moetVernieuwen(u.password_hash)) return false;
    const hash = await kluis.hashPassword(password);
    if (require('./transactie').bezetDoorAnder()) return false; // een verbetering mag de inlog niet laten zakken
    // De hash is buiten de SQLite-schrijfzin berekend. Een ondertussen gezet
    // wachtwoord mag nooit door deze verbetering worden teruggedraaid. Alleen
    // de exact gelezen oude hash mag nog worden vervangen; anders is dit niets.
    const info = S.zin('UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ?')
      .run(hash, userId, u.password_hash);
    if (!info.changes) return false;
    mirror.markUser(userId);
    return true;
  }

  return { zetSessiegrens, sluitDemo, setPasswordSync, setPasswordZaai, vernieuwWachtwoordHash };
};
