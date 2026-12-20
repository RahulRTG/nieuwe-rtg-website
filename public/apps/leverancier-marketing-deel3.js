/* De Delivery-afdeling op het marketingscherm (server/kern/marketing/delivery.js,
   MARKETING.md par. 6.6). Een knop laat een agent voorstellen op de balie
   leggen; uitvoeren gebeurt pas bij goedkeuren daar. `finance` en
   `voorstellen` komen uit leverancier-marketing-deel2.js.
   Daaronder het teampostvak van Support (MARKETING.md par. 6.6a): alleen een
   RTMAIL-team waarvan de manager met zijn eigen ledenaccount eigenaar is. */
async function laadTeam() {
  const r = await api('/api/supplier/marketing/teampost').catch(() => null);
  if (!r) return;
  const nu = r.koppeling && r.koppeling.teamId;
  $('#supTeam').innerHTML = '<option value="">Geen team gekoppeld</option>' + r.teams.map((t) =>
    '<option value="' + esc(t.id) + '"' + (t.id === nu ? ' selected' : '') + '>' + esc(t.naam + ' (' + t.adres + ')') + '</option>').join('');
  $('#supTeamStand').textContent = r.uitleg || (nu ? 'Support beantwoordt ook dit teampostvak.' : r.teams.length ? '' : 'U heeft nog geen eigen RTMAIL-team.');
}
async function zetTeam(knop) {
  knop.disabled = true;
  try {
    const r = await api('/api/supplier/marketing/teampost/zet', { team: $('#supTeam').value || null });
    $('#supTeamStand').textContent = r.koppeling ? 'Gekoppeld. Support beantwoordt ook dit teampostvak.' : 'Ontkoppeld.';
  } catch (e) { $('#supTeamStand').textContent = e.message; } finally { knop.disabled = false; }
}
document.addEventListener('DOMContentLoaded', () => {
  if ($('#supHelp')) $('#supHelp').addEventListener('click', (ev) => finance(ev.currentTarget, '/api/supplier/marketing/support/helpdocs',
    (r) => r.gemaakt ? 'Een pagina met ' + r.vragen + ' veelgestelde vragen ligt op de balie. ' + r.letOp : 'Nog geen pagina: ' + r.reden + '.', '#supStand'));
  if ($('#supTeam')) { laadTeam(); $('#supTeamZet').addEventListener('click', (ev) => zetTeam(ev.currentTarget)); }
  if (!$('#delKickoff')) return;
  $('#delKickoff').addEventListener('click', (ev) => finance(ev.currentTarget, '/api/supplier/marketing/delivery/kickoff',
    (r) => (r.gemaakt ? voorstellen(r.gemaakt) + ' op de balie.' : 'Geen lopende klus zonder kickoff.') +
      (r.overgeslagen ? ' ' + r.overgeslagen + ' overgeslagen omdat er al een kickoff wacht.' : ''), '#delStand'));
  $('#delUpdate').addEventListener('click', (ev) => finance(ev.currentTarget, '/api/supplier/marketing/delivery/updates',
    (r) => (r.gemaakt ? voorstellen(r.gemaakt) + ' op de balie.' : 'Geen klus is aan een update toe.') +
      (r.overgeslagen ? ' ' + r.overgeslagen + ' overgeslagen: de laatste is minder dan een week oud of wacht nog.' : ''), '#delStand'));
});

