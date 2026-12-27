/* DE MARKETINGOCHTEND (MARKETING.md par. 1.3) -- een LEZING op wat er al staat.

   Het schema eindigt in "what you see every morning". Dit is die kaart voor de
   manager van een zaak, in dezelfde vorm als de ochtendkaart van het personeel
   (kern/ochtendkaart.js): een kop en regels met een graad.

   VIER REGELS DIE NIET MOGEN SNEUVELEN.

   1. Deze module BEZIT NIETS EN SCHRIJFT NIETS. Elke regel komt uit de balie en
      het journaal (./balie.js, ./journaal.js), en sinds de Analytics Loop
      (MARKETING.md par. 0.7) uit de dagcijfers die de routelaag aanreikt
      (./ochtend-cijfers.js). Er is geen eigen collectie en geen save; lezen
      schept niets.
   2. DE KOP BELOOFT NIET MEER DAN HIJ NAKEEK. Wat niet te lezen is staat er als
      `onbekend` met de reden, nooit als een nul; zolang er zo'n regel is zegt de
      kop dat. Is alles gemeten en vraagt niets aandacht, dan loopt "alles wat wij
      nakijken", en `nietGeteld` zegt wat dit huis niet bijhoudt.
   3. "NAAR BUITEN" IS NAAR BUITEN. Een concept in RTMAIL of op de site ligt nog
      binnen: een mens verstuurt of publiceert het. Dat staat apart als
      klaargezet, en een geplande post pas als hij geplaatst is, op die dag. Een
      afboeking gaat nergens heen: een factuur op betaald is een regel in de eigen
      boeken, met een eigen zin.
   4. De kaart STELT NIETS VOOR. Hij zegt wat er wacht en wat er gebeurde; een
      voorstel maakt alleen een agent, op verzoek van de manager.

   "Gisteren" is de kalenderdag in de huiszone (kern/tijdzone.js), dezelfde klok
   als de ochtendkaart van het personeel. Een goedgekeurd voorstel naar `extern` is
   geen mislukking: RTG koppelt geen extern platform (par. 3.1), dus dat staat apart
   als "klaar om zelf te plaatsen". */
'use strict';

const tijdzone = require('../tijdzone');
const klok = require('../../lib/klok');
const { ZELF_UITGANGEN } = require('./vorm');
const { cijferRegels, NIET_AANGESLOTEN, NIET_GETELD } = require('./ochtend-cijfers');

const NAAM = { salon: 'De Salon', website: 'de website', rtmail: 'RTMAIL', extern: 'extern', facturen: 'uw facturen', gastchat: 'de gastchat', postvak: 'uw postvak',
  teampost: 'het teampostvak', tickets: 'Werk OS', kansen: 'Werk OS', projecten: 'Werk OS', offertes: 'RTMAIL', klussen: 'RTMAIL', aanvragen: 'de Mall', salonreacties: 'De Salon' };
const waar = (rij) => [...new Set(rij.map((v) => NAAM[v.uitgang] || v.uitgang))].join(', ');
const tel = (n, een, meer) => n + ' ' + (n === 1 ? een : meer);

