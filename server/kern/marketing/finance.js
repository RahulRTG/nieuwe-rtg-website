/* ============================================================================
   DE FINANCE-AFDELING VAN EEN ZAAK (MARKETING.md par. 6.5).

   Twee agents, op dezelfde balie als marketing: het schema heeft voor alle
   afdelingen een "Needs your yes", en de ondernemer hoort niet op twee
   plekken te moeten kijken. Beide maken alleen een VOORSTEL; goedkeuren doet
   de manager, en de uitgang `facturen` (routes/supplier/marketing-uitgangen.js)
   voert uit.

   INVOICE CHASER. Per vervallen factuur een herinneringsconcept. Vriendelijk,
   met het nummer en het bedrag, en met de zin dat de betaling al onderweg kan
   zijn. Nooit een boete, incassokosten of rente (./vorm.js HERINNERINGSREGEL):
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
   betaald via de bestaande afboeking, die terug te draaien is.

   De gegevens komen door `bron` (de smalle ingang opzet/kanalentoegang.js):
   open facturen op codenaam en inkomende boekingen. Dit bestand leest geen
   collectie zelf. */
'use strict';
const tijdzone = require('../tijdzone');
const { naarCenten } = require('../geld/eenheid');
const PLAN = require('../facturatie/plan');

const HERHAAL_DAGEN = 14;
const PER_KEER = 20;
const DAG = 86400000;

const euro = (n) => '€ ' + (Math.round(Number(n) * 100) / 100).toFixed(2).replace('.', ',');

function herinneringTekst(f, vorm) {
  const u = vorm !== 'je';
  return [
    u ? 'Goedendag,' : 'Hoi,',
    '',
    'Volgens onze administratie staat factuur ' + f.nummer + ' nog open: ' + euro(f.totaal) +
      (f.vervaldatum ? ', te betalen uiterlijk ' + f.vervaldatum : '') + '.',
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
  const vanFinance = (code, soort) => (balie.lijst(code).voorstellen || [])
    .filter((v) => v.soort === soort && v.factuur && v.status !== 'afgewezen');

  function herinneringen(code, nuMs) {
    const nu = Number.isFinite(nuMs) ? nuMs : Date.now();
    const vandaag = tijdzone.datumIn(new Date(nu));
    const eerder = vanFinance(code, 'herinnering');
    const recent = (id) => eerder.some((v) => v.factuur.id === id &&
      (v.status === 'wacht' || nu - Date.parse((v.besluit && v.besluit.op) || v.op) < HERHAAL_DAGEN * DAG));
    const d = dossier.huidig(code);
    const vorm = d && d.voice ? d.voice.aanspreekvorm : 'u';
    /* Werk OS herinnert ook (server/bedrijf/ondernemen-herinnering.js) en legt
       dat vast op de factuur; binnen veertien dagen daarna geen tweede
       (besluit van de eigenaar, MARKETING.md par. 6.6a). */
    const grens = tijdzone.datumIn(new Date(nu - HERHAAL_DAGEN * DAG));
    let gemaakt = 0, overgeslagen = 0, werkos = 0;
    for (const f of stand(code).open) {
      if (!f.vervaldatum || f.vervaldatum >= vandaag) continue;
      if (f.laatsteHerinnering && f.laatsteHerinnering > grens) { werkos++; overgeslagen++; continue; }
      if (recent(f.id) || gemaakt >= PER_KEER) { overgeslagen++; continue; }
      const r = balie.voorstel(code, { soort: 'herinnering', uitgang: 'facturen', agent: 'invoice-chaser',
        concept: herinneringTekst(f, vorm) }, 'invoice-chaser', { factuur: f.id, nummer: f.nummer });
      if (r.ok) gemaakt++; else overgeslagen++;
    }
    return { ok: true, gemaakt, overgeslagen, werkos };
  }

  function koppelen(code) {
    const s = stand(code);
    const bezet = vanFinance(code, 'afboeking');
    const open = s.open.filter((f) => !bezet.some((v) => v.factuur.id === f.id));
    const vrij = s.inkomend.filter((b) => !bezet.some((v) => v.factuur.boeking === b.id));
    let gemaakt = 0, nietEenduidig = 0;
    for (const b of vrij) {
      const zelfde = open.filter((f) => naarCenten(f.totaal) === b.centen);
      const oms = String(b.oms || '').toLowerCase();
      const opNummer = zelfde.filter((f) => f.nummer && oms.includes(String(f.nummer).toLowerCase()));
      let f = null, grond = null;
      if (opNummer.length === 1) { f = opNummer[0]; grond = 'het factuurnummer staat in de omschrijving en het bedrag klopt'; }
      else if (!opNummer.length && zelfde.length === 1 && vrij.filter((x) => x.centen === b.centen).length === 1) {
        f = zelfde[0]; grond = 'alleen het bedrag klopt; kijk de omschrijving na';
      }
      if (!f || gemaakt >= PER_KEER) { if (zelfde.length) nietEenduidig++; continue; }
      const concept = 'Betaling van ' + euro(b.centen / 100) + ' op ' + String(b.at || '').slice(0, 10) +
        (b.oms ? ' ("' + String(b.oms).slice(0, 80) + '")' : '') + ' hoort waarschijnlijk bij factuur ' + f.nummer +
        (f.klant ? ' (' + f.klant + ')' : '') + '. Grond: ' + grond + '. Goedkeuren zet de factuur op betaald; terugdraaien kan bij Facturen.';
      const r = balie.voorstel(code, { soort: 'afboeking', uitgang: 'facturen', agent: 'payment-matcher', concept },
        'payment-matcher', { factuur: f.id, nummer: f.nummer, boeking: b.id });
      if (r.ok) { gemaakt++; open.splice(open.indexOf(f), 1); }
    }
    return { ok: true, gemaakt, nietEenduidig };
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
