/* Vakwerk Pro, deel 3: vaste afspraken (ritmes) en de wachtlijst.
   Een ritme is een afgesproken herhaling (elke 1, 2 of 4 weken op een vaste
   tijd): de motor plant telkens de VOLGENDE afspraak als aanvraag in zodra de
   vorige voorbij is -- de zaak bevestigt gewoon elke afspraak, en stoppen kan
   altijd, door beide kanten, zonder gedoe. De wachtlijst laat een lid weten
   wanneer er plek vrijkomt; het lid boekt dan zelf, er wordt nooit
   automatisch geboekt of betaald. Alles op codenaam. */
module.exports = (ctx) => {
  const { db, save, findSupplier, isVak, scho, crypto, notify, notifySupplier,
    sseToCustomer, sseToSupplier, boekingenVoegToe, boekingenVanZaak, vandaagStr, geldigeTijd } = ctx;
  const nu = () => new Date().toISOString();
  const eigen = require('../eigencollectie')({ db, domein: 'kern/vakwerk/pro3', bezit: { vakWachtlijst: 'lijst' } });
  const wacht = () => eigen.bak('vakWachtlijst');
  // lezen zonder scheppen -- zie kijk() in kern/eigencollectie.js
  const wachtLees = () => eigen.kijk('vakWachtlijst');
  const { ritmeEigen, ...ritmeApi } = require('./ritmes')(ctx);

  /* ---- de wachtlijst: seintje bij vrijgekomen plek, lid boekt zelf ---- */
  function wachtZet(sessie, body) {
    const s = findSupplier((body || {}).supplierCode);
    if (!isVak(s)) return { status: 404, error: 'Deze zaak kent geen wachtlijst.' };
    const datum = String((body || {}).datum || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datum) || datum < vandaagStr()) return { status: 400, error: 'Kies een datum vanaf vandaag.' };
    if (wacht().some(w => w.customerKey === sessie.key && w.supplierCode === s.code && w.datum === datum))
      return { status: 409, error: 'U staat al op de wachtlijst voor deze dag.' };
    if (wacht().filter(w => w.customerKey === sessie.key && !w.uitgenodigd).length >= 10)
      return { status: 429, error: 'U staat al op tien wachtlijsten.' };
    const d = (s.services || []).find(x => x.id === String((body || {}).serviceId || ''));
    const w = { id: 'WL-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
      supplierCode: s.code, customerKey: sessie.key, customerTier: sessie.tier, codenaam: sessie.codename,
      dienst: (d && d.name) || null, datum, uitgenodigd: null, at: nu() };
    wacht().push(w);
    eigen.zetBak('vakWachtlijst', wacht().slice(-10000));
    save();
    notifySupplier(s.code, { icon: 'agenda', title: 'Wachtlijst', body: sessie.codename + ' wacht op een plek op ' + datum + (w.dienst ? ' (' + w.dienst + ')' : '') + '.' });
    return { status: 200, ok: true };
  }
  const wachtVanZaak = code => wachtLees().filter(w => w.supplierCode === code && w.datum >= vandaagStr()).slice(0, 25)
    .map(w => ({ id: w.id, klant: w.codenaam, dienst: w.dienst, datum: w.datum, uitgenodigd: !!w.uitgenodigd }));
  function nodigUit(w, naam) {
    notify(w.customerKey, { icon: 'agenda', title: naam, body: 'Er is plek vrijgekomen op ' + w.datum + (w.dienst ? ' voor "' + w.dienst + '"' : '') + '. Boeken kan in de Mall, als u dat nog wilt.', scope: 'orders' });
    sseToCustomer(w.customerKey || w.customerTier, 'sync', { scope: 'orders' });
    w.uitgenodigd = nu();
  }
  function wachtUitnodig(code, body) {
    const w = wachtLees().find(x => x.id === String((body || {}).id || '') && x.supplierCode === code);
    if (!w) return { status: 404, error: 'Deze wachtende is niet gevonden.' };
    if (w.uitgenodigd) return { status: 429, error: 'Al uitgenodigd; het lid beslist zelf.' };
    nodigUit(w, (findSupplier(code) || {}).name || 'RTG');
    save();
    return { status: 200, ok: true };
  }
  // auto-seintje: komt er een plek vrij (geweigerde/afgezegde boeking), dan
  // krijgt de eerste wachtende voor die dag vanzelf netjes bericht
  function wachtVrij(code, datum) {
    const w = wachtLees().find(x => x.supplierCode === code && x.datum === datum && !x.uitgenodigd);
    if (!w) return 0;
    nodigUit(w, (findSupplier(code) || {}).name || 'RTG');
    save();
    return 1;
  }

  return { ...ritmeApi,
    wachtZet, wachtVanZaak, wachtUitnodig, wachtVrij, afsprakenVergeet: require('./vergeten').afspraken(ritmeEigen, eigen) };
};
