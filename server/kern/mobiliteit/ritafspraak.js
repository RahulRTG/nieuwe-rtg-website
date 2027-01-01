/* Mobility OS (deelmodule): WAT EEN REIZIGER BETAALT ALS HIJ TE LAAT ANNULEERT OF NIET
   KOMT OPDAGEN. Alleen rekenen; het geld staat in ./ritkosten.js. Besluit van de
   eigenaar, 30 december 2026: een vooraf getoond bedrag.

   DE AFSPRAAK HOORT BIJ DE RIT. De vervoerder kiest twee bedragen en een termijn; de
   reiziger ziet ze voor hij boekt en zegt ja. Wat hij zag staat op de rit. Een latere
   wijziging door de vervoerder verandert die rit niet.

   EEN RIT ZONDER GEKOZEN VERVOERDER ligt op de markt: wie hem rijdt, weten wij nog niet.
   De reiziger ziet dan het HOOGSTE dat een vervoerder in zijn stad kan vragen
   (`hooguit`). Neemt er een de rit aan, dan geldt zijn eigen bedrag, en nooit meer dan
   wat de reiziger zag.

   NOOIT KOSTEN: voor er een chauffeur is, de eerste vijf minuten daarna, als de
   vervoerder zelf afzegt, als hij te laat is, en bij een zorgrit of schoolrit. Over een
   zorgrit zegt het beleid niets over kosten, en bij twijfel rekenen wij niets. */
'use strict';
const { naarCenten } = require('../geld/eenheid');
const tijdzone = require('../tijdzone');
const MIN = 60000, BEDENK_MIN = 5, WACHT_MIN = 5, KOMST_MIN = 30, MAX_CENTEN = 25000, MAX_TERMIJN = 48 * 60;
const euro = c => '\u20AC\u00A0' + (c / 100).toFixed(2).replace('.', ',');
const duur = m => (m % 60 === 0 && m >= 60 ? (m / 60) + ' uur' : m + ' minuten');
const klok = ms => tijdzone.hhmmIn(new Date(ms));
const leesRitbedrag = v => { const c = naarCenten(v == null || v === '' ? 0 : String(v).replace(',', '.')); return c != null && c >= 0 && c <= MAX_CENTEN ? c : null; };

/* De instelling van de vervoerder. Nul en nul is: er zijn geen kosten. */
function keurRitKosten(body = {}) {
  const annuleerCenten = leesRitbedrag(body.annuleren), noshowCenten = leesRitbedrag(body.noshow), termijnMin = Math.round(Number(body.termijnMin) || 0);
  if (annuleerCenten == null || noshowCenten == null) return { status: 400, error: 'Vul bedragen in van \u20AC 0 tot ' + euro(MAX_CENTEN) + '.' };
  if (termijnMin < 0 || termijnMin > MAX_TERMIJN) return { status: 400, error: 'Kies een termijn van 0 minuten tot 48 uur.' };
  return { annuleerCenten, noshowCenten, termijnMin };
}
function afspraakVan(zaak, prijsCenten) {
  const k = zaak && zaak.settings && zaak.settings.ritKosten, prijs = Math.max(0, Math.round(Number(prijsCenten) || 0));
  if (!k) return null;
  const a = { annuleerCenten: Math.min(k.annuleerCenten, prijs), noshowCenten: Math.min(k.noshowCenten, prijs), termijnMin: k.termijnMin };
  return a.annuleerCenten || a.noshowCenten ? a : null;   // nooit meer dan de rit zelf
}
function hoogste(lijst) {
  const rij = lijst.filter(Boolean);
  if (!rij.length) return null;
  const top = veld => Math.max(...rij.map(a => a[veld]));
  return { annuleerCenten: top('annuleerCenten'), noshowCenten: top('noshowCenten'), termijnMin: top('termijnMin'), hooguit: true };
}
/* De vervoerder die een marktrit aanneemt: zijn bedrag, en nooit boven wat er is beloofd. */
function krapste(beloofd, eigen) {
  if (!beloofd || !eigen) return null;
  const a = {}; for (const v of ['annuleerCenten', 'noshowCenten', 'termijnMin']) a[v] = Math.min(beloofd[v], eigen[v]);
  return a.annuleerCenten || a.noshowCenten ? a : null;
}
const magDoor = (a, akkoord) => !a || !!(akkoord && ['annuleerCenten', 'noshowCenten', 'termijnMin'].every(v => Number(akkoord[v]) >= a[v]));

