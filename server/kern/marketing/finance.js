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

/* Een voorstel bewaart alleen de bronvelden waarop zijn tekst en koppeling
   berusten. Scalars worden gekopieerd: een latere mutatie van de bron kan het
   eerdere akkoord niet stil bijwerken. Bedragen komen van de bestaande geldeenheid. */
function bronbinding(f, b) {
  const centen = f && naarCenten(f.totaal);
  if (!f || !f.id || !f.nummer || centen == null) return null;
  if (b && (!b.id || !Number.isSafeInteger(b.centen) || !Number.isFinite(Date.parse(b.at)))) return null;
  return { versie: 1,
    factuur: { id: String(f.id), nummer: String(f.nummer), klant: f.klant == null ? null : String(f.klant), klantBron: f.klantBron || null,
      centen, vervaldatum: f.vervaldatum == null ? null : String(f.vervaldatum) },
    boeking: b ? { id: String(b.id), at: String(b.at), centen: b.centen, oms: String(b.oms || ''),
      rekeningBron: b.rekeningBron || null } : null };
}

/* Dezelfde vrije bronnen en matchkeuze gelden bij voorbereiden en beslissen.
   Andere niet-afgewezen voorstellen blijven hun factuur/boeking reserveren. */
function vrijeBron(stand, bezet) {
  return {
    open: stand.open.filter(f => !bezet.some(v => v.factuur.id === String(f.id))),
    vrij: stand.inkomend.filter(b => !bezet.some(v => v.factuur.boeking === String(b.id)))
  };
}
function passendeFactuur(open, vrij, b) {
  const zelfde = open.filter(f => naarCenten(f.totaal) === b.centen);
  /* Een referentie is een volledig token, inclusief interne nummertekens.
     F-1 is geen match in F-10, XF-1 of F-1/02. Leestekens eromheen mogen wel. */
  const nummers = String(b.oms || '').toLowerCase().match(/[\p{L}\p{N}]+(?:[-_/.][\p{L}\p{N}]+)*/gu) || [];
  const opNummer = zelfde.filter(f => f.nummer && nummers.includes(String(f.nummer).toLowerCase()));
  if (opNummer.length === 1) return { f: opNummer[0], zelfde, grond: 'het factuurnummer staat in de omschrijving en het bedrag klopt' };
  if (!opNummer.length && zelfde.length === 1 && vrij.filter(x => x.centen === b.centen).length === 1)
    return { f: zelfde[0], zelfde, grond: 'alleen het bedrag klopt; kijk de omschrijving na' };
  return { f: null, zelfde, grond: null };
}

/* De facturen-uitgang gebruikt dezelfde broneigenaar voor zijn zuivere
   voorcontrole. Geen save, statuswisseling of afboeking; oude ongebonden
   voorstellen moeten opnieuw voorbereid worden. */
function controleer(v, stand, voorstellen) {
  const nee = () => ({ status: 409, error: 'De factuur of betaling hoort niet meer bij dit voorstel. Bereid het opnieuw voor.' });
  const f = v && v.factuur, oud = f && f.bron;
  if (!f || !oud || oud.versie !== 1 || !['herinnering', 'afboeking'].includes(v.soort)) return nee();
  const facturen = stand && Array.isArray(stand.open) ? stand.open.filter(x => x && String(x.id) === f.id) : [];
  if (facturen.length !== 1) return nee();
  let b = null;
  if (v.soort === 'afboeking') {
    const boekingen = Array.isArray(stand.inkomend) ? stand.inkomend.filter(x => x && String(x.id) === f.boeking) : [];
    if (boekingen.length !== 1) return nee();
    b = boekingen[0];
    const bezet = voorstellen.filter(x => x.id !== v.id);
    const { open, vrij } = vrijeBron(stand, bezet);
    const match = passendeFactuur(open, vrij, b);
    if (!vrij.includes(b) || !match.f || String(match.f.id) !== f.id) return nee();
  } else if (f.boeking != null || oud.boeking != null) return nee();
  const nu = bronbinding(facturen[0], b);
  const gelijk = (a, z) => !!a && Object.keys(z).every(k => a[k] === z[k]);
  if (!nu || f.nummer !== nu.factuur.nummer || !gelijk(oud.factuur, nu.factuur) ||
      (b && (!gelijk(oud.boeking, nu.boeking) || nu.factuur.centen !== nu.boeking.centen))) return nee();
  return null;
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
      const binding = bronbinding(f, null);
      if (!binding) { overgeslagen++; continue; }
      const r = balie.voorstel(code, { soort: 'herinnering', uitgang: 'facturen', agent: 'invoice-chaser',
        concept: herinneringTekst(f, vorm) }, 'invoice-chaser', { factuur: f.id, nummer: f.nummer, financeBron: binding });
      if (r.ok) gemaakt++; else overgeslagen++;
    }
    return { ok: true, gemaakt, overgeslagen, werkos };
  }

  function koppelen(code) {
    const s = stand(code);
    const bezet = vanFinance(code, 'afboeking');
    const { open, vrij } = vrijeBron(s, bezet);
    let gemaakt = 0, nietEenduidig = 0;
    for (const b of vrij) {
      const { f, grond, zelfde } = passendeFactuur(open, vrij, b);
      if (!f || gemaakt >= PER_KEER) { if (zelfde.length) nietEenduidig++; continue; }
      const binding = bronbinding(f, b);
      if (!binding) { nietEenduidig++; continue; }
      const concept = 'Betaling van ' + euro(b.centen / 100) + ' op ' + String(b.at || '').slice(0, 10) +
        (b.oms ? ' ("' + String(b.oms).slice(0, 80) + '")' : '') + ' hoort waarschijnlijk bij factuur ' + f.nummer +
        (f.klant ? ' (' + f.klant + ')' : '') + '. Grond: ' + grond + '. Goedkeuren zet de factuur op betaald; terugdraaien kan bij Facturen.';
      const r = balie.voorstel(code, { soort: 'afboeking', uitgang: 'facturen', agent: 'payment-matcher', concept },
        'payment-matcher', { factuur: f.id, nummer: f.nummer, boeking: b.id, financeBron: binding });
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

  return { herinneringen, koppelen, herinneringTekst, factuurVoorstel,
    controleer: (code, v) => v.soort === 'factuur'
      ? (PLAN.uitTekst(v.concept).error ? { status: 422, error: PLAN.uitTekst(v.concept).error } : null)
      : controleer(v, stand(code), vanFinance(code, 'afboeking')) };
};
