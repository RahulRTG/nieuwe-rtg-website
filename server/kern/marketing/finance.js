/* ============================================================================
   DE FINANCE-AFDELING VAN EEN ZAAK (MARKETING.md par. 6.5).

   Twee agents, op dezelfde balie als marketing: het schema heeft voor alle
   afdelingen een "Needs your yes", en de ondernemer kijkt zo op een plek.
   Beide maken alleen een VOORSTEL; goedkeuren doet
   de manager, en de uitgang `facturen` (routes/supplier/marketing-uitgangen.js)
   voert uit.

   INVOICE CHASER. Per vervallen factuur een herinneringsconcept. Vriendelijk,
   met het nummer en het bedrag, en met de zin dat de betaling al onderweg kan
   zijn. Het bedrag is wat er NU vervallen en onbetwist open staat (`vervallen`): na
   een deelbetaling dus de rest, en bij een betaalafspraak alleen de termijnen die
   voorbij zijn. Nooit een boete, incassokosten of rente (./vorm.js HERINNERINGSREGEL):
   dat is een besluit van de ondernemer, met eigen wettelijke regels. Na
   goedkeuren staat het concept in het RTMAIL-postvak van de zaak; versturen
   doet een mens daar. Dezelfde factuur krijgt pas na veertien dagen weer een
   voorstel, en niet zolang er een op de balie wacht.

   PAYMENT MATCHER. Een binnengekomen boeking op de RTG-rekening van de zaak
   naast de open facturen. Alleen een EENDUIDIGE koppeling wordt een voorstel:
   het factuurnummer staat in de omschrijving en het bedrag klopt op de cent,
   of het bedrag klopt en er is precies een open factuur en precies een
   boeking met dat bedrag. Al het andere telt als "niet eenduidig" en blijft
   handwerk: een gok die een factuur op betaald zet, laat een klant ten
   onrechte buiten de herinneringen vallen. Goedkeuren zet de factuur op
   betaald via de bestaande afboeking, die terug te draaien is. Een factuur met een
   deelbetaling, betaalafspraak of herinnering weigert die afboeking; de Matcher legt
   er dan geen voorstel voor neer maar telt hem in `inWerkOS`.

   De gegevens komen door `bron` (de smalle ingang opzet/kanalentoegang.js):
   open facturen op codenaam en inkomende boekingen. Dit bestand leest geen
   collectie zelf. */
'use strict';
const { nu: klokNu } = require('../../lib/klok');
const tijdzone = require('../tijdzone');
const PLAN = require('../facturatie/plan');
const telling = require('./telling'), { PER_KEER } = telling;
const { naarCenten, naarEuro, somCenten } = require('../geld/eenheid');
const { euro, dag } = require('./woorden');
const { WEG } = require('./vorm');

const HERHAAL_DAGEN = 14;
const DAG = 86400000;

/* Wat er van een factuur op `vandaag` vervallen en onbetwist open staat, of null. Ook
   null als een bedrag niet te lezen is: dan is er niets om aan te herinneren. */
function vervallen(f, vandaag) {
  const posten = (f.posten || [{ bedrag: f.totaal, vervaldatum: f.vervaldatum }]).filter((p) => p.vervaldatum && p.vervaldatum < vandaag);
  const som = somCenten(posten.map((p) => naarCenten(p.bedrag)));
  return !som ? null : { bedrag: naarEuro(som), sinds: posten.map((p) => p.vervaldatum).sort()[0] };
}

function herinneringTekst(f, vorm, rijp) {
  const u = vorm !== 'je', r = rijp || { bedrag: f.totaal, sinds: f.vervaldatum };
  const deel = naarCenten(r.bedrag) !== naarCenten(f.origineel === undefined ? f.totaal : f.origineel);
  return [
    u ? 'Goedendag,' : 'Hoi,',
    '',
    'Volgens onze administratie staat ' + (deel ? 'van factuur ' + f.nummer + ' nog ' + euro(r.bedrag) + ' open' : 'factuur ' + f.nummer + ' nog open: ' + euro(r.bedrag)) +
      (r.sinds ? ', te betalen uiterlijk ' + dag(r.sinds) : '') + '.',
    'Mogelijk is de betaling al onderweg; dan kan ' + (u ? 'u' : 'je') + ' dit bericht als niet verzonden beschouwen.',
    '',
    (u ? 'Zou u' : 'Zou je') + ' het bedrag willen overmaken onder vermelding van ' + f.nummer + '? ' +
      (u ? 'Heeft u' : 'Heb je') + ' een vraag over de factuur, laat het ons dan weten.',
    '',
    'Met vriendelijke groet'
  ].join('\n');
}

