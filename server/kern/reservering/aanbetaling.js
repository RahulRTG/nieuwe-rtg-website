/* VOORAF BETALEN VOOR EEN TAFEL (kern/reservering): de regels, zonder geld en
   zonder opslag. Besluit van de eigenaar, 30 december 2026: betaling vooraf,
   tenzij de zaak dat niet wil. Het geld zelf: ../ervaring/tafel-aanbetaling.js.

   EEN INSTELLING. `settings.aanbetalingCenten` is een bedrag PER PERSOON; staat
   het er, dan vraagt de zaak het, tot zij het uitzet (`aanbetalingUit`). Zonder
   bedrag is er geen aanbetaling. Het bedrag van toen reist met de reservering
   mee, dus een andere instelling verandert een lopende tafel niet.

   OP TIJD is de bestaande bedenktijd uit ./beleid.js, plus twee gevallen waarin
   er nog geen afspraak is om na te komen: de zaak zei nog geen ja, of zij bood
   een andere tijd. Bij een last-minute tafel is er geen bedenktijd: zegt de zaak ja,
   dan houdt zij het bedrag (besluit van 31 december 2026). De gast leest dat voor hij
   betaalt. Wie eerder reserveerde houdt wat er toen stond (`vastNaJa`). */
'use strict';
const klok = require('../../lib/klok');
const tijdzone = require('../tijdzone');
const { beginToestand } = require('./beleid');

const BETAALTIJD_MS = 15 * 60000;     // zo lang houden wij een onbetaalde tafel vast
const KOMST_MS = 24 * 3600000;        // zo lang na het tijdstip kan de zaak zeggen wie er was
const LOS_NA_MS = 2 * 60000;          // zo lang houdt een kassa het bedrag vast zonder bon
const MAX_PP_CENTEN = 25000;          // twintig gasten blijven onder het plafond van een RTG Pay-betaling
const euro = c => '€ ' + (c / 100).toFixed(2).replace('.', ',');
const minuut = t => { const [u, m] = String(t || '').split(':').map(Number); return u * 60 + m; };

function keurInstelling(waarde) {
  const b = waarde && typeof waarde === 'object' ? waarde : {}, uit = {};
  if (b.perPersoon != null) {
    const c = Math.round(Number(String(b.perPersoon).replace(',', '.')) * 100);
    if (String(b.perPersoon).trim() === '' || !Number.isSafeInteger(c) || c < 0 || c > MAX_PP_CENTEN)
      return { error: 'Vul een bedrag per persoon in van € 0 tot ' + euro(MAX_PP_CENTEN) + '.' };
    uit.centen = c;
  }
  if (typeof b.aan === 'boolean') uit.aan = b.aan;
  return uit;
}
/* Wat vraagt deze zaak voor zoveel gasten? Nul is: niets vooraf. */
function perPersoon(zaak) {
  const s = (zaak && zaak.settings) || {};
  return s.aanbetalingUit ? 0 : Math.max(0, Math.round(Number(s.aanbetalingCenten) || 0));
}
const bedrag = (zaak, personen) => perPersoon(zaak) * personen;

function beginMs(r, zaak) {
  const m = minuut(r.tijd);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.datum)) || !Number.isFinite(m)) return null;
  return +tijdzone.moment(r.datum, m, zaak ? tijdzone.zaakZoneOfHuis(zaak) : undefined);
}
/* Tot wanneer krijgt de gast alles terug nadat de zaak ja zei? */
function gratisTot(r, zaak) {
  const start = beginMs(r, zaak), bedenk = Number(r.bedenktijdTot) || 0;
  if (r.lastMinute) return r.aanbetaling && r.aanbetaling.vastNaJa ? 0 : start;
  return start == null ? bedenk : Math.min(bedenk, start);
}
const opTijd = (r, zaak) => ['aangevraagd', 'tegenvoorstel', 'wacht-op-betaling'].includes(r.status) || klok.nu() < gratisTot(r, zaak);

function betaalVerlopen(r) {
  return r.status === 'wacht-op-betaling' && !(Date.parse(r.aanbetaling && r.aanbetaling.betaalTot) > klok.nu());
}

