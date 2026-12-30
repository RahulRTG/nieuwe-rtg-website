/* Kantoren: WIE HET RISICO NAM, TEKENT NIET OOK.

   Het besluit weigert dat al (kern/commercie/risicouitzondering.js), maar pas bij
   het tekenen, en dan staat het voornemen voorgoed op AFGEWEZEN: een vergissing
   van een collega hield het geld van het lid vast. Deze controle komt ervoor. */
'use strict';
module.exports = (v, mens) => (v && v.risicogoedkeuring && v.risicogoedkeuring.door === mens
  ? { status: 403, error: 'U keurde het risico van deze handeling goed. Een andere collega zet de laatste handtekening.' } : null);
