/* HET HUIDIGE WACHTWOORD BINNEN EEN SESSIE -- een plek voor elke deur die het
   vraagt (N13 en N43 van de V1-audit).

   DE FOUT: zeven deuren vragen iemand die al is ingelogd om zijn huidige
   wachtwoord, en alleen de herbevestiging (./herbevestiging.js) telde een fout
   antwoord. Bij wachtwoord wijzigen, de herstelkanalen, de tweede factor en de
   eigenaarsoverdracht kon wie een sessie had gestolen onbeperkt raden.

   DE REGEL: elke deur gaat door toets() en deelt DEZELFDE emmer per account.
   Een eigen emmer per deur gaf per deur opnieuw tien gokken; dat is de les van
   ./tweedestap-rem.js. Lopende pogingen tellen mee (./lopend.js), anders gaat
   een golf tegelijk langs de grens.

   DE EMMER IS NIET DIE VAN DE INLOG (./wachtwoordrem.js). Wie hier gokt heeft
   een sessie en geen wachtwoord; vulde hij de inlogemmer, dan vertraagde hij de
   echte houder bij de voordeur. Die houder kan de dief dus altijd voor zijn:
   opnieuw inloggen en de andere sessies sluiten vraagt deze emmer niet.

   TWEE UITKOMSTEN DIE GEEN GOK ZIJN en dus niet tellen: een leeg veld en een
   controle die zelf omviel (503). */
'use strict';
const lopend = require('./lopend');

const GRENS = 10;
const TE_VEEL = 'Te veel pogingen. Probeer het over een paar minuten opnieuw.';
const OMGEVALLEN = 'Het wachtwoord kon niet worden nagekeken; er is niets uitgevoerd. Probeer het zo opnieuw.';
const emmer = (u) => 'herbevestig:' + u.id;

function maakWachtwoordBevestiging({ accounts, tooManyTries, noteFailedTry, loginFails }) {
  /* { ok } | { verstuurd } (429 is al gestuurd) | { status, error } | { fout } */
  async function toets(req, res, u, wachtwoord) {
    if (typeof wachtwoord !== 'string' || !wachtwoord) return { fout: true, leeg: true };
    const k = emmer(u);
    if (tooManyTries && tooManyTries(res, k)) return { verstuurd: true };
    const geteld = loginFails && typeof loginFails.get === 'function' ? (loginFails.get(k) || {}).n || 0 : 0;
    if (geteld + lopend.aantal(k) >= GRENS) { res.status(429).json({ error: TE_VEEL }); return { verstuurd: true }; }
    lopend.neem(k);
    try {
      let goed;
      try {
        if (require('../../lib/verraad').sla('wachtwoordcontrole-faalt')) throw new Error('verraad: wachtwoordcontrole-faalt');
        goed = !!(u.password_hash && await accounts.verifyPassword(wachtwoord, u.password_hash));
      } catch (e) {
        return { status: 503, error: OMGEVALLEN };
      }
      if (goed) {
        if (loginFails && typeof loginFails.delete === 'function') loginFails.delete(k);
        return { ok: true };
      }
      // geteld per ACCOUNT en niet per adres: een dief raadt dit ene account, vanaf waar dan ook
      if (noteFailedTry) noteFailedTry(k, req.ip, GRENS);
      return { fout: true };
    } finally { lopend.geef(k); }
  }

  /* Voor een route: true als het wachtwoord klopt, anders is het antwoord
     verstuurd. `bijFout` laat een deur haar eigen spoor of melding houden. */
  async function eis(req, res, u, wachtwoord, { tekst, status, bijFout } = {}) {
    const r = await toets(req, res, u, wachtwoord);
    if (r.ok) return true;
    if (r.verstuurd) return false;
    if (r.fout && bijFout) bijFout();
    res.status(r.status || status || 403).json({ error: r.error || tekst || 'Het wachtwoord klopt niet.' });
    return false;
  }
  return { toets, eis };
}

/* Het ene exemplaar van dit huis hangt sinds de montage (opzet/kernlaag6b.js) aan de
   accounts, zodat een domein de ruwe teller niet hoeft te zien
   (../../opzet/domeingrens.js). Zonder montage bouwt een aanroeper er zelf een. */
const wachtwoordBevestigingVan = (kern) => kern.accounts.wachtwoordBevestiging || maakWachtwoordBevestiging(kern);

module.exports = { maakWachtwoordBevestiging, wachtwoordBevestigingVan };
