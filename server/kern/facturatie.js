/* Eén factuureigenaar, één bestaande teller. Nummering gebeurt uitsluitend
   onder de fysieke collectiepoort, samen met factuur en domeinverwijzing.
   Een algemene save/bijeen-bundel is geen vergrendelde factuurteller. */
'use strict';
const { aantalVan } = require('./regelsom');
const SOORTEN = ['verkoop', 'dienst', 'huur'];
const fout = (error, status = 409) => ({ error, status });

function maakFacturatie(opties) {
  const { db, save, findSupplier, bijeen, inBundel, bewerkCollectie } = opties;
  const nu = () => require('../lib/klok').datum().toISOString();
  const scho = opties.schoon || ((v, n) => String(v == null ? '' : v).trim().slice(0, n || 200));
  const rond = n => Math.round((Number(n) || 0) * 100) / 100;
  const vastleggen = typeof bijeen === 'function'
    ? require('../lib/duurzaam')({ bijeen, save, inBundel, bron: 'facturatie' }) : null;

  function lagen(bron, gebonden = false) {
    const ctx = { ...opties, db: bron, save: gebonden ? () => {} : save,
      findSupplier: gebonden ? code => {
        const r = bron.data.suppliers.filter(s => s?.code === code);
        return r.length === 1 ? r[0] : null;
      } : findSupplier,
      SOORTEN, nu, scho, rond, vastleggen, gebonden };
    const motor = require('./facturatie/motor')(ctx);
    Object.assign(ctx, motor);
    const loket = require('./facturatie/loket')(ctx);
    Object.assign(ctx, loket);
    const afwikkeling = require('./facturatie/afwikkeling')({ ...ctx, inBundel: gebonden || inBundel });
    const creditnota = require('./facturatie/creditnota')({ ...ctx });
    const regeling = require('./facturatie/betaalregeling')({ ...ctx, inBundel });
    const koperopgave = require('./facturatie/koperopgave')(ctx);
    const herinnering = require('./facturatie/herinnering')({ ...ctx, inBundel });
    return { ctx, api: { SOORTEN, ...motor, ...loket, ...afwikkeling, ...creditnota, ...koperopgave, ...regeling, ...herinnering } };
  }
  const hoofd = lagen(db);
  /* `alleenBoeken`: het werk voegt facturen toe en laat bestaande facturen en
     zaken met rust. Die zijn dan bevroren en worden niet opnieuw verwerkt
     (../db/collectie-vast.js). Wie ze wel wijzigt, laat dit weg. */
  async function metCollecties(extra, instellingen, werk, { alleenBoeken = false } = {}) {
    if (typeof bewerkCollectie !== 'function') return fout('De fysieke factuurcommit is niet beschikbaar.', 503);
    if (!extra || typeof extra !== 'object' || ['facturen', 'factuurTeller', 'suppliers'].some(k =>
      Object.hasOwn(extra, k) && extra[k] !== ({ facturen: 'lijst', factuurTeller: 'teller', suppliers: 'lijst' })[k]))
      throw new TypeError('De vaste factuurbronnen mogen niet worden vervangen.');
    const bron = alleenBoeken ? 'vastelijst' : 'lijst';
    const vorm = { ...extra, facturen: bron, factuurTeller: 'teller', suppliers: bron };
    const actueel = instellingen?.actueel;
    const geldig = () => actueel === undefined || (typeof actueel === 'function' && actueel() === true);
    if (!geldig()) return fout('Uw bevoegdheid voor deze factuur is veranderd.', 403);
    let seinen = [];
    try {
      const uit = await bewerkCollectie(vorm, (waarden, meta) => {
        if (!geldig()) throw Object.assign(new Error('Factuurgezag gewijzigd'), { factuurWeigering: fout('Uw bevoegdheid voor deze factuur is veranderd.', 403) });
        if (!meta?.bestaat || (!meta.bestaat.factuurTeller && (waarden.facturen.length || db.data.factuurTeller > 0)) ||
            (!meta.bestaat.facturen && waarden.factuurTeller > 0) || waarden.facturen.some(f => {
              const nummer = /^RTG-\d{4}-(\d+)$/.exec(f.nummer || '');
              return nummer && Number(nummer[1]) > waarden.factuurTeller;
            }))
          throw Object.assign(new Error('Factuuradministratie vereist herstel'),
            { factuurWeigering: fout('De bestaande factuuradministratie mist een passende teller of factuurbron; herstel is vereist.') });
        let open = true;
        const deel = lagen({ ...db, data: waarden }, () => open), motor = deel.api;
        // De gebonden motor en de transactievoorraad verlaten deze callback
        // nooit. Alleen de expliciet verzamelde seinen volgen de commit.
        let r;
        try { r = werk(waarden, motor, fn => { if (typeof fn === 'function') seinen.push(fn); }); }
        finally { open = false; }
        if (r?.then) throw new TypeError('Factuurwerk binnen de collectiepoort moet synchroon zijn.');
        const geweigerd = r?.error ? r : r?.body?.error ? { ...r.body, status: r.body.status || r.status || 400 } : null;
        if (geweigerd) throw Object.assign(new Error(geweigerd.error), { factuurWeigering: geweigerd });
        return r;
      }, { duurzaam: true });
      for (const sein of seinen) {
        // Melding en RTMail schrijven zelf: buiten een verzoek met een eigen commit.
        try { await require('../db/achtergrondverzoek').voer(sein); } catch (e) {
          require('../log').log.uitzondering(e, { bron: 'factuur-na-commit' });
          uit.waarschuwing = 'De factuur is vastgelegd; de kennisgeving is niet bevestigd.';
        }
      }
      return uit;
    } catch (e) {
      if (e.factuurWeigering) return e.factuurWeigering;
      throw e;
    }
  }
  async function boek(data, instellingen = {}) {
    return metCollecties({}, instellingen, (w, motor, naCommit) => {
      const r = motor.boekInBundel(data); naCommit(r.seinen); return r.uit;
    }, { alleenBoeken: true });
  }
  async function boekMetCodenaam(data, codenaam, instellingen = {}) {
    const invoer = await hoofd.api.koperBij({ ...data, koper: { ...data.koper } }, codenaam);
    return boek(invoer, instellingen);
  }
  async function boekVast(data, codenaam, instellingen = {}) {
    /* Een getypt aantal dat er geen is, wordt niet stil 1 (kern/regelsom.js). */
    if ((data.regels || []).some((r) => aantalVan(r.aantal) === null))
      return { status: 400, error: 'Geen geldig aantal om te factureren. Geef een getal boven nul, bijvoorbeeld 1 of 0.5.' };
    try { return await boekMetCodenaam(data, codenaam, instellingen); }
    catch (e) {
      require('../log').log.uitzondering(e, { bron: 'factuur-opslag' });
      return fout('De factuurbevestiging ontbreekt. Controleer de bestaande facturen vóór een nieuwe opdracht.', 503);
    }
  }
  // Het loket gebruikt dezelfde async ingang, inclusief de actuele context
  // na de codenaamlezing. Geen stil toegevoegde context in een testadapter.
  Object.assign(hoofd.ctx, { boek, boekMetCodenaam });
  const { store, lees, nummer, factuurSave, koperBij, boekVoorbereid, verwerkRegels, ...publiek } = hoofd.api;
  const kantoor = require('./facturatie/kantoorontvangst')({ lees: () => lees().facturen, metCollecties, nu });
  return { ...publiek, ...kantoor, boek, boekMetCodenaam, boekVast, metCollecties };
}
module.exports = { maakFacturatie };