module.exports = ({ dossier, balie, bron }) => {
  const stand = (code) => (bron ? bron(code) : null) || { open: [], inkomend: [] };
  const vanFinance = (code, soort) => (balie.lijst(code).voorstellen || []).filter((v) => v.soort === soort && v.factuur);

  function herinneringen(code, nuMs) {
    const nu = Number.isFinite(nuMs) ? nuMs : klokNu();
    const vandaag = tijdzone.datumIn(new Date(nu));
    const alles = vanFinance(code, 'herinnering');
    const recent = (id) => alles.some((v) => v.status !== 'afgewezen' && v.factuur.id === id &&
      (v.status === 'wacht' || nu - Date.parse((v.besluit && v.besluit.op) || v.op) < HERHAAL_DAGEN * DAG));
    const d = dossier.huidig(code);
    const vorm = d && d.voice ? d.voice.aanspreekvorm : 'u';
    /* Werk OS herinnert ook (server/bedrijf/ondernemen-herinnering.js) en legt
       dat vast op de factuur; binnen veertien dagen daarna geen tweede
       (besluit van de eigenaar, MARKETING.md par. 6.6a). */
    const grens = tijdzone.datumIn(new Date(nu - HERHAAL_DAGEN * DAG));
    const t = telling();
    let werkos = 0;
    for (const f of telling.nieuwEerst(stand(code).open, alles, (v) => v.factuur.id)) {
      const rijp = vervallen(f, vandaag);
      if (!rijp) continue;
      const net = !!f.laatsteHerinnering && f.laatsteHerinnering > grens;
      if (net) werkos++;
      t.leg(net ? 'Werk OS er de laatste veertien dagen al aan herinnerde'
        : f.beoordelen ? 'de betaalafspraak eerst opnieuw beoordeeld moet worden (in Werk OS)'
          : recent(f.id) ? 'er al een herinnering wacht of net is goedgekeurd' : null,
      () => balie.voorstel(code, { soort: 'herinnering', uitgang: 'facturen', agent: 'invoice-chaser',
        concept: herinneringTekst(f, vorm, rijp) }, 'invoice-chaser', { factuur: f.id, nummer: f.nummer, bedrag: rijp.bedrag }));
    }
    return { ok: true, ...t.uit(), werkos };
  }

  /* Een betaling hoort bij het bedrag dat nog open staat, of bij een termijn daarvan. */
  const past = (f, c) => naarCenten(f.totaal) === c || (!!f.historie && (f.posten || []).some((p) => naarCenten(p.bedrag) === c));

  function koppelen(code) {
    const s = stand(code);
    const bezet = vanFinance(code, 'afboeking').filter((v) => v.status !== 'afgewezen');
    const open = s.open.filter((f) => !bezet.some((v) => v.factuur.id === f.id));
    const vrij = s.inkomend.filter((b) => !bezet.some((v) => v.factuur.boeking === b.id));
    let gemaakt = 0, nietEenduidig = 0, inWerkOS = 0, rest = 0;
    for (const b of vrij) {
      const zelfde = open.filter((f) => past(f, b.centen));
      const oms = String(b.oms || '').toLowerCase();
      const opNummer = zelfde.filter((f) => f.nummer && oms.includes(String(f.nummer).toLowerCase()));
      let f = null, grond = null;
      if (opNummer.length === 1) { f = opNummer[0]; grond = 'het factuurnummer staat in de omschrijving en het bedrag klopt'; }
      else if (!opNummer.length && zelfde.length === 1 && vrij.filter((x) => x.centen === b.centen).length === 1) {
        f = zelfde[0]; grond = 'alleen het bedrag klopt; kijk de omschrijving na';
      }
      if (!f) { if (zelfde.length) nietEenduidig++; continue; }
      if (f.historie) { inWerkOS++; continue; }
      if (gemaakt >= PER_KEER) { rest++; continue; }
      const concept = 'Betaling van ' + euro(naarEuro(b.centen)) + ' op ' + dag(b.at ? tijdzone.datumIn(new Date(b.at)) : '') +
        (b.oms ? ' ("' + String(b.oms).slice(0, 80) + '")' : '') + ' hoort waarschijnlijk bij factuur ' + f.nummer +
        (f.klant && f.klant !== WEG ? ' (' + f.klant + ')' : '') + '. Grond: ' + grond + '. Goedkeuren zet de factuur op betaald; terugdraaien kan bij Facturen.';
      const r = balie.voorstel(code, { soort: 'afboeking', uitgang: 'facturen', agent: 'payment-matcher', concept },
        'payment-matcher', { factuur: f.id, nummer: f.nummer, boeking: b.id });
      if (r.ok) { gemaakt++; open.splice(open.indexOf(f), 1); }
    }
    const waarom = [
      nietEenduidig && nietEenduidig + (nietEenduidig === 1 ? ' betaling past' : ' betalingen passen') + ' niet eenduidig: meer facturen of meer betalingen hebben hetzelfde bedrag. Koppel ze zelf bij Facturen.',
      inWerkOS && inWerkOS + (inWerkOS === 1 ? ' betaling hoort' : ' betalingen horen') + ' bij een factuur met een afspraak of een deelbetaling; die handelt u af in Werk OS.',
      rest && rest + (rest === 1 ? ' betaling volgt' : ' betalingen volgen') + ' als u deze voorstellen heeft behandeld en nog eens klikt.'
    ].filter(Boolean).join(' ');
    return { ok: true, gemaakt, nietEenduidig, ...(inWerkOS ? { inWerkOS } : {}), ...(rest ? { rest } : {}), ...(waarom ? { waarom } : {}) };
  }

  /* INVOICE WRITER (besluit par. 6.6a). De factuur-AI boekt niet meer zelf:
     hij leest de opdracht van de manager als plan (../facturatie/plan.js) en
     legt dat op de balie. Goedkeuren boekt precies de regels die er dan staan. */
  function factuurVoorstel(code, opdracht) {
    const p = PLAN.uitOpdracht(opdracht);
    if (p.error) return { error: p.error, status: 400 };
    const r = balie.voorstel(code, { soort: 'factuur', uitgang: 'facturen', agent: 'invoice-writer', concept: PLAN.tekst(p.plan) },
      'invoice-writer', { factuur: 'nieuw', nummer: null });
    return r.error ? r : { ok: true, voorstel: r.voorstel, antwoord: 'Het factuurvoorstel voor ' + p.plan.koper + ' staat op de marketingbalie. Geboekt wordt hij pas als u hem daar goedkeurt.' };
  }

  return { herinneringen, koppelen, herinneringTekst, factuurVoorstel };
};
module.exports.vervallen = vervallen;
