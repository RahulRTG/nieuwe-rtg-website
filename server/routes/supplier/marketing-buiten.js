/* Domein "supplier" (deelmodule van ./marketing.js): OUTREACH EN RESEARCH
   (MARKETING.md par. 6.1, 6.3 en 6.6a). De deuren staan in ./marketing.js;
   hier staan de handlers en de uitgang `aanvragen`.

   Outreach blijft binnen RTG en inkomend: de Opener Writer reageert alleen op
   Mall-vragen die leden zelf stelden. De uitgang kijkt bij goedkeuren opnieuw
   of de aanvraag nog open staat, de zaak nog niet reageerde en het lid nog hetzelfde
   vraagt; zo niet, dan krijgt het voorstel de nieuwe vraag en wacht het weer
   (kern/marketing/balie-vraag.js). Research leest alleen: marktcijfers als aantallen,
   en briefs uit de eigen gegevens. */
'use strict';
const tijdzone = require('../../kern/tijdzone');
const nogWaar = require('../../kern/marketing/nogwaar');

module.exports = (kern, marketing, uitgangen) => {
  const { managerOnly } = kern;
  const zk = () => kern.zaakKanalen;
  const outreach = require('../../kern/marketing/outreach')({ dossier: marketing.dossier, balie: marketing.balie,
    bron: { aanvragen: (c) => zk().aanvragen(c) } });
  const research = require('../../kern/marketing/research')({ pipeline: marketing.pipeline,
    bron: { markt: (c) => zk().markt(c), klussen: (c, nu) => zk().klussen(c, nu),
      zone: (c) => tijdzone.zaakZoneOfHuis(kern.findSupplier(c)) } });

  uitgangen.aanvragen = async (code, v, aanroep) => {
    const nog = zk().aanvragen(code).find((a) => a.id === (v.aanvraag || {}).id && a.status === 'open' && !a.eigen), nu = nog && outreach.vraagVan(code, nog);
    const anders = nu && nogWaar.aanvraag(nu, v, nog);
    if (anders) return { error: anders, nieuweVraag: nu };
    if (v.concept.length > outreach.MAX_TEKST) return { error: 'een reactie in de Mall is hooguit ' + outreach.MAX_TEKST + ' tekens; maak hem korter' };
    const r = await zk().aanvraagReageer(code, (v.aanvraag || {}).id, v.concept, aanroep && aanroep.actueel);
    return r.error ? { error: r.error } : { ok: true, uitkomst: 'als reactie bij de aanvraag gezet; het lid kiest zelf' };
  };

  /* De Call Tracker (kern/marketing/campagnes.js): een campagnelink wijst naar
     de plek in de app waar een lid bij deze zaak boekt -- de Foodcourt voor een
     tafel, anders de Mall voor diensten. Zonder zo'n plek is er geen link. */
  const campagnes = require('../../kern/marketing/campagnes')({ db: kern.db, save: kern.save });
  const waarVoor = (code) => {
    const s = kern.findSupplier(code), caps = s ? kern.db.capsVan(s) : [];
    if (caps.includes('reservations') && Array.isArray(s.tables) && s.tables.length) return 'foodcourt';
    return caps.includes('services') ? 'mall' : null;
  };
  const stuur = (res, r) => (r && typeof r.then === 'function') ? r.then((x) => stuur(res, x), () => res.status(500).json({ error: 'De Opener Writer kon niet schrijven.' }))
    : (r && r.error ? res.status(r.status || 400).json(r) : res.json(r));
  /* De Opener Writer krijgt het lokale model na zijn opzet (kern/marketing/proza.js). */
  const openers = marketing.metModel(outreach.openers);
  return {
    openers: (req, res) => { if (managerOnly(req, res)) stuur(res, openers(req.supplier.code)); },
    markt: (req, res) => { if (managerOnly(req, res)) stuur(res, research.markt(req.supplier.code)); },
    briefs: (req, res) => { if (managerOnly(req, res)) stuur(res, research.briefs(req.supplier.code)); },
    // de Email Analyst: kliks per mail, nooit wie (kern/marketing/kliks.js)
    mailkliks: (req, res) => { if (managerOnly(req, res)) stuur(res, zk().mailKliks(req.supplier.code)); },
    campagnes: (req, res) => { if (managerOnly(req, res)) stuur(res, { ...campagnes.campagneLijst(req.supplier.code), waar: waarVoor(req.supplier.code) }); },
    campagneMaak: (req, res) => {
      if (managerOnly(req, res)) stuur(res, campagnes.campagneMaak(req.supplier.code, (req.body || {}).naam, waarVoor(req.supplier.code), req.actor && req.actor.name));
    }
  };
};
