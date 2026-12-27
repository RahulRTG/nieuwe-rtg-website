/* Vergeten, deelbestand "zaakbel": DE BEL VAN DE ZAAK.

   Twee kanten. Wat het lid schreef staat vaak ook in een melding, naast zijn
   codenaam; dat gaat eruit. En loopt er nog iets waar een allergie of wens bij
   stond, dan hoort de zaak dat ze het opnieuw moet vragen.

   Dit loopt VOOR ./anoniem.js, die de codenaam in de bel vervangt: daarna is niet
   meer te zien welke regel van wie was. */
'use strict';

const voorRegex = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = (kern) => {
  const regels = (code, codenaam) => !codenaam ? [] : ((kern.db.data.supplierNotifications || {})[code] || [])
    .filter(n => n && (String(n.title) + ' ' + String(n.body)).includes(codenaam));

  /* Alleen een heel stuk tussen de scheidingstekens: een notitie "2" mag geen
     datum in dezelfde regel stukmaken. De offertebel kapt op negentig tekens
     (kern/vakwerk/pro.js), dus dat begin telt ook. */
  function zonder(code, codenaam, teksten) {
    const zoek = teksten.filter(Boolean).flatMap(t => [t, t.slice(0, 90)]).map(voorRegex);
    if (!zoek.length) return;
    const stuk = new RegExp('( · allergie: | · |: )(' + zoek.join('|') + ')(?= · |$)', 'g');
    for (const n of regels(code, codenaam)) n.body = String(n.body).replace(stuk, '');
  }

  // een gastchat (routes/member/terplaatse.js): codenaam in de titel, het bericht eronder
  function zonderChat(codenaam) {
    for (const code of Object.keys(kern.db.data.supplierNotifications || {}))
      for (const n of regels(code, codenaam)) if (String(n.title).includes(codenaam + ' → ')) n.body = 'Bericht verwijderd';
  }

  function vraagOpnieuw(vragen) {
    for (const { code, wat } of vragen) {
      kern.notifySupplier(code, { icon: 'zorg', title: 'Vraag allergieën en wensen opnieuw',
        body: 'Een gast liet zijn gegevens wissen. Voor ' + wat + ' ziet u geen allergieën, wensen of notities meer. Vraag ze opnieuw voordat u verdergaat.' });
      kern.sseToSupplier(code, 'sync', { scope: 'orders' });
    }
  }

  return { zonder, zonderChat, vraagOpnieuw };
};
