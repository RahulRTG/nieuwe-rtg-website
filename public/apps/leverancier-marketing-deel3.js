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
