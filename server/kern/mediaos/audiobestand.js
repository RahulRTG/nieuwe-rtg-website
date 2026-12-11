/* Projectie van de bestaande muziekbron, geen opslag of rechtenmotor.
   De namespace scheidt bestanden van Klankwerk-uitgaven. Alleen het bron-id
   gaat mee; een luisterkaart wordt pas na een bewuste afspeelhandeling gehaald. */
'use strict';
module.exports = u => ({
  id: 'track:bestand:' + u.id, vorm: 'track', vormNaam: 'Muziek',
  titel: u.naam, maker: { codenaam: u.maker }, at: u.at,
  duurS: u.duurS || null, onderwerp: 'muziek',
  meta: 'Audiobestand' + (u.duurS ? ' · ' + Math.round(u.duurS) + ' s' : ''),
  spelen: { soort: 'audio', bron: u.id }, cijfers: { mooi: u.mooi || 0 },
  toelichting: u.beschrijving || '', mijn: !!u.vanMij,
  rechten: { status: u.rechten && u.rechten.status === 'zelf-verklaard'
    ? 'zelf-verklaard' : 'niet-vastgelegd', gecontroleerd: false },
  rechtenUitleg: 'Een verklaring van de uploader is geen gecontroleerd rechtenbewijs.'
});
