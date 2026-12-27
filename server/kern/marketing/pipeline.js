/* ============================================================================
   DE PIPELINE-AFDELING VAN EEN ZAAK (MARKETING.md par. 6.2).

   Twee agents, op dezelfde balie als marketing, finance en support.

   FOLLOW-UP WRITER. Per offerte die al tien dagen of langer bij de klant ligt
   zonder besluit (dezelfde drempel als kern/onderneming/pijplijn.js, die ze
   al aanwees zonder er iets mee te doen) een opvolgconcept op de balie. Kort
   en zonder druk: de vraag of de klant nog iets nodig heeft om te beslissen,
   en de ruimte om nee te zeggen. Geen korting, geen "nog maar even geldig"
   (de huisregels in ./vorm.js toetsen het concept, zoals elk ander). Na
   goedkeuren staat het als concept in RTMAIL met de klant al als ontvanger;
   versturen doet een mens. Dezelfde offerte krijgt pas na veertien dagen weer
   een voorstel, en niet zolang er een op de balie wacht.

   CALL PREP. Een voorbereiding op een gesprek met een klant, uit wat de zaak
   zelf van hem heeft: hoe vaak en wanneer hij kwam, zijn offertes en zijn open
   facturen -- op codenaam. Het is een LEZING: er wordt niets bewaard, er komt
   geen score of label bij, en niets uit De Salon of van een andere zaak
   (MARKETING.md par. 3.2: regels, geen profielen).

   De gegevens komen door `bron` (de smalle ingang opzet/kanalentoegang.js).
   Dit bestand leest geen collectie zelf. */
'use strict';
const { nu: klokNu } = require('../../lib/klok');
const { STIL_DAGEN } = require('../onderneming/pijplijn');

const telling = require('./telling');
const { EERDER } = telling;

const HERHAAL_DAGEN = 14;
const AL = 'er al een opvolging wacht of net is goedgekeurd';
const DAG = 86400000;

function opvolgTekst(o, vorm) {
  const u = vorm !== 'je';
  return [
    u ? 'Goedendag,' : 'Hoi,',
    '',
    (u ? 'U heeft' : 'Je hebt') + ' van ons een offerte gekregen' + (o.omschrijving ? ' voor ' + o.omschrijving : '') + '.',
    'We vroegen ons af of ' + (u ? 'u' : 'je') + ' nog iets nodig ' + (u ? 'heeft' : 'hebt') + ' om te beslissen: een vraag, een andere datum of een aanpassing.',
    'Past het nu niet, dan horen we dat ook graag; dan sluiten we de offerte netjes af.',
    '',
    'Met vriendelijke groet'
  ].join('\n');
}

module.exports = ({ dossier, balie, bron }) => {
  const b = bron || {};
  const lijst = (fn, ...a) => (typeof fn === 'function' ? fn(...a) : null) || [];

  function opvolgen(code, nuMs) {
    const nu = Number.isFinite(nuMs) ? nuMs : klokNu();
    const alles = (balie.lijst(code).voorstellen || []).filter((v) => v.offerte || v.kans);
    const waarover = (v) => (v.offerte || v.kans).id;
    const recent = (id) => alles.some((v) => v.status !== 'afgewezen' && waarover(v) === id &&
      (v.status === 'wacht' || nu - Date.parse((v.besluit && v.besluit.op) || v.op) < HERHAAL_DAGEN * DAG));
    const d = dossier.huidig(code);
    const vorm = d && d.voice ? d.voice.aanspreekvorm : 'u';
    const t = telling();
    /* Een zaak zonder vakgenre verkoopt in Werk OS: een kans die in de fase
       offerte stilstaat, krijgt hetzelfde concept. Daar is geen kanaal naar de
       klant; na goedkeuren staat het klaar en stuurt de ondernemer het zelf.
       Samen zijn ze een rij, want de grens van twintig geldt ook voor allebei samen. */
    const stil = [
      ...lijst(b.offertes, code, nu).filter((o) => o.status === 'aangeboden').map((o) => ({ id: o.id, dagen: o.dagen, uitgang: 'offertes',
        wat: { offerte: o.id, klant: o.klant, omschrijving: o.omschrijving } })),
      ...lijst(b.kansen, code, nu).map((k) => ({ id: k.id, dagen: k.dagen, uitgang: 'kansen',
        wat: { kans: k.id, werkruimte: k.werkruimte, klant: k.klant, omschrijving: k.titel } }))
    ].filter((x) => x.dagen >= STIL_DAGEN);
    for (const x of telling.nieuwEerst(stil, alles, waarover)) {
      t.leg(recent(x.id) ? AL : balie.isGewist(code, x.uitgang, x.id) ? EERDER : null, () => balie.voorstel(code, { soort: 'opvolging', uitgang: x.uitgang,
        agent: 'follow-up-writer', concept: opvolgTekst(x.wat, vorm) }, 'follow-up-writer', x.wat));
    }
    return { ok: true, ...t.uit(), drempelDagen: STIL_DAGEN };
  }

  function belvoorbereiding(code, klant, nuMs) {
    const wie = String(klant || '').trim();
    if (!wie) return { error: 'Voor welke klant? Geef de codenaam.', status: 400 };
    const zelfde = (x) => String(x || '').toLowerCase() === wie.toLowerCase();
    const boek = lijst(b.klanten, code).find((k) => zelfde(k.codenaam)) || null;
    const offertes = lijst(b.offertes, code, nuMs).filter((o) => zelfde(o.klant))
      .map((o) => ({ omschrijving: o.omschrijving, status: o.status, bedrag: o.bedrag, dagen: o.dagen }));
    const facturen = lijst(b.facturen, code).filter((f) => zelfde(f.klant))
      .map((f) => ({ nummer: f.nummer, totaal: f.totaal, vervaldatum: f.vervaldatum }));
    if (!boek && !offertes.length && !facturen.length) {
      return { error: 'Deze zaak heeft geen gegevens van ' + wie + '.', status: 404 };
    }
    const punten = [];
    if (boek) punten.push(boek.aantal + ' keer bij u geweest, het laatst op ' + String(boek.laatste || '').slice(0, 10) + '.');
    const open = offertes.filter((o) => o.status === 'aangeboden');
    if (open.length) punten.push(open.length + ' offerte' + (open.length === 1 ? ' ligt' : 's liggen') + ' bij de klant, de oudste ' + Math.max(...open.map((o) => o.dagen)) + ' dagen.');
    if (facturen.length) punten.push(facturen.length + ' factu' + (facturen.length === 1 ? 'ur staat' : 'ren staan') + ' nog open.');
    return { ok: true, klant: wie, punten, bezoek: boek ? { aantal: boek.aantal, laatste: boek.laatste } : null, offertes, facturen,
      nietGemeten: 'Alleen wat via RTG bij deze zaak liep. Er is niets bewaard: dit is een lezing van nu, geen profiel.' };
  }

  return { opvolgen, belvoorbereiding, opvolgTekst };
};
