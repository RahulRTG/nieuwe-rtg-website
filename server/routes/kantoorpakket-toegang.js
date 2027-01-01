'use strict';
// Gedeelde Office-deuren; actuele identiteit en toegang blijven bij de domeinbron.
const envelop = require('../opzet/envelop');
const { bindContext } = require('../kern/consent');
module.exports = ({ rtf, werkplek, boardroomWie }) => {
  function rtfPoort(req, res, next) {
    const sess = rtf && rtf.verifieerProfiel(req.body.code, req.body.token);
    if (!sess) return res.status(403).json({ error: 'Log opnieuw in bij je gezin.' });
    const code = String(req.body.code || '').toUpperCase();
    req.drive = { key: 'rtf:' + code + ':' + sess.handle, kring: 'rtfgezin:' + code, gast: !!sess.gast };
    require('../foundation/profiel-authority')({ req, rtf, sess, grens: s => s && s.handle
      ? JSON.stringify([s.handle, s.p?.id, s.p?.rol, s.authenticatie, !!s.gast]) : null });
    /* Een oppas of familielid leest mee maar bewerkt niet; dat verschil zit in
       de rol en niet in de identiteit -- hij is wel degelijk bekend. */
    envelop.zet(req, { soort: 'gezinslid', id: req.drive.key, rol: sess.gast ? 'gast' : 'gezinslid',
      identiteit: 'bewezen', tenantSoort: 'gezin', tenantId: code });
    next();
  }
  const huisDrive = req => {
    const identiteit = typeof boardroomWie?.bindGezag === 'function' ? boardroomWie.bindGezag(req) : null;
    const { key, baas } = identiteit || {};
    const code = String((req.body || {}).bedrijf || '').toLowerCase();
    if (!werkplek.kent(code)) return { fout: { status: 404, error: 'Dit bedrijf kennen we niet.' } };
    if (!werkplek.magIn(code, key, baas)) return { fout: { status: 403, error: 'Deze werkplek is niet van u. Vraag de eigenaar om toegang tot dit bedrijf.' } };
    // de kring is het huis zelf: collega's van hetzelfde bedrijf delen de map
    return { key: code + ':kantoor', kring: 'werkplek:' + code, identiteit };
  };
  // voluit, zelfde reden (scripts/check.js regel 45)
  /* Ook hier de deur als middleware: welke werkplek dit is, en of u erin
     mag, hoort zichtbaar bij de route te staan (scripts/check.js regel 28). */
  function huisPoort(req, res, next) {
    const s = huisDrive(req);
    if (s.fout) return res.status(s.fout.status).json({ error: s.fout.error });
    const identiteit = s.identiteit;
    req.drive = { key: s.key, kring: s.kring };
    const controle = bindContext({ authority: identiteit?.authority });
    const { key, baas } = identiteit || {}, bedrijf = req.body?.bedrijf;
    const bind = werkplek.bindToegang, eerder = req.aiAuthority;
    const ververs = typeof bind === 'function' ? bind(String(bedrijf || '').toLowerCase(), key, baas) : null;
    const vorige = eerder === undefined ? null : bindContext({ authority: eerder });
    let dicht = false;
    const authority = () => {
      try { dicht = dicht || req.aiAuthority !== authority || req.body?.bedrijf !== bedrijf ||
        werkplek.bindToegang !== bind || !controle() || (vorige && !vorige()); }
      catch (_) { dicht = true; }
      return !dicht;
    };
    authority.ververs = async () => {
      if (!authority() || typeof ververs !== 'function') return false;
      try { const geldig = await controle.actueel() && (!vorige || await vorige.actueel()) &&
        await ververs() === true;
        dicht = dicht || !geldig; }
      catch (_) { dicht = true; }
      return authority();
    };
    req.aiAuthority = authority;
    envelop.zet(req, { soort: 'werkplek', id: s.key || null, identiteit: s.key ? 'bewezen' : 'anoniem',
      tenantSoort: 'werkplek', tenantId: s.kring || null });
    next();
  }
  return { rtfPoort, huisPoort };
};
