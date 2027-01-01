/* RTG Werk OS (deellaag): EEN BETALING DIE DE BANK LATER TOCH WEIGERDE.

   Een uitgave die via RTG Rekening of de rekening van de entiteit is betaald, hangt aan
   een SEPA-opdracht. Weigert de bank die opdracht definitief, dan boekt de betaalopdracht
   het geld terug (../kern/betaalopdracht/). Tot 1 januari 2027 bleef de uitgave daarna op
   "betaald" staan: de leverancier kreeg niets en niemand zag het.

   DE STAND WORDT GELEZEN, NIET GEKOPIEERD. De opdracht weet als enige hoe het afliep. De
   uitgave vraagt dat bij elke lezing (kern.werkBankUitkomst) en bewaart er niets van. Zo
   is er geen bericht dat kwijt kan raken, en geen tweede betaalwaarheid.

   HEROPENEN DOET EEN MENS, EN PAS ALS HET GELD TERUG IS. Zolang de terugboeking loopt is
   het antwoord nee: anders staat dezelfde rekening twee keer open. Heropenen betaalt
   niets. De oude betaling gaat met haar kenmerk naar `eerdereBetalingen`, de
   goedkeuringen blijven (bedrag en IBAN liggen vast), en de volgende betaling is een
   nieuwe opdracht met een eigen sleutel (./entiteitbetaalkeur.js). Met de oude sleutel
   zou de bank het antwoord van de geweigerde opdracht teruggeven. */
'use strict';

const VIA_BANK = new Set(['entiteit', 'rekening']);

/* Wat de bank NU van deze betaling zegt; null als er niets aan de hand is. Een kenmerk
   dat iemand zelf noteerde (buiten RTG) is geen opdracht, ook niet als het erop lijkt. */
function bankstand(u, uitkomst) {
  const b = u && u.betaald;
  if (!b || !VIA_BANK.has(b.via) || typeof uitkomst !== 'function') return null;
  const o = uitkomst(b.kenmerk);
  if (!o || !o.mislukt) return null;
  return { terug: o.terug, kenmerk: b.kenmerk, stand: o.terug ? 'teruggekomen van de bank' : 'terugboeking loopt',
    uitleg: o.terug ? 'De bank heeft deze betaling niet uitgevoerd. Het geld staat weer op de rekening. Heropen de uitgave om opnieuw te betalen.'
      : 'De bank heeft deze betaling geweigerd. RTG boekt het bedrag terug. Betaal deze uitgave intussen niet op een andere manier.' };
}

module.exports = (sctx, toon) => {
  const { app, nu, werkPoort, log, eigenVeld, kern } = sctx;
  const { stap, bewaar, productie } = require('./eerstvast')(sctx);
  const nee = (status, body) => ({ nee: { status, body } });

  function heropen(g, id) {
    if (g.directie || !g.l || !g.l.id || g.alleenLezen || g.l.extern) return nee(403, { error: 'Heropenen vraagt een persoonlijk lid met schrijfrechten.', recht: 'geld' });
    const u = eigenVeld(g.w.uitgaven || {}, String(id || ''));
    if (!u) return nee(404, { error: 'Die uitgave kennen we niet.' });
    if (!u.betaald) return nee(409, { error: 'Deze uitgave staat niet als betaald; er valt niets te heropenen.' });
    if (u.door.lidId === g.l.id) return nee(409, { error: 'U diende deze uitgave in. Een ander dan de indiener heropent haar voor een nieuwe betaling.' });
    const b = bankstand(u, kern.werkBankUitkomst);
    if (!b) return nee(409, { error: 'De bank heeft deze betaling niet teruggestuurd. De uitgave blijft op betaald staan.' });
    if (!b.terug) return nee(409, { error: b.uitleg });
    u.eerdereBetalingen = [...(u.eerdereBetalingen || []), { ...u.betaald, teruggekomen: true, heropend: { door: g.l.naam, lidId: g.l.id, at: nu() } }];
    delete u.betaald; delete u.betaalBon; delete u.betaalGestart;
    log(g.w, g.l, 'uitgave-heropend', u.id, 'de bank voerde ' + b.kenmerk + ' niet uit');
    bewaar();
    return { ok: true, uitgave: toon(g.w, u), let: 'Heropend. Er is nu niets betaald; kies zelf opnieuw voor betalen.' };
  }

  app.post('/api/bedrijf/uitgave/heropen', async (req, res) => {
    let uit;
    if (productie) uit = await stap(null, req, (g) => heropen(g, (req.body || {}).id));
    else await kern.bijeen(() => {
      const g = werkPoort(req, res, 'geld'); if (!g) return;
      uit = heropen(g, (req.body || {}).id);
    }, { duurzaam: true });
    if (uit) res.status(uit.nee ? uit.nee.status : 200).json(uit.nee ? uit.nee.body : uit);
  });
};
module.exports.bankstand = bankstand;
