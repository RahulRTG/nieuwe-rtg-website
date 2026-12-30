/* WIE ER MAG REAGEREN op een Salon-post: iedereen, alleen vrienden of niemand. De maker
   kiest dat (reacties.js). Een regel op een plek, want hij wordt gevraagd bij het plaatsen
   (/api/salon/reageer en /api/comment) en bij het tekenen van de app (kern/lid.js). */
'use strict';
module.exports = (zijnVrienden) => function magReageren(sess, p) {
  const stand = p.reactiesVan || 'iedereen';
  if (p.authorKey && p.authorKey === sess.key) return true;      // op je eigen post altijd
  if (stand === 'niemand') return false;
  if (stand === 'vrienden') return !!(p.authorKey && zijnVrienden && zijnVrienden(sess.key, p.authorKey));
  return true;
};
