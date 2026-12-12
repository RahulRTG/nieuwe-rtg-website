/* Bewaartermijn van identiteitsbewijs: besluit, accountcommit en wisplan.
   Dit is de bestaande KYC-regel uit de bewaarveger, met dezelfde instelbare
   termijn en betaalde relatie als bron. Hij kent geen live-posities, SOS,
   RTMail, operationele database of uurwekker. De bewaarveger blijft eigenaar
   van volgorde, herstel vooraf, enkele gelijktijdige ronde en totaaltelling.
   Fysiek wissen blijft uitsluitend bij verificatie-wiswerk na de accountcommit. */
'use strict';
const DAG = 86400000;
module.exports = function maakVerificatieBewaartermijn({ accounts, identiteitsmap,
  lidmaatschapTot, accountWerk, meldAccountFout, instel: I }) {
  /* ACCOUNTMUTATIES LOPEN HIER BUITEN EEN HTTP-VERZOEK, en in productie mocht
     dat niet: de identiteitscache commit alleen als deelnemer aan een
     PostgreSQL-transactie (accounts/transactie.js). Tot 27 september 2026 faalde
     deze AVG-wisregel daar dus bij elke ronde. accounts/achtergrond.js geeft
     hem een eigen transactie; buiten productie voert hij direct uit. */
  const alsAccount = accountWerk || accounts.achtergrondWerk || (fn => fn());
  const account = async (fn) => {
    try {
      await alsAccount(fn);
      return true;
    } catch (e) { meldAccountFout(e); return false; }
  };
  function leesDossier(id) {
    try { return accounts.getMemberState(id, { streng: true }) || {}; }
    catch (e) { meldAccountFout(e); return null; }
  }
  const lidTot = lidmaatschapTot || (() => 0);
  const wiswerk = require('./verificatie-wiswerk')({ accounts, identiteitsmap });

  async function wisDossier(u, md) {
    let taak;
    const bevestigd = await account(() => {
      delete md.selfie;
      taak = wiswerk.plan(u.id, md);
      accounts.wijzigVerificatie(u.id, { status: u.verified, docFilename: null,
        memberState: md, verwacht: u });
    });
    // De eigen accounttransactie moet eerst bevestigd zijn. Een leesfout,
    // gewijzigd dossier of mislukte COMMIT laat de oorspronkelijke bytes staan.
    return bevestigd ? wiswerk.verwerk(u.id, taak) : false;
  }

  return async function veegIdentiteitsbewijzen(t) {
    let dossiers = 0, klokGestart = 0;
    // 2. identiteitsbewijzen: een jaar na goedkeuring weg, afgewezen als vangnet
    for (const u of accounts.listByVerification('verified')) {
      const md = leesDossier(u.id);
      if (!md) continue;
      if (!md.geverifieerdOp) {
        md.geverifieerdOp = new Date(t).toISOString();
        if (await account(() => accounts.wijzigVerificatie(u.id, { status: u.verified,
          memberState: md, verwacht: u }))) klokGestart++;
        continue;
      }
      /* HET BEWIJS BLIJFT ZOLANG DE RELATIE LOOPT, EN GAAT DAARNA METEEN WEG.

         Twee besluiten van de eigenaar op 2 augustus 2026, in deze volgorde:
         "als ze hun pas verlengen met een jaar, dan weer een jaar" en daarna
         "op verzoek een jaar behouden, anders direct wissen".

         EINDE is het moment waarop de klantrelatie afloopt:
           - is er betaald, dan tot wanneer die betaling dekt (de laatste
             voldane termijn plus zijn maand; lidmaatschapTot rekent dat uit,
             en verlengen schuift het dus vanzelf op);
           - is er nooit betaald (de gratis app), dan valt het terug op de
             oorspronkelijke jaartermijn na de goedkeuring -- er is dan geen
             betaalde periode om te volgen.

         Loopt de relatie nog, dan blijft het bewijs staan. Is hij voorbij,
         dan is de kluis er klaar mee: DIRECT wissen. Alleen als er een
         vastgelegd bewaarverzoek ligt (md.bewaarVerzoek, met wie het vroeg en
         waarom) mag het nog een jaar na dat einde blijven. Zo is bewaren na
         afloop altijd een besluit met een naam eronder, en nooit de
         standaard. */
      const betaaldTot = lidTot(u.id) || 0;
      const goedgekeurdOp = Date.parse(md.geverifieerdOp);
      if (!betaaldTot && !Number.isFinite(goedgekeurdOp)) {
        meldAccountFout({ code: 'KYC_BEWAARDATUM_ONGELDIG' }); continue;
      }
      const einde = betaaldTot || (goedgekeurdOp + I.idDagen * DAG);
      const grens = md.bewaarVerzoek ? einde + I.idDagen * DAG : einde;
      if (t >= grens && (u.id_doc || md.selfie)) {
        if (await wisDossier(u, md)) dossiers++;
      }
    }
    for (const u of accounts.listByVerification('rejected')) {
      const md = leesDossier(u.id);
      if (!md) continue;
      if ((u.id_doc || md.selfie) && await wisDossier(u, md)) dossiers++;
    }

    return { dossiers, klokGestart };
  };
};
