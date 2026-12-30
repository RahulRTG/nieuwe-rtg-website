/* Ervaring-deel "tafelplanning" (kern/ervaring/tafels): van losse bevestigde
   aanvragen naar een gedekte avond. De zaak wijst een tafel toe, meldt de komst
   (aangekomen, no-show, vertrokken) en zet een walk-in met een tik aan een vrije
   tafel; de tafelstatussen lopen automatisch mee. Draait op dezelfde context als
   kern/ervaring/tafels.js, plus de gedeelde rijpMaak-sweep. */
const { zaakbeeld } = require('../reservering/zaakbeeld');
const { tegenvoorstelVerlopen } = require('../reservering/capaciteit');
const tijdzone = require('../tijdzone');
module.exports = (ctx, { rijpMaak }) => {
  const { db, save, notify, sseToCustomer, sseToSupplier, id, nu, vandaag, tafeldekVan, trustPlane } = ctx;

  const { observe, metricTimer, finish } = require('./trust-meting')(trustPlane);

  const tafelVan = (s, naam) => (s.tables || []).find(t => t.name === String(naam || ''));

  function tafelplanning(supplier, datumIn) {
    const datum = /^\d{4}-\d{2}-\d{2}$/.test(String(datumIn || '')) ? String(datumIn) : vandaag();
    rijpMaak((db.data.reserveringen || []).filter(r => r.supplierCode === supplier.code)); // rijpe bedenktijd definitief, wat verliep eruit
    const dag = (db.data.reserveringen || [])
      .filter(r => r.supplierCode === supplier.code && r.datum === datum && !['geannuleerd', 'geweigerd', 'verlopen'].includes(r.status) && !tegenvoorstelVerlopen(r))
      .sort((a, b) => (a.tijd || '').localeCompare(b.tijd || ''));
    const verwacht = dag.filter(r => ['bevestigd', 'aangekomen'].includes(r.status));
    // de open rekening per tafel: alles wat de kassa "op de tafel" zette
    const lasten = (db.data.posSales[supplier.code] || []).filter(s => s.method === 'tafel' && !s.settled && s.room);
    const tafels = (supplier.tables || []).map(t => {
      const rek = lasten.filter(s => s.room === t.name);
      return {
        name: t.name, status: t.status,
        reserveringen: dag.filter(r => r.tafel === t.name && ['bevestigd', 'aangekomen'].includes(r.status)).map(r => r.tijd),
        rekening: rek.length ? { totaal: Math.round(rek.reduce((n, s) => n + (s.total || 0), 0) * 100) / 100, posten: rek.length } : null
      };
    });
    return {
      ok: true, datum,
      reserveringen: dag.map(zaakbeeld),
      tafels,
      verwachtePersonen: verwacht.reduce((n, r) => n + (r.personen || 0), 0),
      openAanvragen: dag.filter(r => r.status === 'aangevraagd').length,
      zonderTafel: verwacht.filter(r => !r.tafel).length
    };
  }

  function reserveringTafel(supplier, rid, tafelNaam) {
    const r = (db.data.reserveringen || []).find(x => x.id === rid && x.supplierCode === supplier.code);
    if (!r) return { status: 404, error: 'Reservering niet gevonden.' };
    if (!['bevestigd', 'aangekomen'].includes(r.status)) return { status: 409, error: 'Wijs een tafel toe aan een bevestigde reservering.' };
    const t = tafelVan(supplier, tafelNaam);
    if (!t) return { status: 404, error: 'Deze tafel bestaat niet.' };
    r.tafel = t.name;
    // vandaag toegewezen = de tafel staat gereserveerd (tenzij er al iemand zit)
    if (r.datum === vandaag() && t.status === 'vrij') t.status = 'gereserveerd';
    save();
    /* De gedekte tafel (kern/tafeldek.js, laat gebonden en optioneel): het
       zorgprofiel dat de gast deelt staat nu als stoel 1 op de tafellijst,
       met een live toestemmingscontrole -- wie het delen introk, staat nergens. */
    const td = tafeldekVan && tafeldekVan();
    const dek = td ? td.dekUitReservering(supplier.code, r) : null;
    if (r.customerKey) {
      notify(r.customerKey, { icon: 'table', title: supplier.name, body: 'Uw tafel op ' + r.datum + ' om ' + r.tijd + ': ' + t.name + '.', scope: 'orders' });
      sseToCustomer(r.customerKey, 'sync', { scope: 'reserveringen' });
    }
    sseToSupplier(supplier.code, 'sync', { scope: 'reserveringen' });
    return { ok: true, reservering: zaakbeeld(r), gedekt: !!(dek && dek.gedekt) };
  }

  function reserveringKomst(supplier, rid, actie) {
    const r = (db.data.reserveringen || []).find(x => x.id === rid && x.supplierCode === supplier.code);
    if (!r) return { status: 404, error: 'Reservering niet gevonden.' };
    const t = r.tafel ? tafelVan(supplier, r.tafel) : null;
    const fulfillmentTimer = metricTimer({ capability: 'hospitality.fulfill',
      boundary: 'supplier:' + supplier.code });
    if (actie === 'aangekomen') {
      // een no-show die toch nog binnenkomt, is er gewoon
      if (!['bevestigd', 'aangevraagd', 'no-show'].includes(r.status)) {
        finish(fulfillmentTimer, { outcome: 'DENIED', domainOutcome: 'INVALID_STATE', errorClass: 'STATE_CONFLICT' });
        return { status: 409, error: 'Deze reservering is al ' + r.status + '.' };
      }
      r.status = 'aangekomen';
      if (t) t.status = 'bezet';
    } else if (actie === 'no-show') {
      if (r.status !== 'bevestigd') {
        finish(fulfillmentTimer, { outcome: 'DENIED', domainOutcome: 'INVALID_STATE', errorClass: 'STATE_CONFLICT' });
        return { status: 409, error: 'Alleen een bevestigde reservering kan een no-show zijn.' };
      }
      r.status = 'no-show';
      if (t && t.status === 'gereserveerd') t.status = 'vrij';
    } else if (actie === 'vertrokken') {
      if (r.status !== 'aangekomen') {
        finish(fulfillmentTimer, { outcome: 'DENIED', domainOutcome: 'INVALID_STATE', errorClass: 'STATE_CONFLICT' });
        return { status: 409, error: 'De gast is nog niet gemeld als aangekomen.' };
      }
      r.status = 'afgerond';
      if (t) t.status = 'vrij';
    } else {
      finish(fulfillmentTimer, { outcome: 'DENIED', domainOutcome: 'INVALID_ACTION', errorClass: 'INVALID_INPUT' });
      return { status: 400, error: 'Onbekende actie.' };
    }
    try { save(); }
    catch (e) {
      finish(fulfillmentTimer, { outcome: 'FAILED', domainOutcome: 'STATUS_NOT_PERSISTED',
        errorClass: e.code || 'STORAGE_EXCEPTION' });
      throw e;
    }
    finish(fulfillmentTimer, { outcome: 'SUCCEEDED',
      domainOutcome: actie === 'vertrokken' ? 'COMPLETED' : actie === 'aangekomen' ? 'STARTED' : 'NO_SHOW',
      measurementKey: 'fulfillment:' + r.id + ':' + actie });
    observe({ capability: 'hospitality.fulfill', boundary: 'supplier:' + supplier.code,
      subjectRef: { domain: 'hospitality', type: 'reservation', id: r.id },
      predicate: actie === 'vertrokken' ? 'hospitality.fulfillment.completed'
        : actie === 'aangekomen' ? 'hospitality.fulfillment.started' : 'hospitality.fulfillment.no-show',
      value: { status: r.status }, evidence: { status: r.status, supplierRef: supplier.code },
      policy: { id: 'hospitality-policy', version: 1, decision: 'SHADOW' } });
    // zonder dit hoort de gast het pas als hij opnieuw belt; er wordt niets in rekening gebracht
    if (r.status === 'no-show' && r.customerKey) {
      notify(r.customerKey, { icon: 'table', title: supplier.name, body: 'De zaak heeft genoteerd dat u op ' + r.datum + ' om ' + r.tijd +
        ' niet bent gekomen. Klopt dat niet? Neem contact op met de zaak.', scope: 'orders' });
      sseToCustomer(r.customerKey, 'sync', { scope: 'reserveringen' });
    }
    sseToSupplier(supplier.code, 'sync', { scope: 'reserveringen' });
    return { ok: true, reservering: zaakbeeld(r) };
  }

  function walkIn(supplier, tafelNaam, personenIn, actorName) {
    const t = tafelVan(supplier, tafelNaam);
    if (!t) return { status: 404, error: 'Deze tafel bestaat niet.' };
    if (t.status !== 'vrij') return { status: 409, error: 'Tafel ' + t.name + ' is niet vrij (' + t.status + ').' };
    const personen = Math.min(20, Math.max(1, parseInt(personenIn, 10) || 2));
    t.status = 'bezet';
    const r = {
      id: id(), supplierCode: supplier.code, supplierName: supplier.name,
      customerKey: null, customerCodename: 'Walk-in', tier: null,
      datum: vandaag(), tijd: tijdzone.hhmmIn(undefined, tijdzone.zaakZoneOfHuis(supplier)), personen,
      notitie: actorName ? 'ontvangen door ' + actorName : '',
      status: 'aangekomen', tafel: t.name, walkIn: true, at: nu()
    };
    db.data.reserveringen.unshift(r);
    db.data.reserveringen = db.data.reserveringen.slice(0, 20000);
    save();
    sseToSupplier(supplier.code, 'sync', { scope: 'reserveringen' });
    return { ok: true, reservering: zaakbeeld(r) };
  }

  return { tafelplanning, reserveringTafel, reserveringKomst, walkIn };
};
