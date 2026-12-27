/* ============================================================================
   DE DELIVERY-AFDELING VAN EEN ZAAK (MARKETING.md par. 6.6).

   Twee agents, op dezelfde balie als marketing, finance, support en pipeline.
   Ze schrijven een klant over zijn EIGEN klus: een offerte waar hij ja op zei
   (kern/onderneming/klussen.js volgt die van akkoord tot betaald).

   KICKOFF WRITER. Per klus die akkoord is of al in de agenda staat, en waarvoor
   nog geen kickoff is goedgekeurd of wacht, een bericht: dank voor het akkoord,
   wat er is afgesproken, de datum als die in de agenda staat (anders: we
   nemen contact op voor een datum), en de vraag of er iets veranderd is.

   WEEKLY UPDATE. Een week na een goedgekeurde kickoff, en daarna hooguit eens
   per week, een korte stand: de datum in de agenda, of dat er nog geen datum
   is. ALLEEN WAT WIJ WETEN. De agenda bewijst geen voortgang, dus er staat
   nooit "we zijn al ver" of een percentage. Uitgevoerd werk en facturen laat
   Delivery aan Finance over.

   Na goedkeuren staat het bericht als concept in het RTMAIL-postvak van de zaak
   met de klant als ontvanger; versturen doet een mens. De gegevens komen door
   `bron` (de smalle ingang opzet/kanalentoegang.js).

   Tussen voorstellen en goedkeuren kan een klus zijn afgerond of verzet. Het
   voorstel onthoudt daarom de dag uit de agenda, en bij het klaarzetten wordt die
   naast de dag van nu gelegd (./nogwaar.js). */
'use strict';
const { nu: klokNu } = require('../../lib/klok');
const telling = require('./telling');
const { EERDER } = telling;
const { dag: datum } = require('./woorden');

const WEEK = 7 * 86400000;
const LOPEND = ['akkoord', 'ingepland'];

function kickoffTekst(k, vorm) {
  const u = vorm !== 'je';
  return [
    u ? 'Goedendag,' : 'Hoi,',
    '',
    'Dank voor ' + (u ? 'uw' : 'je') + ' akkoord' + (k.omschrijving ? ' op onze offerte voor ' + k.omschrijving : '') + '.',
    k.wanneer ? 'In onze agenda staat de klus op ' + datum(k.wanneer) + '.'
      : 'We nemen contact met ' + (u ? 'u' : 'je') + ' op om een datum af te spreken.',
    'Is er intussen iets veranderd, of ' + (u ? 'heeft u' : 'heb je') + ' nog een vraag? Laat het ons gerust weten.',
    '',
    'Met vriendelijke groet'
  ].join('\n');
}

function updateTekst(k, vorm) {
  const u = vorm !== 'je';
  return [
    u ? 'Goedendag,' : 'Hoi,',
    '',
    'Een korte stand van ' + (u ? 'uw' : 'je') + ' klus' + (k.omschrijving ? ' (' + k.omschrijving + ')' : '') + '.',
    k.wanneer ? 'Hij staat in onze agenda op ' + datum(k.wanneer) + '.'
      : 'Er staat nog geen datum vast; we komen daar bij ' + (u ? 'u' : 'je') + ' op terug.',
    (u ? 'Heeft u' : 'Heb je') + ' een vraag, dan horen we het graag.',
    '',
    'Met vriendelijke groet'
  ].join('\n');
}

/* Een Werk OS-project (bedrijf/zaakwerk.js): de stand komt uit taken die af
   zijn en uit de mijlpalen, nooit uit een ingevuld percentage. */
function projectTekst(p, vorm) {
  const u = vorm !== 'je';
  return [
    u ? 'Goedendag,' : 'Hoi,',
    '',
    'Een korte stand van het project ' + p.naam + '.',
    p.taken ? p.klaar + ' van de ' + p.taken + ' taken ' + (p.klaar === 1 ? 'is' : 'zijn') + ' af.' : 'Het werk is nog niet in taken opgedeeld.',
    p.mijlpaal ? 'De volgende mijlpaal is ' + p.mijlpaal.naam + ' op ' + datum(p.mijlpaal.datum) + '.'
      : (p.eind ? 'De geplande einddatum is ' + datum(p.eind) + '.' : ''),
    (u ? 'Heeft u' : 'Heb je') + ' een vraag, dan horen we het graag.',
    '',
    'Met vriendelijke groet'
  ].filter((r, i, a) => r !== '' || a[i - 1] !== '').join('\n');
}

