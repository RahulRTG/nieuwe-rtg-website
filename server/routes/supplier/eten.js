/* RTG Eten aan de partnerkant. Een operationeel werkblad boven dezelfde
   horecarekeningen die de gast, kassa en keuken al gebruiken. */
'use strict';
const { eigenVeld } = require('../../kern/util');

module.exports = (kern) => {
  const { app, supplierAuth, save, schoon, sseToSupplier, logActivity } = kern;
  const horeca = require('../../kern/horeca')(kern);
  const beeld = require('../../kern/eten/orderbeeld');
  const partnerwerk = require('../../kern/eten/partnerwerk')({
    ordersVanZaak: kern.transactiesZaak.ordersVanZaak, schoon
  }, horeca);

  const doos = code => horeca.H(code);
  /* De leesbroer van doos(). H() zet de horecadoos van een zaak neer zodra
     iemand ernaar vraagt -- ook als het antwoord daarna een 404 is, en dan zegt
     de statuscode dat er niets gebeurde terwijl er in de opslag wel iets bij
     kwam. Bestaat de doos wel, dan geeft Hlees hem ECHT terug: wat hieronder in
     de rekening verandert landt gewoon. Zie kern/horeca.js bij Hlees. */
  const leesdoos = code => horeca.Hlees(code);

  require('./eten-lus')(kern, { horeca, beeld });

  app.post('/api/supplier/eten/werkblad', supplierAuth, async (req, res) => {
    await kern.rtgEten.lus.loopNa(req.supplier.code, Object.values(leesdoos(req.supplier.code).rekeningen || {}));
    res.json(partnerwerk.werkbladVan(req.supplier, req.body || {}, req.actor));
  });

  require('./eten-instellingen')(kern, { doos, partnerwerk });

  function rekeningVan(req, res) {
    const r = eigenVeld(leesdoos(req.supplier.code).rekeningen, (req.body || {}).rekeningId);
    if (!r || r.nietVerstuurd || !beeld.OPEN_KANALEN.includes(r.kanaal)) { res.status(404).json({ error:'Deze RTG Eten-order is niet gevonden.' }); return null; }
    return r;
  }
  function audit(rek, req, wat, van, naar) {
    rek.audit = Array.isArray(rek.audit) ? rek.audit : [];
    rek.audit.push({ at:horeca.nu(), actor:req.actor.name, bron:'partner-eten', apparaat:null, wat, van, naar, reden:null });
    rek.audit = rek.audit.slice(-400);
  }

  app.post('/api/supplier/eten/status', supplierAuth, async (req, res) => {
    const rek = rekeningVan(req, res); if (!rek) return;
    const naar = String((req.body || {}).status || '');
    const toegestaan = ['geaccepteerd','in-bereiding','klaar','overgedragen','onderweg','geleverd'];
    if (!toegestaan.includes(naar)) return res.status(400).json({ error:'Onbekende RTG Eten-status.' });
    if (rek.stopt || !['open','betaald'].includes(rek.status)) return res.status(409).json({ error:'Deze bestelling gaat niet meer door.' });
    const regels = (rek.regels || []).filter(r => !r.bezorgkosten);
    const voor = beeld.projecteerRekening({ zaakcode:req.supplier.code, zaak:req.supplier,
      rekening:rek, horecaDoos:doos(req.supplier.code) });
    if (naar === 'geaccepteerd') {
      if (regels.some(r => r.bevestiging === 'wacht')) return res.status(409).json({ error:'Deze bestelling vraagt eerst de persoonlijke allergie- of beleidscontrole.' });
      if (rek.betaalVoorkeur === 'online' && voor.statussen.betaling !== 'betaald')
        return res.status(409).json({ error:'Wacht op de definitieve betaalbevestiging voordat de keuken start.' });
      rek.geaccepteerdAt = rek.geaccepteerdAt || horeca.nu();
    }
    if (naar === 'in-bereiding') {
      if (voor.statussen.acceptatie !== 'geaccepteerd') return res.status(409).json({ error:'Accepteer de bestelling eerst.' });
      for (const r of regels) {
      if (!r.vrijAt) r.vrijAt = horeca.nu();
      if (r.stand === 'besteld') { r.stand = 'gestart'; r.startAt = r.startAt || horeca.nu(); }
      }
    }
    if (naar === 'klaar') {
      if (voor.statussen.productie !== 'in-bereiding' && voor.statussen.productie !== 'bijna-klaar')
        return res.status(409).json({ error:'Start de bereiding eerst.' });
      for (const r of regels) if (r.stand !== 'uitgegeven') { r.stand = 'klaar'; r.klaarAt = r.klaarAt || horeca.nu(); }
    }
    /* EERST DE DRIE UITGIFTESTANDEN KEUREN, DAN PAS DE LA NEERZETTEN. Dit stond
       andersom: `rek.fulfillment` werd aangemaakt voordat er iets was gekeurd,
       en alle drie de controles hieronder eindigen op een 409 -- dan zei de
       statuscode dat er niets gebeurde terwijl er op de rekening een verse la
       stond. Kijken kan uit een lege vorm: een rekening zonder la heeft geen
       uitgiftestand, en dat is precies wat deze controles vragen. */
    const uitgifte = rek.fulfillment || {};
    if (naar === 'overgedragen' && (!regels.length || !regels.every(r => ['klaar','uitgegeven'].includes(r.stand))))
      return res.status(409).json({ error:'Markeer eerst alle gerechten als klaar.' });
    if (naar === 'overgedragen' && ['onderweg', 'geleverd'].includes(uitgifte.status))
      return res.status(409).json({ error:'Deze bestelling is al ' + uitgifte.status + '.' });
    if (naar === 'onderweg') {
      if (rek.kanaal !== 'bezorging') return res.status(409).json({ error:'Een afhaalbestelling gaat niet onderweg.' });
      if (uitgifte.status !== 'overgedragen') return res.status(409).json({ error:'Controleer eerst verpakking en overdracht.' });
    }
    if (naar === 'geleverd') {
      if (rek.kanaal === 'afhaal') return res.status(409).json({ error:'Een afhaalbestelling rond je af met overdragen.' });
      if (rek.kanaal === 'bezorging' && uitgifte.status !== 'onderweg') return res.status(409).json({ error:'De bestelling moet eerst onderweg zijn.' });
    }
    /* Op rekening van een bedrijf: eerst de factuur, dan pas de stand (kern/eten/zakelijk.js). */
    if (naar === 'geleverd' || (naar === 'overgedragen' && rek.kanaal === 'afhaal')) {
      const f = await kern.rtgEten.lus.zakelijk.rondAf(rek);
      if (f.error) return res.status(f.status).json({ error:f.error });
    }
    rek.fulfillment = rek.fulfillment || {};
    if (naar === 'overgedragen') {
      for (const r of regels) { r.stand = 'uitgegeven'; r.uitAt = r.uitAt || horeca.nu(); }
      rek.fulfillment.status = rek.kanaal === 'afhaal' ? 'opgehaald' : 'overgedragen';
      rek.fulfillment.overgedragenAt = horeca.nu();
      if (rek.afhaal) rek.afhaal.stand = 'opgehaald';
      if (rek.bezorg) rek.bezorg.stand = 'overgedragen';
    }
    if (naar === 'onderweg') {
      rek.fulfillment.status = 'onderweg'; rek.fulfillment.onderwegAt = horeca.nu(); rek.bezorg.stand = 'onderweg';
    }
    if (naar === 'geleverd') {
      rek.fulfillment.status = rek.kanaal === 'afhaal' ? 'opgehaald' : 'geleverd';
      rek.fulfillment.geleverdAt = horeca.nu();
      /* Het bezorgpunt verdwijnt bij levering (NAVIGATIE.md N20): de coordinaat
         was er voor de rit, en na de rit is hij een stukje bewegingsspoor van
         de gast. Het adres als tekst blijft bij de bestelling. */
      if (rek.bezorg) { rek.bezorg.stand = 'geleverd'; rek.bezorg.lat = null; rek.bezorg.lng = null; }
    }
    delete rek.wachtOpZaak;
    audit(rek, req, 'status', null, naar);
    await kern.rtgEten.lus.standGewijzigd(req.supplier.code, rek, naar); // de gast hoort elke stap een keer
    save();
    logActivity(req.supplier.code, req.actor, 'zette RTG Eten-order ' + rek.id + ' op ' + naar);
    if (sseToSupplier) sseToSupplier(req.supplier.code, 'sync', { scope:'eten' });
    const o = beeld.projecteerRekening({ zaakcode:req.supplier.code, zaak:req.supplier,
      rekening:rek, horecaDoos:doos(req.supplier.code) });
    res.json({ ok:true, order:beeld.zonderIntern(o) });
  });
};
