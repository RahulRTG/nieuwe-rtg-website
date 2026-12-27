/* RTG Werk OS (deellaag): DE ZAAK LEEST MEE -- of de support-, verkoop- en
   leverafdeling van de zaak die aan deze werkruimte hangt haar open tickets,
   offertes en lopende projecten ziet (MARKETING.md par. 6.2, 6.4 en 6.6).

   WAAROM DIT EEN EIGEN KEUZE IS EN NIET VOLGT UIT DE KOPPELING. Een werkruimte
   aan een entiteit hangen deed een ding: tekenlimieten uit de concerngraaf laten
   meetellen (./tekengrens.js). Zo staat het op de knop en in het antwoord. Wie
   dat deed, heeft niet gezegd dat de beheerders van zijn zaak de vragen van
   klanten en de lopende offertes mogen lezen -- en wie achter de marketingbalie
   zit, hoeft geen lid van de werkruimte te zijn.

   AANZETTEN doet wie ervoor instaat: het lid dat zelf eigenaar is van de
   gekoppelde entiteit, het recht `werkruimte` heeft en beheerder van de zaak is.
   Niet het beheer-token, want dat heeft geen gezicht.
   UITZETTEN mag iedereen met het recht `werkruimte`. Het zijn de gegevens van de
   werkruimte, en zij moet altijd kunnen stoppen met delen -- ook als de eigenaar
   van de entiteit er niet meer werkt.

   Deze laag ZET en VERTELT de keuze. Of er op dit moment werkelijk gelezen mag
   worden, beslist ./zaakketen.js, bij elke lezing opnieuw. */
'use strict';

const KETEN = require('./zaakketen');

const WAT = 'open tickets zonder antwoord, kansen in de fase offerte en lopende projecten';

module.exports = (sctx) => {
  const { app, save, nu, werkPoort, log, kern, db } = sctx;
  const zoek = () => KETEN.zoekers(kern, db);

  /* Wat er NU geldt, in woorden. Een keuze die niet meer opgaat blijft zichtbaar:
     anders denkt de werkruimte dat haar zaak meeleest terwijl er niets gebeurt. */
  function zaakLeest(w) {
    const k = w.zaakLeest;
    if (!k) return { stand: 'uit', zaak: null, uitleg: 'Geen zaak leest mee met deze werkruimte. Aanzetten doet de eigenaar van de entiteit ' +
      'waar zij aan hangt; welke zaak daarbij hoort, wijst hij in Concern aan.' };
    return KETEN.leestMee(w, k.zaak, zoek())
      ? { stand: 'aan', zaak: k.zaak, uitleg: 'De afdelingen van zaak ' + k.zaak + ' zien ' + WAT +
        ', en zetten er na goedkeuring van een beheerder van die zaak een antwoord op.' }
      : { stand: 'vervallen', zaak: k.zaak, uitleg: 'Aangezet voor zaak ' + k.zaak + ', maar de koppeling klopt niet meer: ' +
        'wie hem aanzette is geen beheerder van de werkruimte of van de zaak meer, of was dat tussendoor een tijd niet, of de entiteit is ' +
        'veranderd. Er wordt niets gelezen. Weer aanzetten doet de eigenaar van de entiteit.' };
  }

  app.post('/api/bedrijf/werkruimte/zaakafdelingen', (req, res) => {
    const g = werkPoort(req, res, 'werkruimte'); if (!g) return;
    const w = g.w, stand = String(req.body.stand || '');
    if (stand !== 'aan' && stand !== 'uit') return res.status(400).json({ error: 'Kies aan of uit.' });
    if (stand === 'uit') {
      if (w.zaakLeest) {
        const was = w.zaakLeest.zaak;
        delete w.zaakLeest;
        log(w, g.directie ? null : g.l, 'zaak-leest-niet-meer', was);
        save();
      }
      return res.json({ ok: true, zaakLeest: zaakLeest(w), let: 'Geen zaak leest mee. De afdelingen zien van deze werkruimte niets meer.' });
    }
    if (g.directie || !g.l.rtgKey) return res.status(g.directie ? 403 : 409).json({
      error: 'Dit zet een lid aan dat aan zijn eigen RTG-account hangt, niet het beheer-token.' });
    if (!w.entiteitId) return res.status(409).json({ error: 'Koppel de werkruimte eerst aan uw entiteit.' });
    const e = kern.concernWerk.entiteitVind(w.entiteitId);
    if (!e || e.eigenaar !== g.l.rtgKey) return res.status(404).json({ error: 'De gekoppelde entiteit staat niet op uw naam.' });
    const achter = KETEN.zaakAchter(w, zoek());
    if (!achter) return res.status(409).json({ error: 'Achter deze entiteit hangt geen zaak die u nu beheert. ' +
      'Wijs in Concern uw onderneming aan en koppel daar de zaak waar u beheerder van bent.' });
    w.zaakLeest = { zaak: achter.zaak, entiteit: w.entiteitId, lid: achter.lid.id, at: nu() };
    log(w, g.l, 'zaak-leest-mee', achter.zaak);
    save();
    const r = zaakLeest(w);
    res.json({ ok: true, zaakLeest: r, let: r.uitleg });
  });

  return { zaakLeest };
};