module.exports = ({ dossier, balie, bron }) => {
  const b = bron || {};
  const lijst = (fn, ...a) => ((typeof fn === 'function' ? fn(...a) : null) || []).filter((x) => x && x.klant);
  const tijd = (v) => Date.parse((v.besluit && v.besluit.op) || v.op);
  const waarover = (v) => (v.klus || v.project || {}).id;

  /* Een klus uit de agenda en een Werk OS-project in dezelfde vorm: langs welke uitgang het
     bericht gaat, wat erin staat, en wat het voorstel ervan onthoudt. */
  const klussen = (code, nu, tekst) => lijst(b.klussen, code, nu).filter((k) => LOPEND.includes(k.stadium)).map((k) => ({ id: k.id, uitgang: 'klussen',
    tekst: (vorm) => tekst(k, vorm), wat: { klus: k.id, klant: k.klant, omschrijving: k.omschrijving, wanneer: k.wanneer } }));
  const projecten = (code) => lijst(b.projecten, code).map((p) => ({ id: p.id, uitgang: 'projecten',
    tekst: (vorm) => projectTekst(p, vorm), wat: { project: p.id, werkruimte: p.werkruimte, klant: p.klant, omschrijving: p.naam } }));

  function leg(code, nu, soort, rij, kies) {
    const alles = (balie.lijst(code).voorstellen || []).filter(waarover);
    const d = dossier.huidig(code);
    const vorm = d && d.voice ? d.voice.aanspreekvorm : 'u';
    const t = telling();
    for (const x of telling.nieuwEerst(rij, alles.filter((v) => v.soort === soort), waarover)) {
      const stand = kies(alles.filter((v) => waarover(v) === x.id && v.status !== 'afgewezen'), x);
      if (stand === 'niet') continue;
      t.leg(stand || (balie.isGewist(code, x.uitgang, x.id) ? EERDER : null), () => balie.voorstel(code,
        { soort, uitgang: x.uitgang, agent: soort + '-writer', concept: x.tekst(vorm) }, soort + '-writer', x.wat));
    }
    return { ok: true, ...t.uit() };
  }

  const WACHT = 'er al een bericht over op de balie wacht';
  const VERS = 'de laatste stand minder dan een week oud is';
  /* `kies` zegt 'niet' (hier hoort geen bericht), een reden om over te slaan, of niets.
     Een kickoff per klus: klaar als hij is goedgekeurd, overgeslagen zolang er een wacht. */
  function kickoffs(code, nuMs) {
    const nu = Number.isFinite(nuMs) ? nuMs : klokNu();
    return leg(code, nu, 'kickoff', klussen(code, nu, kickoffTekst), (van) => {
      const kick = van.filter((v) => v.soort === 'kickoff');
      return kick.some((v) => v.status === 'goedgekeurd') ? 'niet' : kick.length ? WACHT : null;
    });
  }

  /* De knop Updates voorstellen neemt klussen en Werk OS-projecten samen, als een rij: anders
     gaan de klussen elke keer voor en komt een project nooit aan de beurt.
     Van een klus pas een week na de goedgekeurde kickoff een stand, van een project meteen;
     daarna van allebei hooguit eens per week, en nooit zolang er een wacht. De stand van een
     project staat na goedkeuren klaar; versturen doet de ondernemer. */
  function updates(code, nuMs) {
    const nu = Number.isFinite(nuMs) ? nuMs : klokNu();
    return leg(code, nu, 'update', [...klussen(code, nu, updateTekst), ...projecten(code)], (van, x) => {
      const kick = van.find((v) => v.soort === 'kickoff' && v.status === 'goedgekeurd');
      if (x.uitgang === 'klussen' && !kick) return 'niet';
      const upd = van.filter((v) => v.soort === 'update');
      if (upd.some((v) => v.status === 'wacht')) return WACHT;
      return [kick, ...upd].filter(Boolean).some((v) => nu - tijd(v) < WEEK) ? VERS : null;
    });
  }

  return { kickoffs, updates, kickoffTekst, updateTekst, projectTekst };
};
module.exports.LOPEND = LOPEND;
