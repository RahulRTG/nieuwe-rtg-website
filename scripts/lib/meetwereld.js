/* DE MEETWERELD: dezelfde proefwereld als de idempotentieproef, voor een meting
   die alleen wil weten of een route zijn object VINDT.

   Alle bouwers bestonden al; scripts/idemproef-route.js stelt ze samen voor zijn
   eigen ronde. Dit bestand bouwt er geen bij. Het vraagt ze in dezelfde volgorde
   en geeft `roep(route)` terug: het lijf, de rol en het verse onderwerp die bij
   die route horen. Lukt een bouwer niet, dan staat dat in `mist` en meet de ronde
   zonder hem verder. */
'use strict';
const { plausibelLijf } = require('./rolproef');
const { maakPool } = require('./objectpool');

const DOOS_SLEUTEL = 'proef-doos-sleutel-' + 'x'.repeat(24);
const DAG = String(24 * 60 * 60 * 1000);
const OMGEVING = { RTG_DEMO: '1', RTG_MAGNAAT_TEST: '1', OFFICE_CODE: 'RTG-OFFICE-PROEF', RTG_DOOS_SLEUTEL: DOOS_SLEUTEL,
  BANK_OPDRACHT_RONDE_MS: DAG, BANK_RONDE_MS: DAG, RTG_COMMERCIE_RONDE_MS: DAG };
const WERELDEN = [['rtfos', 'zetRtfosKlaar'], ['festival', 'zetFestivalKlaar'], ['lab2', 'zetLab2Klaar'],
  ['weefsel', 'zetWeefselKlaar'], ['rtmail', 'zetRtmailKlaar']];

async function zetMeetwereldKlaar({ post: kaal, bos, basis, datamap }) {
  /* Wat de bouwers terugkrijgen draagt echte nummers: de objectpool onthoudt ze. */
  const pool = maakPool();
  const post = async (pad, ...rest) => {
    const u = await kaal(pad, ...rest);
    if (u.status >= 200 && u.status < 300) pool.leer(u.data, pad);
    return u;
  };
  const { tokens, tokenVoor } = bos, mist = [], werelden = {};
  let teller = 0;
  const probeer = async (naam, doe) => { try { return await doe(); } catch (e) { mist.push(naam + ': ' + e.message); return null; } };
  const { maakProeflid, metToestellen } = require('./proeftoestel');
  const leden = {};
  for (const naam of ['Geld', 'Ontvanger', 'Werker', 'Burger']) {
    const p = await probeer('proeflid ' + naam, () => maakProeflid({ post, naam: 'Proeflid ' + naam, basis, betaaldeTestDatamap: datamap }));
    if (p && !p.klaar) mist.push('proeflid ' + naam + ': ' + p.reden);
    leden[naam] = p && p.klaar;
  }
  const postT = metToestellen(post, { toestellen: [leden.Ontvanger, leden.Werker, leden.Burger],
    voorLid: { lid: leden.Geld, van: () => tokenVoor('member') } });
  const { zetWereldKlaar, voorzieningVoor } = require('./idemwereld');
  const geld = await probeer('geldwereld', () => zetWereldKlaar({ post: postT, tokens, datamap,
    geldlid: leden.Geld && leden.Geld.token, tweedeLid: leden.Ontvanger && leden.Ontvanger.token })) || {};
  const wereld = geld.wereld || {};
  const genre = await probeer('genre', () => require('./wereld-genre').zetGenreKlaar({ post, tokens, zaakinlog: bos.zaakbureau }));
  werelden.genre = genre;
  const { zetGenresleutels, maakDeur } = require('./idemdeur');
  await probeer('genresleutels', async () => zetGenresleutels(tokens, genre));
  const actoren = await probeer('actoren', () => require('./idemactoren').zetActoren({ post: postT, tokens,
    klant: leden.Geld, ander: leden.Ontvanger, werker: leden.Werker, burger: leden.Burger }));
  if (actoren) { wereld.staf = actoren.staf; mist.push(...actoren.gemist); }
  for (const [naam, fn] of WERELDEN) werelden[naam] = await probeer(naam, () => require('./wereld-' + naam)[fn]({ post, tokens }));
  const lijfsleutels = await probeer('lijfsleutels', () => require('./lijfsleutels').bouwLijfsleutels({ post, tokens, datamap, doosSleutel: DOOS_SLEUTEL })) ||
    { gebouwd: [], lijfVoor: () => ({}) };
  const voorvoegselVan = pad => (geld.perVoorvoegsel || []).find(v => pad.startsWith(v.voorvoegsel)) || null;
  const deur = maakDeur({ tokens, voorvoegselVan, lijfsleutels, werelden });

  /* Een route, met alles wat de wereld over hem weet. */
  async function roep(r, metPool) {
    let rol = deur.rolVoor(r);
    let lijf = { ...plausibelLijf(r.pad), ...(geld.extra || {}), ...deur.lijfVoor(r.pad), ...((geld.perRoute || {})[r.pad] || {}) };
    if (metPool) lijf = pool.verrijk(lijf, r.pad).lijf;
    const maak = voorzieningVoor(r.pad);
    if (maak) {
      const v = await probeer('voorziening ' + r.pad, () => maak({ post: postT, tokenVoor, rol, w: wereld }));
      if (v && v.fout) mist.push('voorziening ' + r.pad + ': ' + v.fout);
      else if (v) { const { als, strikt, ...rest } = v; if (als && tokenVoor(als)) rol = als; lijf = strikt ? rest : { ...lijf, ...rest }; }
    }
    const doe = () => postT(r.pad, lijf, tokenVoor(rol), { 'Idempotency-Key': 'meetwereld-' + (++teller), ...(deur.koppenVoor(r.pad) || {}) });
    const u = await doe();
    return u.status === 401 && await bos.hernieuw(rol) ? doe() : u;
  }
  return { roep, mist };
}

module.exports = { zetMeetwereldKlaar, OMGEVING };
