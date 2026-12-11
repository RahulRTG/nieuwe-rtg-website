/* Voert uitsluitend stappen in het trainingsdossier uit. Afronding deelt de bestaande voortgangspoort en economische spelmotor. */
'use strict';
module.exports = ({ nu, bouwOp, GEEN_OPBOUW, economie, log, registreerUitkomst, werkDienstBij, DIENST_BONUS, speler, tekst, publiekeTaak, publiekeSpeler, save }) => {
  function rondTaakAf(key, p, taak) {
    taak.status = 'klaar';
    taak.voltooid = nu();
    if (!bouwOp(key, p, taak.punten, taak.punten >= 250 ? 2 : 1)) taak.feedback += ' ' + GEEN_OPBOUW;
    p.virtueelBudget += taak.punten * 25;
    taak.economischEffect = economie.registreerWerk(key, taak);
    taak.feedback += ' ' + taak.economischEffect.uitleg;
    log('taak-voltooid', key, taak.functieId + ' · ' + taak.punten + ' XP');
    registreerUitkomst(key, taak);
    if (taak.dagdienst) {
      const dienstBonus = werkDienstBij(key, p, taak);
      if (dienstBonus) taak.feedback += ' Dagdienst voltooid: ' + DIENST_BONUS.xp + ' bonus-XP en € ' + (DIENST_BONUS.virtueelBudget / 100) + ' virtueel kapitaal.';
    }
  }

  function taakActie(key, taakId, invoer) {
    const p = speler(key);
    const taak = p.taken.find(t => t.id === tekst(taakId, 100));
    if (!taak) return { status: 404, error: 'Dit dossier bestaat niet.' };
    if (taak.status !== 'bezig') return { status: 409, error: 'Dit dossier is al afgerond.', taak: publiekeTaak(taak) };
    const stap = taak.stappen[taak.stap];
    if (!stap || stap.soort !== 'formulier') return { status: 409, error: 'Open nu eerst het gevraagde RTG-scherm.', taak: publiekeTaak(taak) };
    invoer = invoer && typeof invoer === 'object' ? invoer : {};
    const schoon = {};
    for (const veld of stap.velden || []) {
      const waarde = invoer[veld.id];
      if (veld.type === 'vink') {
        if (veld.verplicht && waarde !== true) return { status: 400, error: 'Bevestig: ' + veld.label + '.' };
        schoon[veld.id] = waarde === true;
        continue;
      }
      const v = tekst(waarde, veld.max || 500);
      if (veld.verplicht && !v) return { status: 400, error: 'Vul in: ' + veld.label + '.' };
      if (veld.min && v.length < veld.min) return { status: 400, error: veld.label + ' is nog te kort om het dossier overdraagbaar te maken.' };
      if (Array.isArray(veld.opties) && !veld.opties.includes(v)) return { status: 400, error: 'Kies een geldige waarde voor ' + veld.label + '.' };
      schoon[veld.id] = v;
    }
    if (!Array.isArray(taak.dossier.werklog)) taak.dossier.werklog = [];
    taak.dossier.werklog.push({ stap: taak.stap + 1, invoer: schoon, at: nu(), synthetisch: true });
    taak.punten += 100;
    taak.feedback = stap.uitleg;
    taak.stap += 1;
    log('dossier-vastgelegd', key, taak.functieId + ' · stap ' + taak.stap);
    if (taak.stap >= taak.stappen.length) rondTaakAf(key, p, taak);
    save();
    return { ok: true, goed: true, feedback: taak.feedback, taak: publiekeTaak(taak), speler: publiekeSpeler(p) };
  }

  function taakAntwoord(key, taakId, keuze, stapNr) {
    const p = speler(key);
    const taak = p.taken.find(t => t.id === tekst(taakId, 100));
    if (!taak) return { status: 404, error: 'Deze opdracht bestaat niet.' };
    if (taak.status !== 'bezig') return { status: 409, error: 'Deze opdracht is al afgerond.', taak: publiekeTaak(taak) };
    /* EEN ANTWOORD HOORT BIJ EEN VRAAG. Het scherm stuurt de stap mee die het
       toonde; komt hetzelfde antwoord terug nadat het al telde (een herhaling
       na een afgebroken verbinding), dan was het voor de vorige vraag en niet
       voor de volgende. Zonder deze controle beantwoordde de herhaling stil de
       volgende vraag met dezelfde keuze (scripts/lib/voltooi/magnaat.js). */
    if (stapNr !== undefined && stapNr !== null && Number(stapNr) !== taak.stap) {
      return { status: 409, error: 'Dit antwoord is al verwerkt; de opdracht staat op de volgende vraag.', taak: publiekeTaak(taak) };
    }
    const stap = taak.stappen[taak.stap];
    if (stap.soort === 'software') {
      return { status: 409, error: 'Open eerst ' + stap.schermNaam + ' in het RTG OS.', taak: publiekeTaak(taak) };
    }
    if (stap.soort === 'formulier') return { status: 409, error: 'Vul de dossierhandeling in om verder te gaan.', taak: publiekeTaak(taak) };
    const gekozen = Number(keuze);
    if (!Number.isInteger(gekozen) || gekozen < 0 || gekozen >= stap.opties.length) {
      return { status: 400, error: 'Kies één van de getoonde antwoorden.' };
    }
    const goed = gekozen === stap.juist;
    taak.punten += goed ? 100 : 25;
    taak.feedback = (goed ? 'Sterk. ' : 'Bijna. ') + stap.uitleg;
    taak.stap += 1;
    if (taak.stap >= taak.stappen.length) rondTaakAf(key, p, taak);
    save();
    return { ok: true, goed, feedback: taak.feedback, taak: publiekeTaak(taak), speler: publiekeSpeler(p) };
  }

  function taakHandeling(key, taakId, handeling) {
    const p = speler(key);
    const taak = p.taken.find(t => t.id === tekst(taakId, 100));
    if (!taak) return { status: 404, error: 'Deze opdracht bestaat niet.' };
    if (taak.status !== 'bezig') return { status: 409, error: 'Deze opdracht is al afgerond.', taak: publiekeTaak(taak) };
    const stap = taak.stappen[taak.stap];
    if (!stap || stap.soort !== 'software') return { status: 409, error: 'Beantwoord nu de operationele keuze in het dossier.', taak: publiekeTaak(taak) };
    handeling = tekst(handeling, 100);
    if (handeling !== stap.doel) {
      return { status: 400, error: 'Dit dossier vraagt om ' + stap.schermNaam + ', niet om een ander scherm.', taak: publiekeTaak(taak) };
    }
    taak.punten += 75;
    taak.feedback = stap.uitleg;
    taak.stap += 1;
    log('software-gebruikt', key, taak.functieId + ' via ' + handeling);
    save();
    return { ok: true, goed: true, feedback: taak.feedback, taak: publiekeTaak(taak), speler: publiekeSpeler(p) };
  }

  return { taakActie, taakAntwoord, taakHandeling };
};
