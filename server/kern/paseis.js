/* WIE MAG EEN ZAAK AANMELDEN. Eén antwoord, want twee deuren stellen dezelfde vraag:
   het formulier Partner worden (routes/member/partneraanmelding.js) en het vinkje in
   de onboarding (kern/onboarding/meebouwen.js).

   Ieder lid met een eigen account (PRIJZEN.md par. 9): een pas is een
   lidmaatschapsniveau en geen vergunning om te ondernemen. Welk abonnement de zaak
   krijgt, zegt `zaaktrede` in kern/commercie/capaciteiten.js: een zakelijke pas neemt
   haar trede mee, ieder ander begint op de gratis zakelijke basis.

   Een sessie zonder account is geen persoon. Na goedkeuring wordt dit account de eerste
   manager van de zaak, dus daar moet iemand achter staan. De demo-passen hebben geen
   account; daarvan telt alleen de zakelijke. */
'use strict';
const caps = require('./commercie/capaciteiten');

const magZaakAanmelden = sess => !!(sess && (sess.account || caps.mag(sess.tier, 'can_be_partner')));

// dezelfde zin op beide deuren, zodat een lid niet twee verhalen hoort
const PAS_FOUT = 'Een bedrijf meldt u aan als lid: log in met uw eigen RTG-account. Een gratis account is genoeg.';

module.exports = { magZaakAanmelden, PAS_FOUT };
