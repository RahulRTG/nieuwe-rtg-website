/* De rechtenstap van Vrijheid. Leest uitsluitend aangeleverde bronnen en
   onderscheidt ontbrekend rooster, geen dienst, onbekend recht en te weinig
   saldo. Een oordeel schrijft geen aanvraag of afschrijving. */
'use strict';
const { CATEGORIEEN } = require('./categorieen');
const { afwezigheidVan } = require('./alternatief');
const AANVRAAGBAAR = Object.freeze(['STATUTORY_LEAVE', 'CONTRACTUAL_LEAVE', 'RTG_DAY', 'SCHEDULE_FLEXIBILITY', 'SPECIAL_LEAVE', 'UNPAID_LEAVE']);

function beoordeelRechten({ team, beleid, verzoek: v, saldi }) {
  const weigering = (stand, uitkomst, uitleg, code) => ({ stand, uitkomst, uitleg, code });
  if (!AANVRAAGBAAR.includes(v.categorie)) return weigering('BLOCKED', 'BLOCKED_BY_LAW_OR_POLICY',
    CATEGORIEEN[v.categorie] ? CATEGORIEEN[v.categorie].naam + ' wordt niet aangevraagd maar door RTG gepland of door een mens toegekend.' : 'Onbekende categorie.');
  const afwezigheid = afwezigheidVan(team, v);
  if (!afwezigheid && Array.isArray(team.roosterBekend) && !team.roosterBekend.some(d => d.persoon === v.persoon && d.datum === v.datum))
    return weigering('UNKNOWN', 'UNKNOWN', 'Uw rooster is voor ' + v.datum + ' niet bekend. Uw verzoek blijft open; er is nog geen vrije tijd bevestigd of saldo afgeschreven.', 'rooster-onbekend');
  if (!afwezigheid) return weigering('NIET_NODIG', 'DECLINED', 'U staat op ' + v.datum + ' niet (op dat tijdstip) ingeroosterd; er hoeft niets vrij te worden gemaakt en er wordt niets afgeschreven.', 'geen-dienst');
  const uren = (afwezigheid.tot - afwezigheid.van) / 60;
  if (v.categorie === 'RTG_DAY') {
    const r = beleid.waarde('rtgDag.perJaar');
    if (r.open) return weigering('BLOCKED', 'BLOCKED_BY_LAW_OR_POLICY', r.reden);
  }
  const teller = CATEGORIEEN[v.categorie].teller;
  if (teller) {
    const s = saldi && saldi[teller];
    if (!s || s.recht == null) return weigering('UNKNOWN', 'UNKNOWN', 'Het saldo voor ' + CATEGORIEEN[v.categorie].naam + ' is niet bekend.' + (s && s.reden ? ' ' + s.reden : ''));
    const nodig = teller === 'rtgDag' ? 1 : uren;
    if (s.over < nodig) return weigering('DECLINED', 'DECLINED', 'Er staat nog ' + s.over + ' over; nodig is ' + nodig + '.', 'saldo');
  }
  return { stand: 'OK', uitleg: CATEGORIEEN[v.categorie].naam + ' past binnen de rechten' +
    (teller ? '' : ' en wordt van geen saldo afgeschreven') + '.', afwezigheid, uren };
}
module.exports = { AANVRAAGBAAR, beoordeelRechten };
