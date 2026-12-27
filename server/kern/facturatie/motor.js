/* Facturatie (deelmodule): de factuurmotor: de opslag, nummering, het
   btw-tarief (uit kern/fiscaal/tarief.js, dezelfde bron als de boekhouding
   van de zaak), regels verwerken en het tweezijdige boeken (op code of
   codenaam). Krijgt de gedeelde context een keer bij het opstarten vanuit
   kern/facturatie.js. */
const tijdzone = require('../tijdzone');

module.exports = (ctx) => {
  const { db, save, crypto, findSupplier, keyVanCodenaam, notify, notifySupplier, sseToCustomer, sseToSupplier, factuur, anthropic, schoon,
    SOORTEN, nu, scho, rond } = ctx;
  const publiek = (f) => ctx.publiek(f);
  const factuurSave = () => typeof save.sleutels === 'function'
    ? save.sleutels(['facturen'])
    : save();
  function store() {
    return { facturen: Array.isArray(db.data.facturen) ? db.data.facturen : [] };
  }
  function nummer() {
    if ((typeof ctx.gebonden !== 'function' || ctx.gebonden() !== true) || !Number.isSafeInteger(db.data.factuurTeller) ||
        db.data.factuurTeller < 0 || db.data.factuurTeller === Number.MAX_SAFE_INTEGER)
      throw Object.assign(new Error('De factuurteller vereist de fysieke factuurcommit.'), { code: 'FACTUUR_TELLER' });
    db.data.factuurTeller += 1;
    return 'RTG-' + tijdzone.jaarIn() + '-' + String(db.data.factuurTeller).padStart(6, '0');
  }
  /* Het btw-tarief per factuur en per regel woont in ./btw.js (de fiscale laag). */
  const { standaardBtw, verwerkRegels } = require('./btw')({ db, scho });

  /* De kern: boek EGn transactie -> EGn tweezijdige factuur.
     data: { soort, verkoperCode, verkoperNaam, koper:{key,naam,codenaam,supplierCode},
             regels:[{omschrijving,aantal,stuk,btw}], totaal?, btw?, methode, ref } */
  function voorbereiden(data) {
    const verkoper = data.verkoperCode ? findSupplier(data.verkoperCode) : null;
    const btwStd = data.btw != null ? Number(data.btw) : standaardBtw(verkoper);
    let regels = data.regels;
    if ((!regels || !regels.length) && data.totaal != null)
      regels = [{ omschrijving: data.omschrijving || 'Transactie', aantal: 1, stuk: data.totaal, btw: btwStd }];
    const v = verwerkRegels(regels, btwStd, data.btw != null ? null : verkoper);
    if (!(v.totaal > 0)) return { error: 'Geen bedrag om te factureren.' };
    const koper = data.koper || {}, termijn = Number(data.betaaltermijn);
    return {
      soort: SOORTEN.includes(data.soort) ? data.soort : 'verkoop',
      verkoper: { code: data.verkoperCode || null, naam: scho(data.verkoperNaam || verkoper?.name, 80) || 'RTG-partner' },
      koper: { key: koper.key || null, supplierCode: koper.supplierCode || null,
        naam: scho(koper.naam, 80) || (koper.codenaam ? scho(koper.codenaam, 80) : 'Klant'),
        codenaam: koper.codenaam ? scho(koper.codenaam, 80) : null },
      regels: v.regels, subtotaal: v.subtotaal, btwBedrag: v.btwBedrag, totaal: v.totaal,
      methode: scho(data.methode, 20) || null, ref: scho(data.ref, 60) || null,
      classificatie: data.classificatie === 'zakelijk' ? 'zakelijk' : 'prive',
      betaaltermijn: Number.isFinite(termijn) && termijn > 0 && termijn <= 365 ? Math.round(termijn) : 14,
      betaald: data.betaald !== undefined ? !!data.betaald : !!data.methode
    };
  }
  function boekVoorbereid(invoer, oorsprong) {
    if (typeof ctx.gebonden !== 'function' || ctx.gebonden() !== true) return { uit: { status: 503, error: 'Factureren vereist de fysieke factuurcommit.' } };
    const velden = ['soort', 'verkoper', 'koper', 'regels', 'subtotaal', 'btwBedrag', 'totaal',
      'methode', 'ref', 'classificatie', 'betaaltermijn', 'betaald'];
    if (!invoer || Object.keys(invoer).length !== velden.length || velden.some(k => !Object.hasOwn(invoer, k)) ||
        !SOORTEN.includes(invoer.soort) || !invoer.verkoper || !invoer.koper ||
        !['prive', 'zakelijk'].includes(invoer.classificatie) || typeof invoer.betaald !== 'boolean' ||
        !Number.isInteger(invoer.betaaltermijn) || invoer.betaaltermijn < 1 || invoer.betaaltermijn > 365 ||
        !Array.isArray(invoer.regels) || !invoer.regels.length || invoer.regels.length > 60)
      return { uit: { status: 409, error: 'De bewaarde factuuropdracht is ongeldig.' } };
    // Dezelfde rekenaar valideert de expliciet bewaarde historische tarieven.
    // Herstel kiest nooit opnieuw het huidige tarief van de zaak.
    const v = verwerkRegels(invoer.regels, 0, null);
    if (!(v.totaal > 0) || ['totaal', 'subtotaal', 'btwBedrag'].some(k => v[k] !== invoer[k]) ||
        JSON.stringify(v.regels) !== JSON.stringify(invoer.regels))
      return { uit: { status: 409, error: 'De bewaarde factuurregels en bedragen sluiten niet.' } };
    const s = db.data;
    if (s.facturen.length >= 100000 && s.facturen.slice(99999).some(f =>
      f.ontvangstBinding || f.documentSoort === 'creditnota' || f.afwikkelingen?.length || f.betaalregelingen?.length || f.herinneringen?.length))
      return { uit: { status: 429, error: 'Het bewaarlimiet raakt een ontvangst-, afwikkelings- of creditketen. Archiveer gecontroleerd.' } };
    const at = nu(), f = { ...JSON.parse(JSON.stringify(invoer)),
      id: 'f' + crypto.randomBytes(5).toString('hex'), nummer: nummer(), at, datum: at.slice(0, 10),
      betaaldAt: invoer.betaald ? at : null,
      vervaldatum: new Date(Date.parse(at) + invoer.betaaltermijn * 86400000).toISOString().slice(0, 10),
      ...(oorsprong ? { ontvangstBinding: JSON.parse(JSON.stringify(oorsprong)) } : {}) };
    s.facturen.unshift(f);
    if (s.facturen.length > 100000) s.facturen = s.facturen.slice(0, 100000);
    factuurSave();
    return { uit: { ok: true, factuur: publiek(f) }, seinen: () => seinNaBoeking(f) };
  }
  function boekStil(data) {
    const p = voorbereiden(data);
    return p.error ? { uit: p } : boekVoorbereid(p);
  }
  function boek(data) { return boekStil(data).uit; }
  function seinNaBoeking(f) {
    // beide partijen seinen: de verkoper en (indien lid) de koper
    if (f.verkoper.code && sseToSupplier) sseToSupplier(f.verkoper.code, 'sync', { scope: 'facturen' });
    if (f.koper.supplierCode && sseToSupplier) sseToSupplier(f.koper.supplierCode, 'sync', { scope: 'facturen' });
    if (f.koper.key) {
      if (sseToCustomer) sseToCustomer(f.koper.key, 'sync', { scope: 'facturen' });
      // De eigen save hierboven omvat de factuur en alle eerdere callerwrites.
      if (notify) (notify.alleenMelding || notify)(f.koper.key, { icon: 'rekening', title: 'Nieuwe factuur', body: f.verkoper.naam + ': € ' + f.totaal.toFixed(2), scope: 'facturen' });
    }
    // facturen-draaiboek: een RTMAIL-seintje naar beide kanten (over de rail)
    try {
      if (ctx.automatisering) ctx.automatisering.factuurGeboekt({ verkoperCode: f.verkoper.code, verkoperNaam: f.verkoper.naam,
        koperCodenaam: f.koper.codenaam, koperZaakCode: f.koper.supplierCode, nummer: f.nummer, totaal: f.totaal });
    } catch (e) {}
  }

  // Async variant die een codenaam naar een lidsleutel oplost.
  async function koperBij(data, codenaam) {
    codenaam = scho(codenaam, 80);
    if (codenaam && keyVanCodenaam) {
      try {
        const t = await keyVanCodenaam(codenaam); // { key, tier, codename } of null
        const key = t && t.key;
        data.koper = Object.assign({}, data.koper, key ? { key, codenaam: (t.codename || codenaam) } : { codenaam });
      } catch (e) { data.koper = Object.assign({}, data.koper, { codenaam }); }
    }
    return data;
  }
  async function boekMetCodenaam(data, codenaam, instellingen) {
    return ctx.boek(await koperBij(data, codenaam), instellingen);
  }
  const boekVast = boekMetCodenaam;
  const { factuurBetaald, factuurBetaaldVast } = require("./afboeken")({ store, nu, factuurSave, sseToSupplier, ctx });

  // Voor een domeinhandeling die factuur EN bronverwijzing in dezelfde duurzame
  // bundel vastlegt. De aanroeper voert seinen uitsluitend na bevestiging uit.
  return { store, nummer, factuurSave, standaardBtw, verwerkRegels, boek, boekInBundel: boekStil,
    koperBij, voorbereiden, boekVoorbereid, boekMetCodenaam, boekVast, factuurBetaald, factuurBetaaldVast };
};
