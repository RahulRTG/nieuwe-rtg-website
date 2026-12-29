/* Een recept verwijst naar bestaande domeiningangen. Het verleent geen recht
   en bezit geen klant-, aanvraag-, offerte- of boekingsadministratie. */
'use strict';
const vakman = Object.freeze({ id: 'vakman', versie: 1, naam: 'Vakman', genre: 'bouw',
  eigenaar: 'webplatform', bronEigenaren: ['webmaker', 'mall.aanvragen', 'vakwerk', 'boekingen'],
  publiceren: '/api/supplier/site/publiceer', aanvraag: '/api/mall/aanvraag',
  offerte: '/api/supplier/vak/offerte/antwoord', akkoord: '/api/vak/offerte/akkoord',
  annuleren: '/api/annuleer', automatischPubliceren: false, automatischBoeken: false });
const voorZaak = s => s?.type === vakman.genre ? [vakman] : [];
function pasToe(s, id, ontwerp) {
  if (!voorZaak(s).some(r => r.id === id)) return { status: 400, error: 'Dit recept is niet beschikbaar voor uw zaak.' };
  ontwerp.blokken.splice(-1, 0, { id: 'vakman-aanvraag', type: 'knop', tekst: 'Bespreek uw klus',
    href: '/apps/mijnmall.html?recept=vakman&zaak=' + encodeURIComponent(s.code) + '#meer' });
  return { ok: true, ontwerp };
}
module.exports = { voorZaak, pasToe, vakman };
