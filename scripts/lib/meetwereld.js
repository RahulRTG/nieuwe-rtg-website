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
const { maakOnderwerpen } = require('./meetwereld-onderwerpen');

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
  const { tokens, tokenVoor } = bos, zij = [], mist = [], werelden = {};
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
  await zetZijwerelden();
  const voorvoegselVan = pad => (geld.perVoorvoegsel || []).find(v => pad.startsWith(v.voorvoegsel)) || null;
  const deur = maakDeur({ tokens, voorvoegselVan, lijfsleutels, werelden });

  /* De werelden die een lijfsleutel nodig hebben (wereldcompositor.js noemt welke). Elk levert een lijf voor zijn
     eigen paden; signature levert een sessie, en die komt eerst omdat twee wortels hem vragen. */
  async function zetZijwerelden() {
    const sleutels = { gast: lijfsleutels.lijfVoor('/api/gast/rekening'), gezin: lijfsleutels.lijfVoor('/api/rtf/'),
      school: lijfsleutels.lijfVoor('/api/foundation/school/') };
    const bouw = async (naam, doe) => {
      const w = await probeer(naam, doe);
      if (w && !w.klaar) mist.push(naam + ': ' + w.reden + (w.stappen || []).filter(s => !s.ok)
        .map(s => ' | ' + s.naam + ' ' + s.status + ' ' + s.waarom).join(''));
      return (w && w.klaar && w) || null;
    };
    const signature = await bouw('signature', () => require('./wereld-signature').zetSignatureKlaar({ post, tokens }));
    if (signature) tokens['member-signature'] = signature.token;
    const horeca = await bouw('horeca', () => require('./wereld-horeca').zetHorecaKlaar({ post, sleutels, tokens }));
    if (horeca) zij.push(pad => pad.startsWith('/api/supplier/horeca/') ? horeca.extra : null);
    const school = await bouw('school', () => require('./wereld-school').zetSchoolKlaar({ post, sleutels, datamap }));
    if (school) zij.push(pad => pad.startsWith('/api/foundation/school/') ? school.extra : null);
    const spel = await bouw('spel', () => require('./wereld-spel').zetSpelKlaar({ post, tokens, gezinLijf: sleutels.gezin,
      kindToken: school && school.extra.kindToken }));
    if (spel) zij.push(pad => pad.startsWith('/api/member/spel/') ? { id: spel.extra.id, potje: spel.extra.potje, soort: spel.extra.soort, ...spel.idVoor(pad) }
      : pad.startsWith('/api/rtf/spel/') ? spel.extra.rtf || null : null);
    const wortels = await bouw('wortels', () => require('./wereld-wortels').zetWortelsKlaar({ post, tokenVoor }));
    if (wortels) zij.push(pad => require('./wereld-wortels').lijfVoor(wortels.per, pad));
  }

  /* Een route, met alles wat de wereld over hem weet. */
  const onderwerp = maakOnderwerpen({ post, tokenVoor });
  async function roep(r, metPool) {
    let rol = deur.rolVoor(r);
    let lijf = { ...plausibelLijf(r.pad), ...(geld.extra || {}), ...deur.lijfVoor(r.pad), ...Object.assign({}, ...zij.map(f => f(r.pad))), ...((geld.perRoute || {})[r.pad] || {}) };
    if (metPool) lijf = pool.verrijk(lijf, r.pad).lijf;
    const maak = voorzieningVoor(r.pad);
    if (maak) {
      const v = await probeer('voorziening ' + r.pad, () => maak({ post: postT, tokenVoor, rol, w: wereld }));
      if (v && v.fout) mist.push('voorziening ' + r.pad + ': ' + v.fout);
      else if (v) { const { als, strikt, ...rest } = v; if (als && tokenVoor(als)) rol = als; lijf = strikt ? rest : { ...lijf, ...rest }; }
    }
    else {
      const o = await onderwerp(r.pad);
      if (o && o.fout) mist.push('onderwerp ' + r.pad + ': ' + o.fout);
      else if (o) { lijf = { ...lijf, ...o.lijf }; if (o.rol && tokenVoor(o.rol)) rol = o.rol; }
    }
    const doe = () => postT(r.pad, lijf, tokenVoor(rol), { 'Idempotency-Key': 'meetwereld-' + (++teller), ...(deur.koppenVoor(r.pad) || {}) });
    const u = await doe();
    return u.status === 401 && await bos.hernieuw(rol) ? doe() : u;
  }
  return { roep, mist };
}

module.exports = { zetMeetwereldKlaar, OMGEVING };
