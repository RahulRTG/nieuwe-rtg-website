/* RTG Bank: de eigen bank van het huis, gebouwd OP het RTG Pay-grootboek en met
   dezelfde tucht: elke beweging is een dubbele boeking, de som van alle saldi is
   altijd exact nul, en klantrekeningen kunnen nooit verder onder nul dan hun
   rood-staan-limiet. Dit is de laag die RTG straks in staat stelt de eigen bank
   te zijn; de 3-standen knop in de boardroom (kern/bankregie) bepaalt of stortingen
   clearen via de externe kaart-naad (partner), via eigen emissie (eigen) of allebei
   (hybride).

   Waarom een EIGEN grootboek naast RTG Pay, en niet hetzelfde? Pay is de wallet
   voor het dagelijkse tikken (kleine bedragen, harde caps, nooit rood). De bank is
   de rekening: hogere bedragen, rood staan, sparen met rente, zakelijk. Ze delen
   de boekhoud-tucht, niet de plafonds. Een brug (kern/bank/overboeken) verhuist
   geld netjes tussen de wallet en de betaalrekening, elk grootboek blijft sluiten.

   Rekening-identiteit hangt aan de codenaam (dezelfde sociale identiteit als de
   wallet); het IBAN is het adres. Dit is de orkestrator: de grootboekmotor, de
   gezondheid/afschriften en het boardroom-overzicht wonen hier; de rekeningen en
   IBAN-uitgifte in ./rekeningen, het overboeken/storten in ./overboeken, sparen +
   rente in ./sparen. */

