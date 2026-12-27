/* ============================================================================
   DE FINANCE-AFDELING VAN EEN ZAAK (MARKETING.md par. 6.5).

   Drie agents, op dezelfde balie als marketing: het schema heeft voor alle
   afdelingen een "Needs your yes", en de ondernemer kijkt zo op een plek.
   Alle drie maken alleen een VOORSTEL; goedkeuren doet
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
   voorstel, en niet zolang er een op de balie wacht. Meldde de koper zelf dat hij
   heeft voldaan (`koperVoldaanOp`, een inkoop tussen zaken), dan komt er geen: dat is
   nog geen bewijs, maar eerst kijkt de verkoper dan na of het geld binnen is. Zegt hij
   "Toch niet betaald", dan vervalt die melding (../facturatie/afboeken.js).

   PAYMENT MATCHER. Legt een binnengekomen betaling naast de open facturen; hoe, en
   wanneer niet, staat in ./finance-koppelen.js. INVOICE WRITER staat onderaan.

   De gegevens komen door `bron` (de smalle ingang opzet/kanalentoegang.js):
   open facturen op codenaam en inkomende boekingen. Dit bestand leest geen
   collectie zelf. */
'use strict';
const { nu: klokNu } = require('../../lib/klok');
const tijdzone = require('../tijdzone');
const PLAN = require('../facturatie/plan');
const telling = require('./telling');
const { naarCenten, naarEuro, somCenten } = require('../geld/eenheid');
const { euro, dag } = require('./woorden');

const HERHAAL_DAGEN = 14;
const DAG = 86400000;

/* Wat er van een factuur op `vandaag` vervallen en onbetwist open staat, of null. Ook
   null als een bedrag niet te lezen is: dan is er niets om aan te herinneren. */
function vervallen(f, vandaag) {
  const posten = (f.posten || [{ bedrag: f.totaal, vervaldatum: f.vervaldatum }]).filter((p) => p.vervaldatum && p.vervaldatum < vandaag);
  const som = somCenten(posten.map((p) => naarCenten(p.bedrag)));
  return !som ? null : { bedrag: naarEuro(som), sinds: posten.map((p) => p.vervaldatum).sort()[0] };
}

/* Wat de verkoper kan zeggen als hij heeft nagekeken of het geld binnen is. Een factuur met een
   deelbetaling, afspraak of herinnering boekt hij af in Werk OS (../facturatie/afboeken.js). */
const waarAfboeken = (f) => (f.historie ? 'leg dat vast in Werk OS, of kies bij Facturen Toch niet betaald' : 'kies bij Facturen Betaald of Toch niet betaald');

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

  function herinneringen(code, nuMs) {
    const nu = Number.isFinite(nuMs) ? nuMs : klokNu();
    const vandaag = tijdzone.datumIn(new Date(nu));
    const alles = (balie.lijst(code).voorstellen || []).filter((v) => v.soort === 'herinnering' && v.factuur);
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
      t.leg(f.koperVoldaanOp ? 'de koper meldde dat hij heeft voldaan (kijk na of het geld binnen is en ' + waarAfboeken(f) + ')'
        : net ? 'Werk OS er de laatste veertien dagen al aan herinnerde'
        : f.beoordelen ? 'de betaalafspraak eerst opnieuw beoordeeld moet worden (in Werk OS)'
          : recent(f.id) ? 'er al een herinnering wacht of net is goedgekeurd' : null,
      () => balie.voorstel(code, { soort: 'herinnering', uitgang: 'facturen', agent: 'invoice-chaser',
        concept: herinneringTekst(f, vorm, rijp) }, 'invoice-chaser', { factuur: f.id, nummer: f.nummer, bedrag: rijp.bedrag }));
    }
    return { ok: true, ...t.uit(), werkos };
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

  return { herinneringen, koppelen: require('./finance-koppelen')({ balie, stand }), herinneringTekst, factuurVoorstel };
};
Object.assign(module.exports, { vervallen, waarAfboeken });
