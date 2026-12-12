/* De dagelijkse synthetische dossiers en hun eenmalige afronding. Voortgang loopt uitsluitend via de meegegeven 18+-poort. */
'use strict';
module.exports = ({ crypto, nu, DAG, STEDEN, WERELDGEBEURTENISSEN, catalogus, opId, DIENST_BONUS, tekst, log, save, bouwOp }) => {
  const datumSleutel = tijd => new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date(tijd));

  function hashGetal(waarde) {
    return parseInt(crypto.createHash('sha256').update(String(waarde)).digest('hex').slice(0, 8), 16);
  }

  function gebeurtenisVandaag(tijd = nu()) {
    const dagNr = Math.floor(tijd / DAG);
    const bron = WERELDGEBEURTENISSEN[dagNr % WERELDGEBEURTENISSEN.length];
    const stad = STEDEN.find(s => s.id === bron.stadId);
    return Object.assign({}, bron, { stad: stad ? stad.naam : bron.stadId });
  }

  function dienstDossiers(key, datum, gebeurtenis) {
    const rang = catalogus.slice().sort((a, b) =>
      hashGetal(key + datum + a.id) - hashGetal(key + datum + b.id));
    const gekozen = [];
    const primair = rang.find(c => c.spelvorm === gebeurtenis.spelvorm) || rang[0];
    if (primair) gekozen.push(primair);
    for (const c of rang) {
      if (gekozen.length >= 3) break;
      if (gekozen.some(x => x.id === c.id)) continue;
      if (gekozen.some(x => x.categorie === c.categorie)) continue;
      gekozen.push(c);
    }
    for (const c of rang) {
      if (gekozen.length >= 3) break;
      if (!gekozen.some(x => x.id === c.id)) gekozen.push(c);
    }
    return gekozen.map((c, index) => ({
      functieId: c.id, status: 'open', volgorde: index + 1, taakId: null, voltooid: null
    }));
  }

  function publiekeDienst(dienst) {
    if (!dienst) return null;
    const gebeurtenis = WERELDGEBEURTENISSEN.find(g => g.id === dienst.gebeurtenisId) || gebeurtenisVandaag();
    const stad = STEDEN.find(s => s.id === gebeurtenis.stadId);
    const dossiers = (dienst.dossiers || []).map(d => {
      const c = opId[d.functieId];
      return c ? {
        functieId: c.id, naam: c.naam, categorie: c.categorie, spelvorm: c.spelvorm,
        veiligheidsniveau: c.veiligheidsniveau, software: c.software,
        status: d.status, volgorde: d.volgorde, voltooid: d.voltooid || null
      } : null;
    }).filter(Boolean);
    return {
      datum: dienst.datum,
      titel: 'Dagdienst · ' + dienst.datum.split('-').reverse().join('-'),
      gebeurtenis: Object.assign({}, gebeurtenis, { stad: stad ? stad.naam : gebeurtenis.stadId }),
      dossiers,
      doel: dossiers.length,
      voltooid: dossiers.filter(d => d.status === 'klaar').length,
      bonus: Object.assign({}, DIENST_BONUS),
      bonusOntvangen: !!dienst.bonusOntvangen
    };
  }

  function zorgDienst(key, p) {
    const datum = datumSleutel(nu());
    if (p.dienst && p.dienst.datum === datum && Array.isArray(p.dienst.dossiers)) return p.dienst;
    const gebeurtenis = gebeurtenisVandaag();
    p.dienst = {
      datum, gebeurtenisId: gebeurtenis.id,
      dossiers: dienstDossiers(tekst(key, 100), datum, gebeurtenis),
      bonusOntvangen: false, gemaakt: nu()
    };
    log('dienst-geopend', key, gebeurtenis.titel + ' · ' + p.dienst.dossiers.length + ' dossiers');
    save();
    return p.dienst;
  }

  function maakDossier(key, c, dienst) {
    const datum = dienst.datum;
    const getal = hashGetal(key + datum + c.id);
    const codenamen = ['Zilveren Valk', 'Noordelijke Ster', 'Amberen Vos', 'Blauwe Reiger', 'Stille Atlas', 'Gouden Ibis'];
    const gebeurtenis = publiekeDienst(dienst).gebeurtenis;
    const uur = 9 + (getal % 9);
    const minuut = ['00', '15', '30', '45'][Math.floor(getal / 9) % 4];
    const inzet = {
      planning: '€ ' + (900 + (getal % 41) * 75).toLocaleString('nl-NL') + ' virtuele reiswaarde',
      controle: '€ ' + (1200 + (getal % 61) * 100).toLocaleString('nl-NL') + ' synthetisch signaal',
      gesprek: 4 + (getal % 13) + ' open serviceberichten',
      impact: 35 + (getal % 166) + ' deelnemers in de spelproef',
      operatie: 3 + (getal % 18) + ' betrokken werkplekken',
      puzzel: 2 + (getal % 7) + ' gekoppelde processtappen'
    }[c.spelvorm];
    return {
      referentie: 'MW-' + datum.replace(/-/g, '') + '-' + String(getal % 10000).padStart(4, '0'),
      synthetisch: true,
      codenaam: c.spelvorm === 'impact' ? 'Doelgroep ' + String.fromCharCode(65 + (getal % 6)) : codenamen[getal % codenamen.length],
      stad: gebeurtenis.stad,
      tijdvenster: 'Vandaag vóór ' + String(uur).padStart(2, '0') + ':' + minuut,
      inzet,
      onderwerp: c.naam,
      aanleiding: gebeurtenis.titel
    };
  }

  function werkDienstBij(key, p, taak) {
    const dienst = p.dienst;
    if (!dienst || dienst.datum !== datumSleutel(taak.voltooid || nu())) return false;
    const dossier = dienst.dossiers.find(d => d.functieId === taak.functieId && d.status !== 'klaar');
    if (dossier) {
      dossier.status = 'klaar';
      dossier.taakId = taak.id;
      dossier.voltooid = taak.voltooid;
    }
    const klaar = dienst.dossiers.length > 0 && dienst.dossiers.every(d => d.status === 'klaar');
    if (!klaar || dienst.bonusOntvangen) return false;
    dienst.bonusOntvangen = true;
    dienst.afgerond = nu();
    bouwOp(key, p, DIENST_BONUS.xp, DIENST_BONUS.reputatie);
    p.virtueelBudget += DIENST_BONUS.virtueelBudget;
    p.dienstenVoltooid = (p.dienstenVoltooid || 0) + 1;
    log('dienst-voltooid', key, dienst.datum + ' · bonus ' + DIENST_BONUS.xp + ' XP');
    return true;
  }

  return { gebeurtenisVandaag, publiekeDienst, zorgDienst, maakDossier, werkDienstBij };
};