module.exports = ({ balie, vandaag, cijfers, extra }) => {
  const dagVan = (t) => tijdzone.datumIn(t instanceof Date ? t : new Date(t));
  const nu = vandaag || (() => dagVan(klok.datum()));

  /* Wat er mis ging: een poging die de uitgang weigerde (die wacht weer op de balie),
     een geplande post die de klok tegenhield of die weg is, en een oud voorstel dat
     bleef steken. Los van de dag: het vraagt aandacht zolang het er staat. */
  const mis = (v) => (v.status === 'wacht' && !!v.poging) || (v.status === 'goedgekeurd' && !v.uitgevoerd &&
    (v.gepland ? v.gepland.stand !== 'gepland' : !ZELF_UITGANGEN.includes(v.uitgang)));

  function balieRegels(voorstellen, gisteren) {
    const wacht = voorstellen.filter((v) => v.status === 'wacht' && !v.poging);
    const goed = voorstellen.filter((v) => v.status === 'goedgekeurd');
    const opDag = (v) => { const op = v.buitenOp || (v.besluit && v.besluit.op); return !!op && dagVan(op) === gisteren; };
    const gedaan = goed.filter((v) => v.uitgevoerd && opDag(v));
    const klaar = gedaan.filter((v) => v.klaargezet), afgeboekt = gedaan.filter((v) => v.soort === 'afboeking');
    const uit = gedaan.filter((v) => !klaar.includes(v) && !afgeboekt.includes(v));
    const gepland = goed.filter((v) => v.gepland && v.gepland.stand === 'gepland').sort((a, b) => a.gepland.op.localeCompare(b.gepland.op));
    const zelf = goed.filter((v) => !v.uitgevoerd && ZELF_UITGANGEN.includes(v.uitgang) && opDag(v));
    const hangt = voorstellen.filter(mis);
    const afgewezen = voorstellen.filter((v) => v.status === 'afgewezen' && opDag(v));

    /* oudste eerst: de lijst van de balie staat nieuwste-eerst */
    const oudste = wacht.length ? wacht[wacht.length - 1] : null;
    const regel = (id, aantal, tekst, meer) => ({ id, graad: 'gemeten', aandacht: false, aantal, tekst, ...meer });
    return [
      regel('wacht', wacht.length, wacht.length
        ? tel(wacht.length, 'voorstel wacht', 'voorstellen wachten') + ' op uw besluit; het oudste sinds ' + dagVan(oudste.op) + '.'
        : 'Er wacht niets op uw besluit.', { aandacht: wacht.length > 0 }),
      regel('gisteren', uit.length, uit.length
        ? 'Gisteren ging er ' + tel(uit.length, 'stuk', 'stukken') + ' naar buiten: ' + waar(uit) + '.'
        : 'Gisteren ging er niets via de balie naar buiten.',
      { items: uit.map((v) => ({ id: v.id, uitgang: v.uitgang, uitkomst: v.uitkomst || null })) }),
      klaar.length && regel('klaargezet', klaar.length, 'Gisteren is ' + tel(klaar.length, 'concept', 'concepten') + ' klaargezet in ' + waar(klaar) +
        '. Versturen of publiceren doet u daar zelf.'),
      afgeboekt.length && regel('afgeboekt', afgeboekt.length, 'Gisteren ' + (afgeboekt.length === 1 ? 'is 1 factuur' : 'zijn ' + afgeboekt.length + ' facturen') +
        ' via de balie op betaald gezet.'),
      gepland.length && regel('gepland', gepland.length, tel(gepland.length, 'post staat', 'posts staan') + ' gepland voor De Salon; de eerste op ' + dagVan(gepland[0].gepland.op) + '.'),
      zelf.length && regel('zelf', zelf.length, tel(zelf.length, 'goedgekeurd concept staat', 'goedgekeurde concepten staan') + ' klaar om zelf te plaatsen of te versturen.'),
      regel('mislukt', hangt.length, hangt.length
        ? tel(hangt.length, 'goedgekeurd stuk kwam', 'goedgekeurde stukken kwamen') + ' niet aan. Op de balie ziet u waarom, en kunt u het opnieuw proberen.'
        : 'Er is geen goedgekeurd stuk blijven hangen.',
      { aandacht: hangt.length > 0, items: hangt.map((v) => ({ id: v.id, uitgang: v.uitgang, reden: v.uitgangReden || null })) }),
      afgewezen.length && regel('afgewezen', afgewezen.length, 'Gisteren afgewezen: ' + afgewezen.length + '.')
    ].filter(Boolean);
  }

  function lees(code) {
    const l = balie.lijst(code);
    const dag = nu();
    const gisteren = tijdzone.plusDagen(dag, -1);
    const regels = balieRegels(l.voorstellen || [], gisteren);
    const j = l.journaal;
    regels.push(j
      ? { id: 'journaal', graad: 'gemeten', aandacht: !j.klopt,
        tekst: j.klopt ? 'Het journaal is heel (' + tel(j.regels, 'stap', 'stappen') + ').' : 'Het journaal klopt niet: de keten is gebroken.' }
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
        ? 'Op de balie loopt alles; ' + tel(onbekend.length, 'regel is', 'regels zijn') + ' nog niet na te kijken.'
        : 'Alles wat wij nakijken, loopt.';
    return { ok: true, dag, gisteren, kop, alles: !aandacht.length && !onbekend.length, regels, nietGeteld: NIET_GETELD };
  }

  return { lees, NIET_AANGESLOTEN };
};