/* Outreach en Research (server/kern/marketing/outreach.js en research.js). */
const resRegel = (t) => '<p class="ds-meta">' + esc(t) + '</p>';
async function research(knop, pad, toon) {
  knop.disabled = true;
  try { $('#resUit').innerHTML = toon(await api(pad)); } catch (e) { $('#resUit').innerHTML = resRegel(e.message); } finally { knop.disabled = false; }
}
document.addEventListener('DOMContentLoaded', () => {
  if (!$('#outOpener')) return;
  $('#outOpener').addEventListener('click', (ev) => finance(ev.currentTarget, '/api/supplier/marketing/outreach/openers',
    (r) => (r.gemaakt ? voorstellen(r.gemaakt) + ' op de balie.' : 'Geen open vraag in de Mall waarop u nog niet reageerde.') +
      (r.overgeslagen ? ' ' + r.overgeslagen + ' overgeslagen omdat er al een reactie wacht.' : ''), '#outStand'));
  $('#resMarkt').addEventListener('click', (ev) => research(ev.currentTarget, '/api/supplier/marketing/research/markt', (r) =>
    !r.gemeten ? resRegel('Niet na te kijken: ' + r.reden) :
      (r.verkenning.bronnen || []).map((b) => resRegel(b.label + ': ' + (b.gemeten ? b.waarde + ' ' + (b.eenheid || '') : 'niet gemeten (' + (b.reden || '') + ')'))).join('') + resRegel(r.grens)));
  $('#resBriefs').addEventListener('click', (ev) => research(ev.currentTarget, '/api/supplier/marketing/research/briefs', (r) =>
    (r.briefs.length ? r.briefs.map((b) => resRegel(b.wanneer + ' · ' + b.klant + (b.klus ? ' · ' + b.klus : ''))).join('')
      : resRegel('Deze week staat er geen klus in uw agenda.')) + resRegel(r.grens)));
  // de Email Analyst: kliks per mail, nooit wie (server/kern/marketing/kliks.js)
  $('#anaKliks').addEventListener('click', async (ev) => {
    const knop = ev.currentTarget;
    knop.disabled = true;
    try {
      const r = await api('/api/supplier/marketing/analyse/mailkliks');
      $('#anaKliksUit').innerHTML = (r.mails.length ? r.mails.slice(0, 12).map((m) => resRegel(m.titel + ': ' + m.kliks + (m.kliks === 1 ? ' klik' : ' kliks') + ' bij ' + m.ontvangers + ' ontvanger(s)' +
        (m.perLink.length ? ' · meest: ' + m.perLink[0].url : ''))).join('') : resRegel('Nog geen mail via de balie of de nieuwsbrief verstuurd.')) + resRegel(r.nietGemeten || '');
    } catch (e) { $('#anaKliksUit').innerHTML = resRegel(e.message); } finally { knop.disabled = false; }
  });
  // de Call Tracker: boekingen per campagne, alleen totalen (server/kern/marketing/campagnes.js)
  const campagneRegels = (r) => (r.campagnes.length ? r.campagnes.map((c) => resRegel(c.naam + ': ' + c.boeking + ' boeking(en), ' + c.reservering + ' reservering(en) · ' + location.origin + c.link)).join('')
    : resRegel(r.waar ? 'Nog geen campagne. Geef er hierboven een naam.' : 'Uw zaak heeft geen plek in de app waar een lid boekt; een campagnelink kan hier niet.')) + resRegel(r.nietGemeten || '');
  $('#anaCampagnes').addEventListener('click', async (ev) => {
    const knop = ev.currentTarget;
    knop.disabled = true;
    try { $('#anaCampagneUit').innerHTML = campagneRegels(await api('/api/supplier/marketing/analyse/campagnes')); }
    catch (e) { $('#anaCampagneUit').innerHTML = resRegel(e.message); } finally { knop.disabled = false; }
  });
  $('#anaCampagne').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      const r = await api('/api/supplier/marketing/analyse/campagnes/maak', { naam: $('#anaCampagneNaam').value });
      $('#anaCampagneNaam').value = '';
      $('#anaCampagneUit').innerHTML = resRegel('Zet deze link in uw stuk: ' + location.origin + r.campagne.link) +
        campagneRegels(await api('/api/supplier/marketing/analyse/campagnes'));
    } catch (e) { $('#anaCampagneUit').innerHTML = resRegel(e.message); }
  });
});
