/* RTG Werk OS (deellaag): een goedgekeurde uitgave BETALEN vanaf de RTG-rekening
   van de gekoppelde entiteit (../kern/bank/entiteit.js). Besluit van de
   eigenaar, 24 september 2026.

   Dit is de enige weg waarlangs geld van de rekening van een entiteit gaat, en
   hij hangt aan alles wat al staat: de uitgave is ROND (de goedkeuringen, de
   tekengrens en samen tekenen uit ./regelpoort.js en ./samentekenen.js), de
   betaler is een ANDER dan de indiener (functiescheiding, net als bij betaald
   noteren), en een mens DRUKT -- er is geen ronde die uit zichzelf betaalt
   (GELD.md). De uitgave is de idempotentiesleutel: een tweede druk, of twee
   mensen tegelijk, betaalt niet twee keer. */
'use strict';

module.exports = sctx => {
  const { app, save, nu, werkPoort, log, eigenVeld, kern, crypto } = sctx;
  const productie = sctx.productieIdentiteit?.productie === true;
  const bundel = require('./handeling-commit')({ bijeen: kern.bijeen });
  const hash = x => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
  const fout = (error, status = 409) => ({ status, error });
  const vinger = (g, b) => {
    const inhoud = { ...b }; delete inhoud.lidToken; delete inhoud.beheerToken;
    return hash([g.l.id, inhoud]);
  };
  const bewaar = () => { if (!productie) save(); };

  // Productie gebruikt de bestaande autoritatieve collectiepoort. Buiten
  // productie behoudt de bestaande bundel haar rollback en lokale testbediening.
  async function metUitgavePoort(req, werk) {
    if (productie) {
      if (typeof sctx.uitgaveCommit !== 'function')
        throw new Error('De autoritatieve uitgavecommit is niet beschikbaar.');
      const uit = await sctx.uitgaveCommit(req, werk);
      return uit.status === 200 ? uit.body : { ...uit.body, status: uit.status };
    }
    let body;
    const res = { set() {}, status(n) { this.code = n; return this; },
      json(b) { body = { ...b, status: b.status || this.code || 200 }; return this; } };
    await bundel((r, antwoord, onthoud) => {
      const g = werkPoort(r, antwoord, 'geld'); if (!g) return;
      onthoud(g.w); antwoord.json(werk(g, r));
    })(req, res, e => { throw e; });
    return body;
  }
  function plan(g, b) {
    if (g.directie || !g.l.id || g.alleenLezen || g.l.extern || !g.rechten.includes('geld'))
      return fout('Betalen vraagt een persoonlijk lid met schrijfrechten.', 403);
    const u = eigenVeld(g.w.uitgaven || {}, String(b.id || ''));
    if (!u) return fout('Die uitgave kennen we niet.', 404);
    // Ook een oude ontvangst is alleen toegankelijk met de actuele bevoegdheid.
    if (u.betaald) return u.betaalBon?.vinger === vinger(g, b)
      ? { antwoord: u.betaalBon.antwoord } : fout('Deze uitgave is al betaald.');
    if (u.door.lidId === g.l.id) return fout('U diende deze uitgave in, dus u betaalt hem niet.');
    const stand = sctx.regelStand(g.w, 'uitgave', u);
    if (!stand.mag) return fout('Deze uitgave is nog niet goedgekeurd. Nog nodig: ' + stand.ontbreekt.join(' en ') + '.');
    const wijze = sctx.betaalwijze(g.w);
    if (wijze.wijze !== 'entiteit') return fout('Deze werkruimte betaalt niet vanaf een entiteit.');
    if (!u.iban || !Number.isSafeInteger(Number(u.waardeCenten)) || Number(u.waardeCenten) <= 0)
      return fout('De uitgave mist een geldig bedrag of een IBAN.');
    const invoer = { entiteitId: g.w.entiteitId, naarIban: u.iban, begunstigde: u.begunstigde,
      centen: Number(u.waardeCenten), oms: 'Uitgave ' + u.id + ': ' + u.omschrijving, sleutel: g.w.code + ':' + u.id };
    const binding = hash(invoer);
    if (u.betaalGestart && (u.betaalGestart.entiteitId !== g.w.entiteitId || u.betaalGestart.binding !== binding))
      return fout('De eerdere betaalpoging heeft een andere of onbekende bronbinding. Stem eerst die bankuitkomst af.');
    return { u, invoer, binding };
  }
  app.post('/api/bedrijf/uitgave/betaal', async (req, res) => {
    const stuur = r => res.status(r.status || 200).json(r);
    const start = await metUitgavePoort(req, g => {
      const p = plan(g, req.body); if (p.error || p.antwoord) return p.antwoord || p;
      if (!p.u.betaalGestart) {
        p.u.betaalGestart = { entiteitId: g.w.entiteitId, binding: p.binding, door: g.l.id, at: nu() };
        log(g.w, g.l, 'uitgave-betaalstart', p.u.id); bewaar();
      }
      return { invoer: p.invoer, binding: p.binding };
    });
    if (!start.invoer) return stuur(start);
    const r = await kern.entiteitBetaal(start.invoer);
    if (!r || r.error) return stuur(fout(r?.error || 'De bank gaf geen antwoord.', r?.status || 502));
    const kenmerk = r.opdrachtId || r.boeking?.id;
    if (!kenmerk) return stuur(fout('De bank bevestigde geen herleidbare opdracht of boeking.', 502));
    // Geen u/g uit de eerste stap vasthouden: iedere controle én mutatie ziet
    // de huidige werkruimte, ook na een vervangende commit tijdens bankawait.
    const afrondVerzoek = Object.assign(Object.create(req), { geenQuotum: true });
    const eind = await metUitgavePoort(afrondVerzoek, g => {
      const p = plan(g, req.body); if (p.error || p.antwoord) return p.antwoord || p;
      if (!p.u.betaalGestart || p.binding !== start.binding)
        return fout('De betaalbron is gewijzigd. Stem eerst de bankuitkomst af.');
      p.u.betaald = { door: g.l.naam, lidId: g.l.id, kenmerk, via: 'entiteit', at: nu() };
      const antwoord = { ok: true, uitgave: { id: p.u.id, betaald: { ...p.u.betaald } },
        let: 'Betaald vanaf de rekening van de entiteit' + (r.opdrachtId ? ' (SEPA-opdracht ' + r.opdrachtId + ', status ' + r.opdrachtStatus + ')' : '') + '.' };
      p.u.betaalBon = { vinger: vinger(g, req.body), antwoord };
      log(g.w, g.l, 'uitgave-betaald-entiteit', p.u.id, (p.invoer.centen / 100).toFixed(2) + ' ' + kenmerk); bewaar();
      return antwoord;
    });
    stuur(eind);
  });
  return {};
};
