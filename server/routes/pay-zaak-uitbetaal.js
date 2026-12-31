/* Domein "pay", de zaakkant: HET GELD DE ZAAK UIT. Uitbetalen, en de rekening waar het heen
   gaat. Afgesplitst van ./pay-zaak.js, dat gaat over innen en besteden; deze drie zijn van de
   manager, en van niemand anders. */
'use strict';
module.exports = (kern, { stuur }) => {
  const { app, supplierAuth, managerOnly, pay, notifySupplier } = kern;

  /* UITBETALEN IS GEEN WERKHANDELING MAAR EEN GELDHANDELING.

     Deze route stuurt het hele RTG Pay-saldo van de zaak naar de bank en roept
     daarvoor de echte betaaldienst aan. Hij stond op supplierAuth, en dat is
     ELKE ingelogde medewerker: de afwasser met een pincode kon het saldo van de
     zaak leegtrekken. Dat het geld naar de rekening van de zaak zelf gaat maakt
     het niet ongevaarlijk -- het is onomkeerbaar, het haalt geld uit de kas op
     een moment dat de eigenaar niet koos, en het is een prima manier om een
     zaak op een druk moment plat te leggen.

     Innen (pay/in) en het saldo bekijken (pay/overzicht) blijven voor iedereen:
     dat is het werk. Weghalen is van de manager. */
  app.post('/api/supplier/pay/uitbetaal', supplierAuth, async (req, res) => {
    if (!managerOnly(req, res)) return;
    stuur(res, await pay.partnerUitbetaal({ supplierCode: req.supplier.code, idem: req.body.idem }));
  });

  /* WAAR DAT GELD HEEN GAAT. Deze vraag werd nooit gesteld: de uitbetaling ging
     de rail op met een lege iban, en die reserveert dan in plaats van te
     versturen -- terwijl het saldo er al af was (kern/pay/zaakrekening.js).

     Van de manager, om dezelfde reden als uitbetalen zelf: wie de bestemming
     mag zetten, mag het saldo verleggen. Dat is dezelfde handeling, een stap
     eerder. */
  app.post('/api/supplier/pay/rekening', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const voor = (req.supplier.uitbetaal || {}).iban || null;
    const r = pay.zaakRekeningZet(req.supplier.code, req.body || {});
    // de wachttijd helpt alleen als iemand hoort dat de rekening is gewijzigd: alle managers
    if (r.ok && notifySupplier && voor && voor !== r.rekening.iban) notifySupplier(req.supplier.code, { icon: 'betalen',
      title: 'Uitbetaalrekening gewijzigd', body: req.actor.name + ' wijzigde de rekening van de zaak; die eindigt nu op ' + r.rekening.iban.slice(-4) +
        '. Klopt dit niet? Zet binnen 24 uur de juiste rekening terug.', alleenVoor: { staffId: null } });
    stuur(res, r);
  });
  app.post('/api/supplier/pay/rekening/stand', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const r = pay.zaakRekening(req.supplier.code);
    /* Alleen de laatste vier cijfers terug. Wie het scherm openzet hoeft het
       hele nummer niet te zien om te weten dat het goed staat. */
    stuur(res, { ok: true, ingesteld: !!r.iban, reden: r.reden || null,
      bruikbaarVanaf: r.bruikbaarVanaf || null,
      eind: r.iban ? String(r.iban).slice(-4) : null, naam: r.naam || null });
  });
};
