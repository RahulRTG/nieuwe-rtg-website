/* DE MARKETINGOCHTEND (MARKETING.md par. 1.3) -- een LEZING op wat er al staat.

   Het schema eindigt in "what you see every morning". Dit is die kaart voor de
   manager van een zaak, in dezelfde vorm als de ochtendkaart van het personeel
   (kern/ochtendkaart.js): een kop en regels met een graad.

   DRIE REGELS DIE NIET MOGEN SNEUVELEN.

   1. Deze module BEZIT NIETS EN SCHRIJFT NIETS. Elke regel komt uit de balie en
      het journaal (./balie.js, ./journaal.js), en sinds de Analytics Loop
      (MARKETING.md par. 0.7) uit de dagcijfers die de routelaag aanreikt
      (`cijfers`, uit de smalle ingang opzet/kanalentoegang.js). Er is geen
      eigen collectie en geen save; lezen schept niets.
   2. "Alles loopt" staat er alleen als ELKE regel GEMETEN is en geen enkele
      aandacht vraagt. Wat nog niet op de ochtend is aangesloten (de tellingen
      van site en Salon, nieuwe aanvragen, de omzet uit bedrijfsmaat) staat er
      als `onbekend` met die reden -- nooit als een nul, want een nul is een
      meting en dit is er geen. Zolang er zo'n regel is, zegt de kop wat hij
      niet kon nakijken.
   3. De kaart STELT NIETS VOOR. Hij zegt wat er wacht en wat er gebeurde; een
      voorstel maakt alleen een agent, op verzoek van de manager.

   "Gisteren" is de kalenderdag in de huiszone (kern/tijdzone.js), dezelfde
   klok als de ochtendkaart van het personeel. Een goedgekeurd voorstel naar
   `extern` is geen mislukking: RTG koppelt geen extern platform (par. 3.1), dus
   dat staat apart als "klaar om zelf te plaatsen". */
'use strict';

const tijdzone = require('../tijdzone');
const klok = require('../../lib/klok');

const NAAM = { salon: 'De Salon', website: 'de website', rtmail: 'RTMAIL', extern: 'extern', kansen: 'Werk OS', projecten: 'Werk OS' };
const { ZELF_UITGANGEN } = require('./vorm');

/* Wat de ochtend uit het schema nog meer belooft. Zonder aangereikte cijfers
   staan deze regels er als `onbekend`; met cijfers worden ze gemeten. */
const NIET_AANGESLOTEN = Object.freeze([
  { id: 'bereik', wat: 'Tellingen van site en Salon', reden: 'nog niet op de marketingochtend aangesloten' },
  { id: 'aanvragen', wat: 'Nieuwe aanvragen en boekingen', reden: 'nog niet op de marketingochtend aangesloten' },
  { id: 'omzet', wat: 'Omzet uit bedrijfsmaat', reden: 'nog niet op de marketingochtend aangesloten' }
]);

const euro = (n) => '€ ' + (Math.round((Number(n) || 0) * 100) / 100).toFixed(2).replace('.', ',');

/* De drie regels uit de dagcijfers van gisteren. De Salon telt geen bereik per
   dag; dat staat erbij in plaats van als nul. */
function cijferRegels(c) {
  const s = c.site;
  return [
    s
      ? { id: 'bereik', graad: 'gemeten', aandacht: false, aantal: s.geopend,
        tekst: 'Gisteren werd uw site ' + s.geopend + ' keer geopend en stond hij ' + s.verschenen + ' keer in de zoekresultaten van de RTG-browser' +
          (s.online ? '' : ' (hij staat niet online)') + '. Bereik op De Salon wordt niet per dag geteld.' }
      : { id: 'bereik', graad: 'gemeten', aandacht: false, aantal: 0,
        tekst: 'Uw zaak heeft nog geen website op het RTG-web; er is geen sitebereik te tellen. Bereik op De Salon wordt niet per dag geteld.' },
    { id: 'aanvragen', graad: 'gemeten', aandacht: false, aantal: c.binnen,
      tekst: c.binnen ? 'Gisteren kwamen er ' + c.binnen + ' boekingen en bestellingen binnen.' : 'Gisteren kwam er geen boeking of bestelling binnen.' },
    { id: 'omzet', graad: 'gemeten', aandacht: false, bedrag: c.omzet,
      tekst: 'Gisteren is er ' + euro(c.omzet) + ' betaald, zonder wat werd terugbetaald.' }
  ];
}

