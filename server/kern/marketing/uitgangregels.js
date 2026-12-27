/* WAT PAST ER LANGS EEN UITGANG (MARKETING.md par. 1.2).

   Goedkeuren gaat over de tekst die de manager zag. Dan mag geen uitgang daar
   nog iets afhalen. De Salon neemt 600 tekens aan, een antwoord onder een reactie
   300, een chatbericht 500, een reactie in de Mall 400, en een onderwerp of een
   kop 160. Tot 22 december 2026 knipten sommige uitgangen de rest er zonder
   bericht af; nu houdt de balie goedkeuren tegen (422), en staat er op het
   voorstel hoeveel het er zijn en hoeveel het er mogen zijn.

   De getallen zijn die van de ontvangende kant (salon/publiceren.js, kern/salon/
   reacties.js, kern/comm/gast.js, kern/mall, kern/rtmail.js, webmaker-schoon.js en
   webmaker-vindbaar.js).
   Zij staan hier omdat de balie ze NODIG heeft voordat er iets de deur uit gaat;
   test/marketing-uitgangregels.test.js legt ze naast wat die kant werkelijk doet.

   Hier staat ook hoe een concept wordt GELEZEN: de onderwerpregel van een mail,
   de kop van een pagina en de naamregel bij geleend beeld. De controle en de
   uitgang lezen het op een plek, anders keurt de een iets anders dan de ander
   verstuurt. */
'use strict';
const { datum } = require('../../lib/klok');
const huislink = require('../../../public/shared/huislink');
const PLAN = require('../facturatie/plan');
const VINDBAAR = require('../webmaker-vindbaar');
const { ontleedVindbaar } = require('./vindbaar');

const LENGTE = Object.freeze({ salon: 600, salonreacties: 300, gastchat: 500, aanvragen: 400 });
const NAAM = Object.freeze({ salon: 'Een Salon-post', salonreacties: 'Een antwoord op De Salon', gastchat: 'Een chatbericht', aanvragen: 'Een reactie in de Mall' });
const REGEL = 160;

/* Alleen De Salon plaatst zelf op een gekozen moment (de PR-klok). Mail en website
   zetten een concept klaar; een moment zou daar niets doen en dat niet zeggen. */
const PLANBAAR = Object.freeze(['salon']);
const NIET_PLANBAAR = 'Plannen kan alleen voor De Salon. Bij deze uitgang gebeurt er na het goedkeuren meteen iets, of u verstuurt het daarna zelf.';

const nee = (error) => ({ error, status: 400 });
const MINUUT = 60000;
const JAAR = 366 * 86400000;

/* Een moment hoort bij een uitgang die zelf op dat moment plaatst, en ligt niet
   achter ons: een verkeerd jaartal zette een post anders meteen op De Salon.
   Weglaten houdt het moment dat er stond (`oud`); leeg is nu. */
function momentVoor(uitgang, wens, oud) {
  const m = wens === undefined ? oud : wens;
  if (!m) return { moment: null };
  if (!PLANBAAR.includes(uitgang)) return wens ? nee(NIET_PLANBAAR) : { moment: null };
  const { heeftZone, ZONDER_ZONE } = require('./moment');
  const t = Date.parse(m), klok = datum().getTime();
  if (Number.isFinite(t) && !heeftZone(m)) return nee(ZONDER_ZONE);
  if (!Number.isFinite(t) || t > klok + JAAR) return nee('Kies een geldig moment, binnen een jaar.');
  if (t < klok - MINUUT) return nee('Dit moment is al voorbij. Kies een later moment, of laat het leeg om nu te plaatsen.');
  return { moment: new Date(t).toISOString() };
}

/* Ook wat u invult gaat er niet stil af: te lang is een weigering met het getal erbij. */
function teLang(waarde, max, wat) {
  const n = String(waarde == null ? '' : waarde).trim().length;
  return n > max ? nee(wat + ' is hooguit ' + max + ' tekens; dit zijn er ' + n + '. Er is niets bewaard.') : null;
}

/* "Onderwerp: ..." op de eerste regel (zoals de Email Writer het zet) wordt het
   onderwerp; anders is de eerste regel het onderwerp en blijft hij ook staan. */
function mailDelen(concept) {
  const regels = String(concept || '').split('\n');
  const eerste = regels[0] || '';
  const m = /^onderwerp:\s*(.*)$/i.exec(eerste);
  if (m) return { onderwerp: m[1].trim(), tekst: regels.slice(1).join('\n').trim() };
  return { onderwerp: eerste.trim().slice(0, REGEL), tekst: String(concept || '').trim() };
}

/* "# Kop" op de eerste regel (zoals de Page Updater het zet) wordt een kopblok. Een
   regel "Aanmelden: <adres in RTG>" wordt een knop: in lopende tekst op een site is een
   adres niet aan te klikken. */
