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
   `bron` (de smalle ingang opzet/kanalentoegang.js). */
'use strict';

const WEEK = 7 * 86400000;
const PER_KEER = 20;
const LOPEND = ['akkoord', 'ingepland'];

const datum = (iso) => {
  const [j, m, d] = String(iso || '').split('-');
  return d ? Number(d) + '-' + Number(m) + '-' + j : '';
};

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
  const klussen = (code, nu) => ((typeof b.klussen === 'function' ? b.klussen(code, nu) : null) || [])
    .filter((k) => k && k.klant && LOPEND.includes(k.stadium));
  const tijd = (v) => Date.parse((v.besluit && v.besluit.op) || v.op);

  function leg(code, nu, soort, kies, tekst) {
    const eerder = (balie.lijst(code).voorstellen || []).filter((v) => v.klus && v.status !== 'afgewezen');
    const d = dossier.huidig(code);
    const vorm = d && d.voice ? d.voice.aanspreekvorm : 'u';
    let gemaakt = 0, overgeslagen = 0;
    for (const k of klussen(code, nu)) {
      const van = eerder.filter((v) => v.klus.id === k.id);
      const stand = kies(van, nu);
      if (stand === 'niet') continue;
      if (stand === 'later' || gemaakt >= PER_KEER) { overgeslagen++; continue; }
      const r = balie.voorstel(code, { soort, uitgang: 'klussen', agent: soort + '-writer', concept: tekst(k, vorm) },
        soort + '-writer', { klus: k.id, klant: k.klant, omschrijving: k.omschrijving });
      if (r.ok) gemaakt++; else overgeslagen++;
    }
    return { ok: true, gemaakt, overgeslagen };
  }

  /* Een kickoff per klus: klaar als hij is goedgekeurd, overgeslagen zolang er een wacht. */
  const kickoffs = (code, nuMs) => leg(code, Number.isFinite(nuMs) ? nuMs : Date.now(), 'kickoff', (van) => {
    const kick = van.filter((v) => v.soort === 'kickoff');
    return kick.some((v) => v.status === 'goedgekeurd') ? 'niet' : kick.length ? 'later' : 'ja';
  }, kickoffTekst);

  /* Een update pas een week na de goedgekeurde kickoff, en daarna hooguit eens per week. */
  const klusUpdates = (code, nuMs) => leg(code, Number.isFinite(nuMs) ? nuMs : Date.now(), 'update', (van, nu) => {
    const kick = van.find((v) => v.soort === 'kickoff' && v.status === 'goedgekeurd');
    if (!kick) return 'niet';
    const upd = van.filter((v) => v.soort === 'update');
    if (upd.some((v) => v.status === 'wacht')) return 'later';
    const laatst = Math.max(tijd(kick), ...upd.map(tijd));
    return nu - laatst >= WEEK ? 'ja' : 'later';
  }, updateTekst);

  /* Een Werk OS-project met een klant: hooguit eens per week een stand, nooit
     zolang er een wacht. Na goedkeuren staat hij klaar; versturen doet de ondernemer. */
  function projectUpdates(code, nuMs) {
    const nu = Number.isFinite(nuMs) ? nuMs : Date.now();
    const eerder = (balie.lijst(code).voorstellen || []).filter((v) => v.project && v.status !== 'afgewezen');
    const d = dossier.huidig(code);
    const vorm = d && d.voice ? d.voice.aanspreekvorm : 'u';
    let gemaakt = 0, overgeslagen = 0;
    for (const p of ((typeof b.projecten === 'function' ? b.projecten(code) : null) || []).filter((x) => x && x.klant)) {
      const van = eerder.filter((v) => v.project.id === p.id);
      if (van.some((v) => v.status === 'wacht') || van.some((v) => nu - tijd(v) < WEEK) || gemaakt >= PER_KEER) { overgeslagen++; continue; }
      const r = balie.voorstel(code, { soort: 'update', uitgang: 'projecten', agent: 'update-writer', concept: projectTekst(p, vorm) },
        'update-writer', { project: p.id, klant: p.klant, omschrijving: p.naam });
      if (r.ok) gemaakt++; else overgeslagen++;
    }
    return { ok: true, gemaakt, overgeslagen };
  }

  /* De knop Updates voorstellen neemt klussen en Werk OS-projecten samen. */
  function updates(code, nuMs) {
    const k = klusUpdates(code, nuMs), p = projectUpdates(code, nuMs);
    return { ok: true, gemaakt: k.gemaakt + p.gemaakt, overgeslagen: k.overgeslagen + p.overgeslagen };
  }

  return { kickoffs, updates, projectUpdates, kickoffTekst, updateTekst, projectTekst };
};