const { eigenVeld } = require('../util');
module.exports = (deps) => {
  const { db, save, bijeen, inBundel, economischeBoekingEenmaal, crypto, schoon, betaal, pay, bankregie, keyVanCodenaam, findSupplier, accounts, sseToCustomer, sseToOffice, anthropic, betaalOpdrachten, betaalWaarheid } = deps;
  const nu = () => Date.now();
  const d = () => db.data;

  // CUTOVER-modus (RTG_MOTOR_GELD=motor): de Rust-motor wordt OOK voor de bank het
  // autoritatieve saldi-grootboek (tweede, aparte Ledger naast pay). Anders dan pay
  // doet de motor een RAUWE apply: de rijke bank-guard (rekening bestaat, bevroren,
  // rood-staan-bodem) blijft hier in JS, want die leunt op de rekening-metadata die
  // hier woont. Standaard uit -> geldModus 'schaduw' = JS blijft de baas, exact als
  // voorheen (de synchrone boek-guard).
  const motorklant = require('./motorklant')();
  const geldModus = motorklant.aan ? 'motor' : motorklant.modus;

  const MIN_CENTEN = 1;
  const MAX_CENTEN = 100000000;      // tot 1 miljoen euro per boeking (bank, geen wallet)
  const SOORTEN = { __proto__: null, betaal: 'Betaalrekening', spaar: 'Spaarrekening', zakelijk: 'Zakelijke rekening' };

  function saldi() { if (!d().bankSaldi || typeof d().bankSaldi !== 'object') d().bankSaldi = {}; return d().bankSaldi; }
  function grootboek() { if (!Array.isArray(d().bankBoekingen)) d().bankBoekingen = []; return d().bankBoekingen; }
  function rekeningen() { if (!d().bankRekeningen || typeof d().bankRekeningen !== 'object') d().bankRekeningen = {}; return d().bankRekeningen; }
  const lezen = require('./lezen')(d);

  const isExtern = rek => rek.startsWith('extern:') || rek.startsWith('rtg:');
  const saldoVan = rek => Math.round(lezen.saldi()[rek] || 0);
  const rekMeta = iban => eigenVeld(lezen.rekeningen(), iban) || null;
  const id = p => (p || 'BB') + crypto.randomBytes(5).toString('hex').toUpperCase();

  // de bodem van een rekening: extern/rtg mag onbeperkt negatief (dat IS de bank);
  // een betaalrekening mag tot haar rood-staan-limiet; sparen/zakelijk nooit rood.
  function bodem(rek) {
    if (isExtern(rek)) return -Infinity;
    const m = rekMeta(rek);
    if (m && m.soort === 'betaal') return -Math.max(0, Math.round(m.roodLimiet || 0));
    return 0;
  }

  function seintje(codenaam) {
    try { Promise.resolve(keyVanCodenaam(codenaam)).then(t => { if (t && t.key) sseToCustomer(t.key, 'sync', { scope: 'bank' }); }).catch(() => {}); } catch (e) {}
  }

  /* Het office-bord live houden: elke boeking geeft een seintje naar de open
     boardroom-schermen. Gedebounced (een korte tik na de laatste boeking),
     zodat een bulkrun van duizenden posten niet duizenden events stuurt. */
  let bordTimer = null;
  function bordSeintje() {
    if (!sseToOffice || bordTimer) return;
    bordTimer = setTimeout(() => { bordTimer = null; try { sseToOffice('sync', { scope: 'bank' }); } catch (e) {} }, 250);
    if (bordTimer.unref) bordTimer.unref();
  }

  /* De boekhoudmotor + de cutover-naad naar de Rust-motor leven in ./grootboek:
     de guard/apply, de synchrone `boek`, het async choke-point `boekAsync` met
     het serialisatie-slot, de herstart-reconcile, de sluitcontrole en de drift-
     stand voor het statusbord. */
  const grens = require('./eigengrens')({ rekMeta, rekeningen: lezen.rekeningen, grootboek: lezen.grootboek, isExtern, nu });
  const { guardCheck, boek, boekAsync, boekMotor, metSlot, reconcileVanMotor, sluitcontrole, motorStand } = require('./grootboek')({
    MIN_CENTEN, MAX_CENTEN, saldi, saldiLezen: lezen.saldi, grootboek, saldoVan, rekMeta, isExtern, bodem,
    id, schoon, nu, save, d, geldModus, motorklant, bordSeintje, eigenGrens: grens.weiger });
  const { boekReeks } = require('./reeks')({ guardCheck, boek, boekMotor, metSlot, geldModus, grootboek, saldoVan, bodem });

  /* DE BETAALOPDRACHTEN: alles wat het huis verlaat krijgt een eigen rij naast
     de boeking, want "geboekt" en "de rail heeft het aangenomen" zijn twee
     gebeurtenissen die los van elkaar mislukken. De bedrading naar de rail staat
     in ./uitgang; het gat dat dit dicht in ../betaalopdracht/index.js. */
  const opdrachten = require('./uitgang')({ opdrachten: betaalOpdrachten, boek, boekAsync, grootboek, rekMeta, seintje, economischeBoekingEenmaal, geldModus });

  /* DE IDEM-SLEUTELS VAN DE BANK, EEN KEER EN VOOR IEDEREEN. Dit stond in
     ./overboeken.js, en een herhaalde overboeking, bulkrun, salarisrun of
     pasbetaling boekte gewoon nog een keer (TAKEN.md 4.57). Nu EEN
     sleutelruimte (`bankIdem`) voor de hele bank, zoals RTG Pay. */
  /* EN DUURZAAM, als RTG Pay: zonder die vlag is de bundel atomair en niet
     duurzaam, en gaf /api/bank/akkoord een IBAN die de opslag nooit
     bevestigde (FAALPROEF: `gezakt`). Reikwijdte: GELDLAT.md. */
  const metIdem = require('../../lib/idem')({ d, save, naam: 'bankIdem', bijeen, duurzaam: true,
    behoudSleutel: sleutel => sleutel.startsWith('rekopen-kantoor:') || sleutel.startsWith('bankakkoord:'),
    geldigeOntvangst: (sleutel, ontvangst) => {
      if (sleutel.startsWith('rekopen-kantoor:')) return !!(ontvangst && ontvangst.rekening &&
        typeof ontvangst.rekening.iban === 'string' && ontvangst.rekening.iban.trim());
      /* Oude ontvangsten bevatten alleen {ok:true}; die blijven veilig
         herkenbaar maar openen bij replay geen rekening. Nieuwe ontvangsten
         dragen de volledige atomair vastgelegde akkoorduitkomst. */
      if (sleutel.startsWith('bankakkoord:')) return !!(ontvangst && ontvangst.ok === true &&
        (ontvangst.akkoord === undefined || ontvangst.akkoord === true));
      return true;
    } });

  // de gedeelde context voor de deelbestanden
  const ctx = { db, save, bijeen, inBundel, crypto, schoon, betaal, pay, bankregie, keyVanCodenaam, findSupplier, accounts, anthropic,
    nu, d, lezen, MIN_CENTEN, MAX_CENTEN, SOORTEN, saldi, grootboek, rekeningen, rekMeta, saldoVan, isExtern, id, boek, boekAsync, boekReeks, geldModus, bodem, seintje, opdrachten, metIdem,
    betaalWaarheid, economischeBoekingEenmaal }; // storten via de waarheid: ./stortwaarheid.js

  const rek = require('./rekeningen')(ctx);
  const over = require('./overboeken')(ctx);
  const brug = require('./walletbrug')(ctx);
  const spaar = require('./sparen')(ctx);
  const pas = require('./passen')(ctx);
  const krediet = require('./krediet')(ctx);
  const incasso = require('./incasso')(ctx);
  const { eersteBetaalRekening, ...huis } = require('./huis')(ctx);
  const zakelijk = require('./zakelijk')({ ...ctx, eersteBetaalRekening });
  const advies = require('./advies')(ctx);
  // het financiele hart leunt op de rekening-opening (auto-spaarpot bij de veeg)
  ctx.rekeningOpen = rek.rekeningOpen;
  const hart = require('./hart')(ctx);
  const afstemming = require('./entiteit-afstemming')(ctx);
  const entiteit = require('./entiteit')(Object.assign({}, ctx, over)); // betaalt langs overboeken

  /* Het afschrift, de gezondheid en het boardroom-overzicht: alleen lezen,
     en daarom apart in ./bord. */
  const { afschrift, gezondheid, overzicht } = require('./bord')(
    Object.assign({}, ctx, lezen, { sluitcontrole, opdrachten }));

  /* Zelfde reden als bij pay: de zekering hoort op het bord (LAT.md regel 5).
     motorStand hierboven gaat over DRIFT (loopt de spiegel gelijk met de
     motor); dit gaat over of wij hem nog bellen. Twee verschillende vragen. */
  const motorZekering = () => motorklant.stand();
  const api = { bankKoppelGrens: grens.koppel, bankBesteed: grens.besteed, MIN_CENTEN, MAX_CENTEN, SOORTEN, boek, boekAsync, geldModus, saldoVan, sluitcontrole, afschrift, gezondheid, overzicht, reconcileVanMotor, motorStand, motorZekering,
    bankOpdrachten: (f) => opdrachten.lijst(f || {}),
    bankOpdrachtenOpen: () => opdrachten.openstaand(),
    bankOpdrachtenRonde: (a) => opdrachten.ronde(a || {}),
    bankOpdrachtOpnieuw: (id) => opdrachten.dienIn(id),
    bankOpdrachtenAfschrift: opdrachten.vergelijkAfschrift,
    bankOpdrachtBevestig: (a) => opdrachten.bevestig(a || {}),
    bankOpdrachtVind: (id) => opdrachten.vind(id), bankOpdrachtStemAf: (a) => opdrachten.stemAf(a || {}), bankAfstemBlik: (a) => opdrachten.afstemBlik(a) };
  const boekhoudAfschrift = require('./entiteit-afschrift')({ lezen, saldoVan: iban => lezen.saldi()[iban] });
  Object.assign(api, rek, over, brug, spaar, pas, krediet, incasso, zakelijk, huis, advies, hart, entiteit, boekhoudAfschrift, afstemming);

  // eigen overlapbewaking; boekhouding blijft bij haar eigenaars
  require('./rondes')({ rente: () => { api.bankKredietDagrenteStart(); return api.bankRenteRonde({}); }, motor: geldModus === 'motor',
    incasso: stap => api.bankIncassoRonde({ stap }), opdrachten: stap => opdrachten.ronde({ stap }) });

  return { bank: api };
};