function ritvoorwaarden(a, gepland) {
  if (!a) return 'Annuleren en niet komen opdagen kosten u bij deze rit niets.';
  const op = a.hooguit ? 'hooguit ' : '';
  return [a.annuleerCenten ? (gepland
    ? 'Annuleren is gratis tot ' + duur(Math.max(a.termijnMin, 0)) + ' voor vertrek en in de eerste ' + BEDENK_MIN + ' minuten nadat een chauffeur aanneemt. Daarna kost het ' + op + euro(a.annuleerCenten) + '.'
    : 'Annuleren is gratis tot ' + BEDENK_MIN + ' minuten nadat een chauffeur aanneemt. Daarna kost het ' + op + euro(a.annuleerCenten) + '.')
    : 'Annuleren kost niets.',
  a.noshowCenten ? 'Bent u er niet als de chauffeur minstens ' + WACHT_MIN + ' minuten wacht' + (gepland ? ' en de afgesproken tijd voorbij is' : '') + ', dan kost dat ' + op + euro(a.noshowCenten) + '.' : '',
  'Zolang zo\'n bedrag openstaat, kunt u geen nieuwe rit boeken; zorg- en schoolritten gaan door, hooguit twee per dag.',
  'Zegt de vervoerder zelf af of is hij te laat, dan betaalt u niets.'].filter(Boolean).join(' ');
}

const ms = t => { const x = Date.parse(t || ''); return Number.isFinite(x) ? x : null; };
/* Een vertrektijd zonder zone is een tijd van hier (zoals in ./verloop.js). */
function vertrekMs(o) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(String(o.vertrekWens || ''));
  return m ? +tijdzone.moment(m[1], Number(m[2]) * 60 + Number(m[3])) : ms(o.vertrekWens);
}
/* Is de vervoerder later dan afgesproken? Bij een rit voor nu: niet binnen een half uur. */
function vervoerderTeLaat(o, nu) {
  // sloeg de chauffeur het aannemen over, dan telt de aanvraag: bij twijfel betaalt de reiziger niets
  const vertrek = vertrekMs(o), aan = ms(o.geaccepteerdAt || o.gemaakt), tot = vertrek != null ? vertrek + MIN : (aan == null ? null : aan + KOMST_MIN * MIN);
  return tot != null && (ms(o.aangekomenAt) || nu) > tot;
}
function annuleerCenten(o, nu) {
  const a = o.ritAfspraak;
  if (!a || !a.annuleerCenten || a.hooguit || !['geaccepteerd', 'onderweg', 'aangekomen'].includes(o.status)) return 0;
  const aan = ms(o.geaccepteerdAt || o.gemaakt), vertrek = vertrekMs(o);
  if (aan == null || nu - aan <= BEDENK_MIN * MIN || vervoerderTeLaat(o, nu)) return 0;
  return vertrek != null && nu <= vertrek - a.termijnMin * MIN ? 0 : a.annuleerCenten;
}
/* Vanaf wanneer mag de chauffeur "niet gekomen" melden? Alleen als dat geld kost. */
function noShow(o, nu) {
  const a = o.ritAfspraak;
  if (!a || !a.noshowCenten || a.hooguit) return { centen: 0 };
  if (vervoerderTeLaat(o, nu)) return { centen: 0 };
  const meldVanaf = Math.max((ms(o.aangekomenAt) || nu) + WACHT_MIN * MIN, vertrekMs(o) || 0);
  return nu < meldVanaf ? { wachtTot: meldVanaf } : { centen: a.noshowCenten };
}
/* Een rit waar nooit kosten bij horen. */
const zorgrit = ritsoort => ['medisch', 'school'].includes(ritsoort);

module.exports = { euro, klok, keurRitKosten, afspraakVan, hoogste, krapste, magDoor, ritvoorwaarden, annuleerCenten, noShow, vervoerderTeLaat, vertrekMs, zorgrit, BEDENK_MIN };
