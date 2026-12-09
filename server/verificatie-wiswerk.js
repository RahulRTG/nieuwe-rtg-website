/* Het wisvoornemen woont versleuteld in hetzelfde accountdossier als het
   KYC-besluit. Een na-commithaak versnelt alleen: na een crash hervat de
   bewaarveger dezelfde opdracht. Geen aparte waarheid of verloren timer. */
'use strict';
const crypto = require('crypto');
const context = require('./db/verzoekcontext');

module.exports = function maakWiswerk({ accounts, identiteitsmap }) {
  function plan(id, md, behoud = []) {
    md.verificatieWiswerk = { id: crypto.randomUUID(),
      bestanden: identiteitsmap.planWissen(id).filter(b => !behoud.includes(b.naam)) };
    return md.verificatieWiswerk.id;
  }
  async function verwerk(id, verwacht) {
    return context.zonder(async () => {
      try {
        const md = accounts.getMemberState(id, { streng: true }) || {}, taak = md.verificatieWiswerk;
        if (!taak || (verwacht && taak.id !== verwacht)) return false;
        const user = accounts.getUserById(id);
        if (!user) return false;
        if (taak.bestanden.some(b => b.naam === user.id_doc || b.naam === md.selfie))
          throw new Error('Een te wissen bestand is opnieuw in gebruik.');
        identiteitsmap.wisGepland(id, taak.bestanden);
        return await accounts.achtergrondWerk(() => accounts.wijzigMemberState(id, huidig => {
          if (huidig.verificatieWiswerk?.id !== taak.id) return { bewaar: false, waarde: false };
          delete huidig.verificatieWiswerk;
          return { bewaar: true, waarde: true };
        }));
      } catch (e) {
        // Geen succesclaim: de duurzame opdracht blijft staan voor herstel.
        console.error('[KYC-wiswerk] opdracht wacht op herstel:', String(e.code || e.message));
        return false;
      }
    });
  }
  async function naBesluit(id, taakId) {
    if (!context.haakNaCommit(() => verwerk(id, taakId))) await verwerk(id, taakId);
  }
  async function hervat() {
    let afgerond = 0;
    for (const id of accounts.verificatieWiswerk()) if (await verwerk(id)) afgerond++;
    return afgerond;
  }
  async function ruimRestanten() {
    let afgerond = 0;
    for (const id of identiteitsmap.eigenaars()) {
      try {
        const voor = accounts.getUserById(id);
        // Afwezig in een cache is geen autoritatief account-wisbesluit.
        if (!voor) continue;
        const md = accounts.getMemberState(id, { streng: true }) || {};
        if (md.verificatieWiswerk) continue;
        const taak = plan(id, md, [voor.id_doc, md.selfie]);
        if (!md.verificatieWiswerk.bestanden.length) continue;
        // Deze commit sluit ook een upload uit die de bytes al schreef maar
        // nog op de oude accountrij werkt. Pas daarna mogen die bytes weg.
        await accounts.achtergrondWerk(() => accounts.wijzigVerificatie(id,
          { status: voor.verified, memberState: md, verwacht: voor }));
        if (await verwerk(id, taak)) afgerond++;
      } catch (e) {
        console.error('[KYC-wiswerk] restanten wachten op herstel:', String(e.code || e.message));
      }
    }
    return afgerond;
  }
  async function herstel() {
    return (await hervat()) + (await ruimRestanten());
  }
  return { plan, naBesluit, hervat, verwerk, ruimRestanten, herstel };
};
