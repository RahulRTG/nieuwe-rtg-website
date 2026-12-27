/* Het marketingscherm, deel drie: HET TEAMPOSTVAK EN HELP DOCS van Support, RESEARCH, DE
   KLIKS PER MAIL en DE CAMPAGNES (server/kern/marketing/support.js, research.js, kliks.js
   en campagnes.js). `laat` komt uit leverancier-marketing-deel2.js.

   Het teampostvak (MARKETING.md par. 6.6a): alleen een RTMAIL-team waarvan de manager met
   zijn eigen ledenaccount eigenaar is. Is die geen beheerder van de zaak meer, dan zegt de
   server in `vervallen` waarom de koppeling niet meer geldt; dat staat voorop, ook voor wie
   zelf geen teams heeft. */
async function laadTeam() {
  const r = await api('/api/supplier/marketing/teampost');
  const nu = r.koppeling && r.koppeling.teamId;
  $('#supTeam').innerHTML = '<option value="">Geen team gekoppeld</option>' + r.teams.map((t) =>
    '<option value="' + esc(t.id) + '"' + (t.id === nu ? ' selected' : '') + '>' + esc(t.naam + ' (' + t.adres + ')') + '</option>').join('');
  const verder = r.uitleg || (nu ? 'Support beantwoordt ook dit teampostvak.' : r.teams.length ? '' : 'U heeft nog geen eigen RTMAIL-team.');
  $('#supTeamStand').textContent = [r.vervallen, verder].filter(Boolean).join(' ');
  $('#supTeamZet').disabled = false;
}
async function zetTeam(knop) {
  knop.disabled = true;
  try {
    const r = await api('/api/supplier/marketing/teampost/zet', { team: $('#supTeam').value || null });
    $('#supTeamStand').textContent = r.koppeling ? 'Gekoppeld. Support beantwoordt ook dit teampostvak.' : 'Ontkoppeld.';
  } catch (e) { $('#supTeamStand').textContent = zinVan(e.message); } finally { knop.disabled = false; }
}

/* Lezen: niets wordt bewaard en niets komt op de balie. */
const leesRegel = (t) => (t ? '<p class="ds-meta">' + esc(t) + '</p>' : '');
async function toonLezing(knop, pad, uit, teken) {
  knop.disabled = true;
  try { $(uit).innerHTML = teken(await api('/api/supplier/marketing/' + pad)); }
  catch (e) { $(uit).innerHTML = leesRegel(zinVan(e.message)); } finally { knop.disabled = false; }
}
const markt = (r) => (!r.gemeten ? leesRegel('Niet na te kijken: ' + r.reden)
  : (r.verkenning.bronnen || []).map((b) => leesRegel(b.label + ': ' + (b.gemeten ? b.waarde + ' ' + (b.eenheid || '') : 'niet gemeten (' + (b.reden || '') + ')'))).join('') + leesRegel(r.grens));
/* Per afspraak wat uw zaak zelf van die klant weet, uit Call Prep (kern/marketing/pipeline.js). */
const briefs = (r) => (r.briefs.length ? r.briefs.map((b) => {
  const v = b.voorbereiding || {}, punten = v.error ? [v.error] : v.punten && v.punten.length ? v.punten : ['Nog niets dat u moet weten.'];
  return '<p class="lees">' + esc(b.wanneer + ' · ' + b.klant + (b.klus ? ' · ' + b.klus : '')) + '</p>' + punten.map(leesRegel).join('');
}).join('') : leesRegel('Deze week staat er geen klus in uw agenda.')) + leesRegel(r.grens);
const kliks = (r) => (r.mails.length ? r.mails.slice(0, 12).map((m) => leesRegel(m.titel + ': ' + m.tekst + (m.perLink.length ? ' · meest: ' + m.perLink[0].url : ''))).join('')
  : leesRegel('Nog geen mail via de balie of de nieuwsbrief verstuurd.')) + leesRegel(r.nietGemeten);
/* `tekst` en `uitleg` komen van de server: de stand van gisteravond, en onder de vijf geen getal. */
const campagnes = (r) => (r.campagnes.length
  ? r.campagnes.map((c) => leesRegel(c.naam + ': ' + c.tekst + ' · ' + location.origin + c.link)).join('') + leesRegel(r.uitleg)
  : leesRegel(r.waar ? 'Nog geen campagne. Geef er hierboven een naam.' : 'Uw zaak heeft geen plek in de app waar een lid boekt; een campagnelink kan hier niet.')) + leesRegel(r.nietGemeten);

document.addEventListener('DOMContentLoaded', () => {
  if (!$('#supHelp')) return;
  $('#supHelp').addEventListener('click', (ev) => laat(ev.currentTarget, 'support/helpdocs', '#supStand',
    (r) => (r.gemaakt ? 'Een pagina met ' + r.vragen + ' veelgestelde vragen ligt op de balie. ' + r.letOp : 'Nog geen pagina: ' + r.reden + '.')));
  $('#supTeamZet').addEventListener('click', (ev) => zetTeam(ev.currentTarget));
  $('#resMarkt').addEventListener('click', (ev) => toonLezing(ev.currentTarget, 'research/markt', '#resUit', markt));
  $('#resBriefs').addEventListener('click', (ev) => toonLezing(ev.currentTarget, 'research/briefs', '#resUit', briefs));
  // de Email Analyst: kliks per mail, nooit wie
  $('#anaKliks').addEventListener('click', (ev) => toonLezing(ev.currentTarget, 'analyse/mailkliks', '#anaKliksUit', kliks));
  // de Call Tracker: boekingen per campagne, alleen totalen
  $('#anaCampagnes').addEventListener('click', (ev) => toonLezing(ev.currentTarget, 'analyse/campagnes', '#anaCampagneUit', campagnes));
  $('#anaCampagne').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const leeg = verstuurd('#anaCampagneNaam');
    try {
      const r = await api('/api/supplier/marketing/analyse/campagnes/maak', { naam: $('#anaCampagneNaam').value });
      leeg();
      $('#anaCampagneUit').innerHTML = leesRegel('Zet deze link in uw stuk: ' + location.origin + r.campagne.link) +
        campagnes(await api('/api/supplier/marketing/analyse/campagnes'));
    } catch (e) { $('#anaCampagneUit').innerHTML = leesRegel(zinVan(e.message)); }
  });
});
