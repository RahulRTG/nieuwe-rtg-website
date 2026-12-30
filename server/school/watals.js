/* School (deelmodule): "wat als" voor directie en bestuur. De regels staan in
   ./watals-regels.js; hier alleen wie het mag vragen en wat er wordt gevraagd.
   Er wordt niets bewaard: een vraag aan het bord laat geen spoor achter. */
'use strict';
const R = require('./watals-regels');
const LET = 'Dit is rekenwerk met wat uw school heeft ingevuld, geen voorspelling. Er is niets gewijzigd.';

module.exports = (sctx) => {
  const { router, K } = sctx;
  const getal = (v, min, max) => { const n = Number(String(v == null ? '' : v).trim().replace(',', '.')); return v !== '' && v != null && Number.isFinite(n) && n >= min && n <= max ? n : null; };

  router.post('/school/watals', (req, res) => {
    // de rollen komen pas na de directie op het bord, dus we vragen ze hier op
    const { poort, rollenVan } = sctx, g = poort(req, res, 'bestuur'); if (!g) return;
    const b = req.body, fout = (error) => res.status(400).json({ error });
    const klassen = Object.values(K()).filter(k => k.schoolCode === g.sch.code).sort((x, y) => String(x.naam).localeCompare(String(y.naam), 'nl', { numeric: true }));
    const docenten = Object.values(g.sch.personeel || {}).filter(p => p.status === 'actief' && rollenVan(p).includes('leraar'))
      .map(p => ({ id: p.id, naam: p.naam })).sort((x, y) => x.naam.localeCompare(y.naam, 'nl'));
    const lokalen = R.lokalenVan(klassen), budgetten = Object.values(g.sch.budgetten || {});
    const klaar = (uitkomst, ontbreekt) => res.json({ ok: true, soort: b.soort, uitkomst, ontbreekt: ontbreekt.filter(Boolean), let: LET });
    const roosterGat = () => { const z = R.zonderRooster(klassen); return z.length ? 'Geen bruikbaar rooster voor: ' + z.join(', ') + '. Die klassen tellen niet mee in de lesuren.' : null; };

    if (b.soort == null) return res.json({ ok: true, klassen: klassen.length, docenten, lokalen, budgetten: budgetten.length });
    if (b.soort === 'leerlingen') {
      const procent = getal(b.procent, -100, 200), vol = b.maxPerKlas === '' || b.maxPerKlas == null, geenUren = b.urenPerDocent === '' || b.urenPerDocent == null;
      const maxPerKlas = getal(b.maxPerKlas, 1, 200), urenPerDocent = getal(b.urenPerDocent, 1, 60);
      if (procent === null) return fout('Vul in met hoeveel procent het aantal leerlingen verandert, van -100 tot 200.');
      if (!vol && !maxPerKlas) return fout('De grootste klas is een getal van 1 tot 200.');
      if (!geenUren && !urenPerDocent) return fout('Lesuren per docent per week is een getal van 1 tot 60.');
      if (!klassen.length) return res.status(409).json({ error: 'Er zijn nog geen klassen om mee te rekenen.' });
      const geteld = klassen.reduce((n, k) => n + (k.leerlingen || []).length, 0);
      const ingeschreven = Object.values(sctx.leerlingLijst(g.sch)).filter(l => l.status === 'ingeschreven').length;
      if (!geteld) return res.status(409).json({ error: 'Er zijn nog geen leerlingen aan een klas gekoppeld.' });
      return klaar(R.leerlingen(klassen, { procent, maxPerKlas, urenPerDocent }), [roosterGat(),
        geteld === ingeschreven ? null : 'Geteld zijn de ' + geteld + ' leerlingen die aan een klas zijn gekoppeld. In de administratie staan er ' + ingeschreven + ' ingeschreven.',
        maxPerKlas ? null : 'Zonder grootste klas is niet te zeggen of er klassen bij moeten.',
        maxPerKlas && !urenPerDocent ? 'Zonder lesuren per docent is niet te zeggen hoeveel docenten dat vraagt.' : null,
        'Elke klas groeit of krimpt hier evenveel. In het echt verschilt dat.']);
    }
    if (b.soort === 'uitval') {
      const weg = (Array.isArray(b.docenten) ? b.docenten : []).map(String).filter(id => docenten.some(d => d.id === id));
      if (!weg.length) return fout('Kies een of meer docenten.');
      return klaar(R.uitval(klassen, docenten, weg), [roosterGat(),
        'Het rooster zegt alleen wie dat uur geen eigen klas heeft. Of iemand bevoegd en beschikbaar is, ook bij verlof of ziekte, beoordeelt de school.']);
    }
    if (b.soort === 'lokaal') {
      const dicht = (Array.isArray(b.lokalen) ? b.lokalen : []).map(String).filter(n => lokalen.includes(n));
      if (!dicht.length) return fout('Kies een of meer lokalen.');
      const uit = R.lokaalDicht(klassen, dicht);
      return klaar(uit, [roosterGat(), uit.zonderLokaal ? uit.zonderLokaal + ' lessen hebben geen lokaal in het rooster en tellen niet mee.' : null,
        'Alleen lokalen die in een rooster staan zijn bekend. Of een lokaal groot genoeg of geschikt is, beoordeelt de school.']);
    }
    if (b.soort === 'budget') {
      const procent = getal(b.procent, -100, 200);
      if (procent === null) return fout('Vul in met hoeveel procent het budget verandert, van -100 tot 200.');
      if (!budgetten.length) return res.status(409).json({ error: 'Er staan nog geen budgetten. Voeg ze toe bij Geld.' });
      return klaar(R.budget(budgetten, procent), ['Alleen budgetten die in RTG School staan tellen mee.']);
    }
    return fout('Kies wat er verandert: leerlingen, uitval, lokaal of budget.');
  });
};
