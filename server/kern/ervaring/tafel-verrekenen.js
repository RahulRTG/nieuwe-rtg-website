/* Ervaring-deel "tafel-verrekenen": WAT AAN EEN TAFEL VOORAF IS BETAALD, GAAT VAN DE
   REKENING AF. Drie kassa's rekenen een tafel af (pos/checkout, het tafelticket en
   de rekening van de vloer); alle drie halen het bedrag hier, zodat het nooit twee
   keer telt. Is de rekening lager, dan gaat de rest terug naar de gast.

   HET GELD BEWEEGT HIER NIET: het staat al bij de zaak (./tafel-aanbetaling.js). Op
   de bon komt daarom een eigen regel die zegt hoe dit deel is betaald, zodat de
   omzet klopt en de lade niet te veel verwacht.

   DE GEWONE KASSA INT DE REST VOORDAT DE BON ER STAAT (../kassa/betaalbon.js). Wat vooraf
   kwam ligt dan al vast onder het nummer van die bon: een herhaling pakt hetzelfde bedrag en
   vraagt dus dezelfde rest, en maakt de ronde de bon later alsnog, dan verrekent zij het ook.
   Kwam er nooit een bon, dan laat het bedrag na twee minuten vanzelf los, tenzij RTG Pay
   nog een betaling voor die bon kent. Zo lang hoort een
   andere kassa dat er al iemand bezig is: rekende zij door, dan betaalde de gast alles nog eens. */
'use strict';
const { euro, stand } = require('../reservering/aanbetaling');
const { blijvend } = require('../../db/blijvend');
const { bonErbij } = require('../kassa/bonlade');
const BEZIG = { status: 409, code: 'TAFEL_WORDT_AFGEREKEND', error: 'Voor deze tafel is vooraf betaald en er wordt net afgerekend. Probeer het over twee minuten opnieuw; er is nu niets afgeschreven.' };

module.exports = ({ reserveringen, save, vindTafel, zetTerug, werkTerugAf, meldGeld, nu, bezet }) => {
  const vrij = (r, bon, v = r.aanbetaling.verrekend) => !v || (v.bezig && ((bon && v.bon === bon) || !bezet(r)));
  const vast = (r, bon) => { const v = r.aanbetaling && r.aanbetaling.verrekend; return !!(v && v.bezig) && (bon ? v.bon === bon : true); };
  const hier = (r, code, tafel) => r.supplierCode === code && !!r.tafel && r.tafel === tafel && stand(r.aanbetaling) === 'betaald';
  /* Alleen van wie er nu zit. Een herhaling van dezelfde bon houdt wat zij al vast had, ook als de gast intussen vertrok. */
  const zit = r => r.status === 'aangekomen' && !r.tafelVerlatenAt;
  const tegoedRijen = (code, tafel, bon) => reserveringen().filter(r => hier(r, code, tafel) && (zit(r) || (!!bon && vast(r, bon))) && vrij(r, bon));
  const tegoed = (code, tafel) => tegoedRijen(code, tafel).reduce((n, r) => n + r.aanbetaling.centen, 0);
  const houdtEenAnder = (code, tafel, bon) => reserveringen().some(r => hier(r, code, tafel) && vast(r) && !vrij(r, bon));
  /* DE TAFEL KOMT VRIJ, of krijgt nieuwe gasten. Wie er zat is weg: zijn aanbetaling betaalt nooit de rekening van
     de volgende. `voor`: een bon die later kwam, zegt niets over wie na haar aanschoof. Wat niet is verrekend, gaat met de eerstvolgende ronde terug. */
  function tafelVerlaten(code, tafel, { behalve, voor } = {}) {
    const ids = [];
    for (const r of reserveringen()) if (r.supplierCode === code && r.tafel && r.tafel === tafel && zit(r) && r.id !== behalve && r.aanbetaling && !(voor && r.aangekomenAt > voor)) { r.tafelVerlatenAt = nu(); ids.push(r.id); }
    return ids;
  }
  /* Eerst vastpakken, dan de rest innen, dan boeken: twee kassa's rekenen hetzelfde bedrag zo nooit twee keer af. */
  function pakTegoed(code, tafel, maxCenten, bon) {
    if (houdtEenAnder(code, tafel, bon)) return { centen: 0, weigering: BEZIG, los() {}, boek: async () => {} };
    const ids = []; let over = Math.max(0, Math.round(maxCenten));
    for (const r of tegoedRijen(code, tafel, bon)) {
      const c = Math.min(over, r.aanbetaling.centen);
      if (c <= 0) break;
      r.aanbetaling.verrekend = { centen: c, bezig: true, sinds: nu(), ...(bon ? { bon } : {}) }; ids.push(r.id); over -= c;
    }
    if (ids.length) save();
    const rijen = () => ids.map(vindTafel).filter(r => r && r.aanbetaling.verrekend && r.aanbetaling.verrekend.bezig);
    return { centen: Math.round(maxCenten) - over, los: () => laatLos(rijen), boek: () => boekAf(rijen()) };
  }
  // ook als het verzoek hierna met een weigering eindigt: het bedrag lag al vast
  const laatLos = rijen => blijvend(() => { const l = rijen(); for (const r of l) delete r.aanbetaling.verrekend; if (l.length) save(); });
  function boekAf(rijen) {
    for (const r of rijen) {
      const c = r.aanbetaling.verrekend.centen, rest = r.aanbetaling.centen - c;
      if (rest > 0) zetTerug(r, 'Uw rekening was lager dan wat u vooraf betaalde', rest);
      r.aanbetaling.verrekend = { centen: c, at: nu() };
      meldGeld(r, euro(c) + ' die u vooraf betaalde is van uw rekening afgegaan.');
    }
    if (rijen.length) save();
    return werkTerugAf(rijen);
  }

  /* De bon van de gewone kassa staat er: het deel vooraf krijgt zijn eigen bon en gaat van de reservering af. Was de
     rekening intussen al voldaan, dan bleef het vooraf betaalde over en komt het weer vrij. */
  async function bijBon(posSales, sale, dubbel) {
    if (!sale.voorafDeel && !sale.vooraf) return;
    const rijen = () => reserveringen().filter(r => r.aanbetaling && r.aanbetaling.verrekend && r.aanbetaling.verrekend.bezig && r.aanbetaling.verrekend.bon === sale.id);
    if (dubbel) return void laatLos(rijen);
    const d = sale.voorafDeel;
    if (d && !posSales.lijst().some(b => b.id === d.id)) { posSales.zet(bonErbij(posSales.lijst(), voorafBon(sale, d.centen, d.id, d.bon))); save(); }
    await boekAf(rijen());
  }

  const voorafBon = ({ voorafDeel, ...sale }, centen, id, bon) => ({ ...sale, id, bon, desc: 'Aanbetaling tafel ' + (sale.room || ''), items: null, total: centen / 100, method: 'rtgpay', betaler: null, betaaldienstKosten: null, vooraf: true });
  /* Een kassabon in twee delen: wat vooraf kwam, en de rest. Samen is het de hele rekening. */
  function bonDelen(sale, centen, id, bon) {
    if (!(centen > 0)) return [sale];
    const rest = Math.round((sale.total * 100 - centen)) / 100;
    const vooraf = voorafBon(sale, centen, id, bon);
    return rest > 0 ? [vooraf, { ...sale, total: rest }] : [vooraf];
  }
  return { tegoed, pakTegoed, tafelVerlaten, bonDelen, bijBon };
};