function paginaBlokken(concept) {
  const regels = String(concept || '').split('\n');
  const blokken = [];
  const m = /^#\s+(.*)$/.exec(regels[0] || '');
  if (m) { blokken.push({ type: 'kop', tekst: m[1].trim() }); regels.shift(); }
  let stuk = [];
  const leg = () => { const t = stuk.join('\n').trim(); if (t) blokken.push({ type: 'tekst', tekst: t }); stuk = []; };
  for (const r of regels) {
    const k = /^([^:]{1,40}):\s+(\S+)$/.exec(r.trim());
    if (k && huislink.is(k[2])) { leg(); blokken.push({ type: 'knop', tekst: k[1].trim(), href: k[2] }); } else stuk.push(r);
  }
  leg();
  return blokken;
}

/* Een Salon-post met beeld van een ander draagt haar naam in de tekst: het scherm
   van De Salon toont alleen de tekst. De regel telt dus mee in de lengte. */
const metNaam = (concept, beeld) => String(concept || '') + (beeld && beeld.naam ? '\n\nBeeld: Uit De Salon · ' + beeld.naam : '');

/* Wat er letterlijk naar buiten gaat, voor zover de balie dat weet. */
const tekstVoor = (v, beeld) => (v.uitgang === 'salon' ? metNaam(v.concept, beeld === undefined ? v.beeld : beeld) : String(v.concept || ''));

/* Wat er niet past, in de vorm van een treffer (./vorm.js toets), zodat het scherm
   en de 422 het tonen zoals een geraakte huisregel. Leeg: het past. */
function past(v, beeld) {
  const uit = [];
  const te = (id, regel) => uit.push({ bron: 'uitgang', id, regel, gevonden: [] });
  const max = LENGTE[v.uitgang], n = tekstVoor(v, beeld).length;
  if (max && n > max) te('te-lang', NAAM[v.uitgang] + ' is hooguit ' + max + ' tekens; dit zijn er ' + n + (n > String(v.concept || '').length ? ', met de naam onder het beeld meegeteld' : '') + '.');
  if (v.uitgang === 'rtmail') {
    const d = mailDelen(v.concept);
    if (d.onderwerp.length > REGEL) te('onderwerp', 'Een onderwerp is hooguit ' + REGEL + ' tekens; dit zijn er ' + d.onderwerp.length + '.');
    if (!d.onderwerp) te('onderwerp', 'Er staat geen onderwerp achter "Onderwerp:".');
    if (!d.tekst) te('leeg', 'Deze mail heeft een onderwerp en geen tekst.');
  }
  if (v.soort === 'vindbaar') {
    const d = ontleedVindbaar(v.concept), weg = d.trefwoorden.filter((t) => !VINDBAAR.schoonTerm(t));
    if (!d.beschrijving && !d.trefwoorden.length) te('leeg', 'Er staat geen beschrijving en geen trefwoord in.');
    if (d.beschrijving.length > VINDBAAR.BESCHRIJVING_MAX) te('beschrijving', 'Een beschrijving is hooguit ' + VINDBAAR.BESCHRIJVING_MAX + ' tekens; dit zijn er ' + d.beschrijving.length + '.');
    if (weg.length) te('trefwoorden', 'Dit wordt geen trefwoord: ' + weg.slice(0, 5).map((t) => '"' + t.slice(0, 40) + '"').join(', ') + '. Gebruik hooguit drie woorden, met alleen letters en cijfers.');
    if (d.trefwoorden.length > VINDBAAR.TREFWOORDEN_MAX) te('trefwoorden', 'Een site draagt hooguit ' + VINDBAAR.TREFWOORDEN_MAX + ' trefwoorden; dit zijn er ' + d.trefwoorden.length + '.');
    if (d.anders.length) te('regels', 'Alleen "Beschrijving:" en "Trefwoorden:" komen op de site; deze regel niet: "' + d.anders[0].slice(0, 60) + '".');
  } else if (v.uitgang === 'website') {
    const kop = paginaBlokken(v.concept).find((b) => b.type === 'kop');
    if (kop && kop.tekst.length > REGEL) te('kop', 'Een kop is hooguit ' + REGEL + ' tekens; dit zijn er ' + kop.tekst.length + '.');
  }
  if (v.soort === 'factuur') {
    const p = PLAN.uitTekst(v.concept);
    if (p.error) te('factuurplan', 'Dit factuurplan is zo niet te boeken: ' + p.error.replace(/; er is niets geboekt$/, '') + '.');
  }
  return uit;
}

/* Bij een factuurplan is het totaal een gevolg van aantal en prijs. Past de manager
   die aan, dan rekent de balie het totaal opnieuw uit: een factuurplan dat iets
   anders zegt dan er geboekt wordt, is niet goed te keuren. `vorig` is wat er op de kaart
   stond: tikt hij zelf een ander totaal in, dan springt dat niet stil terug
   (../facturatie/plan.js, bijgewerkt). */
function netjes(soort, concept, vorig) {
  return soort === 'factuur' ? PLAN.bijgewerkt(concept, vorig) : concept;
}

module.exports = { LENGTE, REGEL, PLANBAAR, NIET_PLANBAAR, momentVoor, teLang, mailDelen, paginaBlokken, metNaam, past, netjes };