module.exports = ({ balie, vandaag, cijfers, extra }) => {
  const dagVan = (t) => tijdzone.datumIn(t instanceof Date ? t : new Date(t));
  const nu = vandaag || (() => dagVan(klok.datum()));

  function lees(code) {
    const l = balie.lijst(code);
    const dag = nu();
    const gisteren = tijdzone.plusDagen(dag, -1);
    const voorstellen = l.voorstellen || [];
    const wacht = voorstellen.filter((v) => v.status === 'wacht');
    const besloten = voorstellen.filter((v) => v.besluit && v.besluit.op && dagVan(v.besluit.op) === gisteren);
    const goed = besloten.filter((v) => v.status === 'goedgekeurd');
    const uit = goed.filter((v) => v.uitgevoerd && ['geplaatst', 'bezorgd'].includes(v.afhandeling));
    const concepten = goed.filter((v) => v.uitgevoerd && v.afhandeling === 'concept');
    const onduidelijk = goed.filter((v) => v.uitgevoerd && !['concept', 'geplaatst', 'bezorgd', 'gepland', 'geboekt'].includes(v.afhandeling));
    const zelf = goed.filter((v) => !v.uitgevoerd && ZELF_UITGANGEN.includes(v.uitgang));
    const mis = goed.filter((v) => !v.uitgevoerd && !ZELF_UITGANGEN.includes(v.uitgang));
    const afgewezen = besloten.filter((v) => v.status === 'afgewezen');

    const regels = [];
    /* oudste eerst: de lijst van de balie staat nieuwste-eerst */
    const oudste = wacht.length ? wacht[wacht.length - 1] : null;
    regels.push({
      id: 'wacht', graad: 'gemeten', aandacht: wacht.length > 0, aantal: wacht.length,
      tekst: wacht.length
        ? wacht.length + (wacht.length === 1 ? ' voorstel wacht' : ' voorstellen wachten') + ' op uw besluit; het oudste sinds ' + dagVan(oudste.op) + '.'
        : 'Er wacht niets op uw besluit.'
    });
    regels.push({
      id: 'gisteren', graad: onduidelijk.length ? 'onbekend' : 'gemeten', aandacht: false, aantal: uit.length,
      tekst: uit.length
        ? 'Gisteren ging naar buiten: ' + uit.map((v) => NAAM[v.uitgang] || v.uitgang).join(', ') + '.'
        : onduidelijk.length ? 'Van gisteren is geen publicatie of verzending bevestigd.' : 'Gisteren ging er niets via de balie naar buiten.',
      items: uit.map((v) => ({ id: v.id, uitgang: v.uitgang, uitkomst: v.uitkomst || null }))
    });
    if (concepten.length) regels.push({
      id: 'klaargezet', graad: 'gemeten', aandacht: false, aantal: concepten.length,
      tekst: concepten.length + (concepten.length === 1 ? ' concept is' : ' concepten zijn') + ' gisteren klaargezet; nog niet gepubliceerd of verzonden.',
      items: concepten.map(v => ({ id: v.id, uitgang: v.uitgang, uitkomst: v.uitkomst || null }))
    });
    for (const [soort, tekst] of [['gepland', 'ingepland; nog niet gepubliceerd'], ['geboekt', 'geboekt; dit is geen publicatie of verzending']]) {
      const items = goed.filter(v => v.uitgevoerd && v.afhandeling === soort);
      if (items.length) regels.push({ id: soort, graad: 'gemeten', aandacht: false, aantal: items.length,
        tekst: items.length + ' voorstellen zijn gisteren ' + tekst + '.',
        items: items.map(v => ({ id: v.id, uitgang: v.uitgang, uitkomst: v.uitkomst || null })) });
    }
    if (onduidelijk.length) regels.push({
      id: 'uitkomst-onbekend', graad: 'onbekend', aandacht: true, aantal: onduidelijk.length,
      tekst: onduidelijk.length + (onduidelijk.length === 1 ? ' goedgekeurd voorstel heeft' : ' goedgekeurde voorstellen hebben') +
        ' geen bekende afhandeling. Publicatie of verzending is niet na te kijken.',
      items: onduidelijk.map(v => ({ id: v.id, uitgang: v.uitgang }))
    });
    if (zelf.length) {
      regels.push({
        id: 'zelf', graad: 'gemeten', aandacht: false, aantal: zelf.length,
        tekst: zelf.length + (zelf.length === 1 ? ' goedgekeurd concept staat' : ' goedgekeurde concepten staan') + ' klaar om zelf te plaatsen of te versturen.'
      });
    }
    regels.push({
      id: 'mislukt', graad: 'gemeten', aandacht: mis.length > 0, aantal: mis.length,
      tekst: mis.length
        ? mis.length + (mis.length === 1 ? ' goedgekeurd voorstel kwam' : ' goedgekeurde voorstellen kwamen') + ' gisteren niet aan.'
        : 'Gisteren bleef er geen goedgekeurd voorstel hangen.',
      items: mis.map((v) => ({ id: v.id, uitgang: v.uitgang, reden: v.uitgangReden || null }))
    });
    if (afgewezen.length) {
      regels.push({ id: 'afgewezen', graad: 'gemeten', aandacht: false, aantal: afgewezen.length,
        tekst: 'Gisteren afgewezen: ' + afgewezen.length + '.' });
    }
    const j = l.journaal;
    regels.push(j
      ? { id: 'journaal', graad: 'gemeten', aandacht: !j.klopt,
        tekst: j.klopt ? 'Het journaal is heel (' + j.regels + (j.regels === 1 ? ' stap' : ' stappen') + ').' : 'Het journaal klopt niet: de keten is gebroken.' }
      : { id: 'journaal', graad: 'onbekend', aandacht: false, tekst: 'Het journaal is niet te lezen.' });
    /* Een cijferbron die faalt, zegt dat; ze valt niet stil terug op "niet aangesloten". */
    let c = null, reden = null;
    if (cijfers) {
      try { c = cijfers(code, gisteren); } catch (e) { reden = 'nu niet te lezen'; }
    }
    if (c) regels.push(...cijferRegels(c));
    else for (const n of NIET_AANGESLOTEN) regels.push({ id: n.id, graad: 'onbekend', aandacht: false, tekst: n.wat + ': ' + (reden || n.reden) + '.' });
    /* De regels van de afdelingen (./finance-ochtend.js), ook als lezing. */
    if (extra) regels.push(...extra(code));

    const aandacht = regels.filter((r) => r.aandacht);
    const onbekend = regels.filter((r) => r.graad !== 'gemeten');
    const kop = aandacht.length
      ? (aandacht.length === 1 ? 'Een punt vraagt uw aandacht.' : aandacht.length + ' punten vragen uw aandacht.')
      : onbekend.length
        ? 'Op de balie loopt alles; ' + onbekend.length + (onbekend.length === 1 ? ' regel is' : ' regels zijn') + ' nog niet na te kijken.'
        : 'Alles loopt.';
    return { ok: true, dag, gisteren, kop, alles: !aandacht.length && !onbekend.length, regels };
  }

  return { lees, NIET_AANGESLOTEN };
};