const SLOT = ' Annuleert u later of komt u niet, dan houdt de zaak het bedrag. Gaat het niet door van de kant van de zaak, of antwoordt zij niet, dan krijgt u alles terug.';
/* De voorwaarden, voor het bevestigen. Een tekst, zodat elk scherm hetzelfde zegt. */
function voorwaarden(zaak, personen, lastMinute, perDirect) {
  const pp = perPersoon(zaak);
  return 'U betaalt vooraf ' + euro(pp * personen) + ' (' + euro(pp) + ' per persoon) met RTG Pay. Komt u, dan gaat dit van uw rekening af. ' +
    (lastMinute ? 'Uw tafel is al snel. Annuleert u voordat de zaak ja zegt, dan krijgt u alles terug.'
      : perDirect ? 'Annuleert u voordat de zaak ja zegt, dan krijgt u alles terug.'
        : 'Annuleert u binnen 24 uur na uw aanvraag, of voordat de zaak ja zegt, dan krijgt u alles terug.') + SLOT;
}

/* Wat een vrij tijdslot vooraf vraagt; null als de zaak niets vraagt. */
function bijSlot(zaak, personen, datum, tijd) {
  const centen = bedrag(zaak, personen);
  return centen ? { centen, voorwaarden: voorwaarden(zaak, personen, beginToestand({ datum, tijd, nu: klok.nu() }).lastMinute) } : null;
}

function stand(a) {
  if (!a) return null;
  if (a.behouden) return 'behouden';
  if (a.verrekend && !a.verrekend.bezig) return 'verrekend';
  if (a.terug) return a.terug.at ? 'terug' : 'terug-open';
  return a.betaaldAt ? 'betaald' : 'wacht';
}
const wanneer = (ms, zaak) => { const z = tijdzone.zaakZoneOfHuis(zaak || {}), d = new Date(ms);
  return tijdzone.datumVan(d, z).split('-').reverse().join('-') + ' om ' + tijdzone.hhmmIn(d, z); };

/* Wat een scherm van het geld laat zien. Geen codenaam en geen sleutel. */
function beeld(r, zaak) {
  const a = r.aanbetaling;
  if (!a) return undefined;
  const st = stand(a), t = a.terug || null, tot = gratisTot(r, zaak), kan = opTijd(r, zaak);
  const terugTekst = t && (t.at ? euro(t.centen) + ' staat terug op het RTG-saldo van de gast.'
    : t.kanNiet ? 'Dit lid is niet meer bij RTG; hier kan geen geld naartoe.' : !t.gemeld ? euro(t.centen) + ' gaat terug naar de gast. RTG boekt dit binnen een half uur.' : euro(t.centen) + ' moet nog terug; de zaak heeft nu te weinig saldo. RTG probeert het elk half uur opnieuw.');
  const uitleg = {
    wacht: betaalVerlopen(r) || r.status !== 'wacht-op-betaling' ? (a.poging ? 'Er kwam geen bevestiging van uw betaling. Is er toch iets afgeschreven, dan gaat dat vanzelf terug.' : 'Er is niet op tijd betaald. Er is niets afgeschreven.') : (a.poging ? 'Uw betaling is nog niet bevestigd. Probeer het opnieuw; u betaalt nooit dubbel.' : 'Nog niet betaald: ' + euro(a.centen) + '.') + ' Zonder betaling komt de tafel vrij om ' + tijdzone.hhmmIn(new Date(a.betaalTot), tijdzone.zaakZoneOfHuis(zaak || {})) + '.',
    betaald: 'Vooraf betaald: ' + euro(a.centen) + '. ' + (['aangekomen', 'afgerond'].includes(r.status) ? 'Dit gaat van de rekening af; wat overblijft gaat terug naar de gast.'
      : !kan ? 'Bij annuleren houdt de zaak dit bedrag.' : ['aangevraagd', 'tegenvoorstel'].includes(r.status) ? 'Bij annuleren gaat alles terug zolang de zaak nog geen ja zei.' : 'Bij annuleren gaat alles terug tot ' + wanneer(tot, zaak) + '.'),
    behouden: 'De zaak houdt ' + euro(a.centen) + ', omdat ' + (a.behouden && a.behouden.waarom === 'no-show' ? 'zij noteerde dat er niemand kwam.' : 'er te laat is geannuleerd.'),
    verrekend: euro((a.verrekend && a.verrekend.centen) || 0) + ' is van de rekening afgegaan.' + (terugTekst ? ' ' + terugTekst : ''),
    terug: terugTekst, 'terug-open': terugTekst
  }[st];
  return { centen: a.centen, stand: st, uitleg, onzeker: st === 'wacht' && !!a.poging, betaalTot: a.betaalTot, terugBijAnnuleren: st === 'betaald' && kan,
    terugCenten: t ? t.centen : 0, verrekendCenten: st === 'verrekend' ? a.verrekend.centen : 0 };
}

module.exports = { LOS_NA_MS, BETAALTIJD_MS, KOMST_MS, euro, keurInstelling, perPersoon, bedrag, beginMs, opTijd, betaalVerlopen, voorwaarden, bijSlot, stand, beeld };
