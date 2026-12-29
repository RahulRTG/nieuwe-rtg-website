/* Domein "supplier" (deelmodule): financien van de zaak (dagcijfers, export en de
   AI-boekhouder). Draait op de gedeelde kern. */
module.exports = (kern) => {
  const { LANDEN, anthropic, app, cannedBoekhouder, financeVoor, factuur, boekhoudkennis, supplierAuth } = kern;
  /* De commissie van de maand hoort bij de cijfers: ze gaat van het resultaat af.
     Zonder aanvaarde verkoopafspraak is er geen regel en staat er ook geen nul. */
  const euroVan = c => (c == null ? '' : c / 100);
  const cijfers = zaak => ({ ...financeVoor(zaak),
    commissie: kern.zaakAbonnement.verkoopafspraak.afspraakVan(zaak.code) ? kern.zaakAbonnement.verkoopcommissie.commissieMaand(zaak.code) : null });
  const { isAiVrij } = require('../../lib/ai-vrij');

app.post('/api/supplier/finance', supplierAuth, (req, res) => {
  if (!req.actor.manager) return res.status(403).json({ error: 'Alleen voor management.' });
  {
    const f = cijfers(req.supplier); // de regels per verkoop horen bij /api/supplier/verkoopafspraak
    res.json({ ...f, commissie: f.commissie && { ...f.commissie, rijen: undefined } });
  }
});

/* Boekhouding exporteren: als PDF-overzicht of als CSV voor de eigen boekhouder.
   Zelf gebouwd, geen externe pakketten. */
app.post('/api/supplier/finance/export', supplierAuth, (req, res) => {
  if (!req.actor.manager) return res.status(403).json({ error: 'Alleen voor management.' });
  const f = cijfers(req.supplier), com = f.commissie;
  const naam = req.supplier.name || 'Zaak';
  const omzetMaand = (f.btw || []).reduce((s, r) => s + (r.omzet || 0), 0);
  const loon = (f.personeel && f.personeel.totaal) || 0;
  const nettoOver = Math.round((omzetMaand - (f.btwTotaal || 0) - loon - (com ? com.commissieCenten / 100 : 0)) * 100) / 100;
  if (req.body.formaat === 'csv') {
    const rijen = [['RTG boekhoudoverzicht', naam, f.maand]];
    rijen.push([]);
    rijen.push(['Btw per genre', 'omzet', 'grondslag', 'tarief %', 'btw']);
    for (const r of (f.btw || [])) rijen.push([r.label, r.omzet, r.grondslag, r.tarief, r.btw]);
    rijen.push(['Af te dragen btw', '', '', '', f.btwTotaal]);
    rijen.push([]);
    rijen.push(['Personeel', 'uren', f.personeel.uren, 'totaal', f.personeel.totaal]);
    rijen.push(['Cadeaukaarten', 'verkocht', f.giftcards.verkocht, 'openstaand', f.giftcards.open]);
    if (com) {
      rijen.push([], ['RTG-commissie per verkoop', 'verkocht', 'zonder btw', 'percentage', 'commissie', 'btw', 'teruggegeven', 'stand']);
      for (const r of com.rijen) rijen.push([r.soort === 'reis' ? 'Reis (eigen deel) ' + r.ref : r.ref, ...[r.verkoopCenten, r.grondslagCenten].map(euroVan), r.pct ?? '', ...[r.commissieCenten, r.btwCenten, r.terugCenten].map(euroVan), r.status]);
      rijen.push(['RTG-commissie deze maand', '', '', '', euroVan(com.commissieCenten), euroVan(com.btwCenten)]);
    }
    rijen.push([]);
    rijen.push(['Omzet deze maand', omzetMaand]);
    rijen.push(['Blijft over (indicatie)', nettoOver]);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="RTG-boekhouding-' + f.maand + '.csv"');
    return res.send(factuur.csv(rijen));
  }
  const rijen = [];
  rijen.push({ label: 'Omzet deze maand', waarde: factuur.euroTekst(omzetMaand) });
  rijen.push({ label: 'RTG-commissie (zonder btw)', waarde: com ? factuur.euroTekst(com.commissieCenten / 100) : 'Geen verkoopafspraak' });
  for (const r of (f.btw || [])) rijen.push({ label: 'Btw ' + r.label + ' (' + r.tarief + '%)', waarde: factuur.euroTekst(r.btw) });
  rijen.push({ label: 'Af te dragen btw', waarde: factuur.euroTekst(f.btwTotaal || 0), bold: true, streep: true });
  rijen.push({ label: 'Loonkosten (' + f.personeel.uren + ' uur)', waarde: factuur.euroTekst(loon) });
  rijen.push({ label: 'Cadeaukaarten openstaand', waarde: factuur.euroTekst(f.giftcards.open) });
  rijen.push({ label: 'Blijft over (indicatie)', waarde: factuur.euroTekst(nettoOver), bold: true, streep: true });
  const pdf = factuur.overzichtPdf(
    { titel: 'Boekhoudoverzicht ' + f.maand, periode: f.landNaam || '', opnaam: naam },
    rijen);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="RTG-boekhouding-' + f.maand + '.pdf"');
  res.send(pdf);
});

app.post('/api/supplier/accountant', supplierAuth, async (req, res) => {
  if (!req.actor.manager) return res.status(403).json({ error: 'Alleen voor management.' });
  const vraag = String(req.body.question || '').trim().slice(0, 400);
  if (!vraag) return res.status(400).json({ error: 'Stel een vraag.' });
  const fin = cijfers(req.supplier);
  const L = LANDEN[fin.land];
  const profiel = boekhoudkennis.genreProfiel(req.supplier.type);
  let answer = null;
  if (anthropic && !isAiVrij()) {
    try {
      const msg = await anthropic.messages.create({
        model: 'claude-sonnet-5', max_tokens: 550,
        system: require('../../kern/rahul').RAHUL_LEAD + 'je bent de AI-boekhouder van RTG voor ' + req.supplier.name + ' in ' + L.naam + '. Je kent de branche door en door en helpt de ondernemer concreet, met de eigen cijfers erbij. ' +
          boekhoudkennis.systeemContext(req.supplier, fin, L.naam) + ' ' +
          'Fiscale regels: ' + fin.regels.join(' ') + ' Zakelijke aftrek: ' + Object.values(L.zakelijk).join(' ') + ' ' +
          'Antwoord in het Nederlands, maximaal 150 woorden, praktisch en concreet, met een getal of percentage waar het kan, en waar passend een concrete volgende stap. Sluit af met deze zin: ' + require('../../kern/fiscaal/zekerheid').zin('boekhouding.advies'),
        messages: [{ role: 'user', content: vraag }]
      });
      answer = msg.content[0].text;
    } catch (err) { answer = null; }
  }
  const ai = !!answer;
  if (!answer) answer = cannedBoekhouder(vraag, fin, L);
  res.json({ answer, land: fin.land, genre: profiel.label, ai, bron: ai ? 'model' : 'boekhoudregels' });
});

/* Proactieve adviezen: de AI-boekhouder stuurt de ondernemer bij op de eigen
   maandcijfers, branchegericht. Deterministisch (werkt zonder AI-sleutel); met
   een sleutel voegen we een korte, persoonlijke inleiding toe. */
app.post('/api/supplier/accountant/adviezen', supplierAuth, async (req, res) => {
  if (!req.actor.manager) return res.status(403).json({ error: 'Alleen voor management.' });
  const fin = cijfers(req.supplier);
  const out = boekhoudkennis.adviezen(req.supplier, fin);
  let intro = null;
  if (anthropic && !isAiVrij()) {
    try {
      const msg = await anthropic.messages.create({
        model: 'claude-sonnet-5', max_tokens: 160,
        system: 'Je bent de AI-boekhouder van RTG voor ' + req.supplier.name + ' (' + out.genre + '). Schrijf een korte, warme inleiding (maximaal 40 woorden) die de maand samenvat en de toon zet voor de adviezen hieronder. Nederlands, concreet, geen disclaimer.',
        messages: [{ role: 'user', content: 'Cijfers: omzet € ' + out.omzet + ', btw € ' + out.btw + ', loon € ' + out.loon + ', blijft over € ' + out.netto + '. Vat kort samen.' }]
      });
      intro = msg.content[0].text;
    } catch (err) { intro = null; }
  }
  res.json({ genre: out.genre, intro, adviezen: out.adviezen, cijfers: { omzet: out.omzet, btw: out.btw, loon: out.loon, netto: out.netto }, ai: !!intro,
    bron: intro ? 'boekhoudregels-met-modelintro' : 'boekhoudregels' });
});

/* De branchevragen die de AI-boekhouder voorstelt: genre-specifiek, zodat de
   ondernemer meteen ziet wat hij kan vragen. */
app.post('/api/supplier/accountant/vragen', supplierAuth, (req, res) => {
  const profiel = boekhoudkennis.genreProfiel(req.supplier.type);
  res.json({ genre: profiel.label, vragen: profiel.vragen });
});
};
