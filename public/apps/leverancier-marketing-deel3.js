/* De Delivery-afdeling op het marketingscherm (server/kern/marketing/delivery.js,
   MARKETING.md par. 6.6). Een knop laat een agent voorstellen op de balie
   leggen; uitvoeren gebeurt pas bij goedkeuren daar. `finance` en
   `voorstellen` komen uit leverancier-marketing-deel2.js. */
document.addEventListener('DOMContentLoaded', () => {
  if (!$('#delKickoff')) return;
  $('#delKickoff').addEventListener('click', (ev) => finance(ev.currentTarget, '/api/supplier/marketing/delivery/kickoff',
    (r) => (r.gemaakt ? voorstellen(r.gemaakt) + ' op de balie.' : 'Geen lopende klus zonder kickoff.') +
      (r.overgeslagen ? ' ' + r.overgeslagen + ' overgeslagen omdat er al een kickoff wacht.' : ''), '#delStand'));
  $('#delUpdate').addEventListener('click', (ev) => finance(ev.currentTarget, '/api/supplier/marketing/delivery/updates',
    (r) => (r.gemaakt ? voorstellen(r.gemaakt) + ' op de balie.' : 'Geen klus is aan een update toe.') +
      (r.overgeslagen ? ' ' + r.overgeslagen + ' overgeslagen: de laatste is minder dan een week oud of wacht nog.' : ''), '#delStand'));
});
