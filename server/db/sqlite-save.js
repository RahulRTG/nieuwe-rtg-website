'use strict';
/* De SQLite-save: plan, één transactie, en pas NA de commit publiceren.

   Het plan (./sqlite-saveplan.js) kiest de collecties die de mutatietracker
   aanwees, plus geld en een periodieke volledige vangrail voor onbekende
   mutatievormen. Collecties, tombstones en de auditrijen van ./audit-sqlite.js
   gaan samen in dezelfde `BEGIN IMMEDIATE ... COMMIT`; laatsteJson, versies en
   trackergeneraties worden pas bevestigd als die commit werkelijk geslaagd is.
   Met `duurzaam` loopt dezelfde save onder FULL-sync (./sqlite-duurzaam.js). */
const maakSaveplan = require('./sqlite-saveplan');
const { losVanVerzoek } = require('../lib/losvanverzoek');
const { melder } = require('./botsing'); // C6: een botsing is hoorbaar

module.exports = ({ db, verbinding, statements, auditMotor, mutaties, voorcheck, merge3,
  uitStore, naarStore, laatsteJson, toegepast, bevestigNoop }) => {
  const saveplan = maakSaveplan({ db, mutaties, voorcheck });
  /* Een periodieke volledige vangrail dekt toekomstige onbekende mutatievormen;
     geraakte collecties en geld gaan meteen. */
  const VOLLEDIG_MS = Number(process.env.RTG_SQLITE_VOLLEDIG_MS || 2000);
  let volledigTimer = null;
  function planVolledig() {
    if (volledigTimer || !(VOLLEDIG_MS > 0)) return;
    /* De vangrail is van niemand: hij bewaart het werk van ALLE verzoeken en
       start dus in de nulcontext, niet in die van het verzoek dat hem plande
       (Fase 2, I4; ../lib/losvanverzoek.js). */
    volledigTimer = losVanVerzoek(setTimeout, () => {
      volledigTimer = null;
      try { bewaar(false, undefined, [], true); } catch (e) { console.warn('[db] SQLite-vangrail mislukt:', e.message); }
    }, VOLLEDIG_MS);
    if (volledigTimer.unref) volledigTimer.unref();
  }

  function saveSqlite(force, sleutels, extraAudit = [], duurzaam = false) {
    /* Een gerichte save noemt bestaande collecties. Een tikfout of een lege lijst
       zou anders stil niets bewaren en toch slagen. */
    if (sleutels !== undefined && (!Array.isArray(sleutels) || (!sleutels.length && !extraAudit.length) ||
        sleutels.some(k => typeof k !== 'string' || !Object.hasOwn(db.data, k))))
      throw new TypeError('Een gerichte save vereist bestaande collecties');
    if (duurzaam) return require('./sqlite-duurzaam')(verbinding(),
      () => bewaar(true, sleutels, extraAudit, false, true), bevestigNoop);
    return bewaar(force, sleutels, extraAudit, false);
  }
  saveSqlite.stopVangrail = () => { if (volledigTimer) { clearTimeout(volledigTimer); volledigTimer = null; } };
  /* Een duurzame commit plant zelf geen vangrail (hij loopt met force). Wie hem
     gericht maakt op wat de tracker aanwees, plant de volledige naronde hier
     alsnog: zie ./bundelbereik.js. */
  saveSqlite.planVangrail = planVolledig;

  function bewaar(force, sleutels, extraAudit, vangrail, duurzaam = false) {
    const kvdb = verbinding();
    const audits = auditMotor(), doos = audits.doos();
    const auditOps = [...audits.vervangingen(db.data), ...(doos?.auditOps || []), ...extraAudit];
    const auditSleutels = new Set(auditOps.map(op => op.naam));
    const overslaan = k => auditSleutels.has(k) || audits.bezit(db.data, k) || audits.beheert(k);
    const { gewijzigd, verwijderd, nagekeken, uitgesteld } =
      saveplan(force, vangrail, laatsteJson, { sleutels, overslaan });
    if (uitgesteld) voorcheck.planNaronde(saveSqlite);
    if (!force && !vangrail) planVolledig();
    /* Niets te schrijven is iets anders dan niet geschreven; beide gaven hier
       `undefined`, en de duurzame bundel las dat als verlies -- zie duurzaam.js.
       Alleen zonder uitgesteld werk is elke collectie ook echt nagekeken. */
    const geenWerk = !gewijzigd.length && !verwijderd.length && !auditOps.length;
    if (geenWerk && !duurzaam) {
      mutaties.bevestig(nagekeken);
      return { alGelijk: !uitgesteld, collecties: [] };
    }
    const { bump, huidig, versie, lees, up, weg, barriere } = statements();
    const vastgelegd = [], weggeschreven = [], overgenomenGrafstenen = [], samengevoegd = [];
    let auditResultaten = [], auditSnapshots;
    kvdb.exec('BEGIN IMMEDIATE'); // pak meteen de schrijflock, zodat de versie en de merge kloppen
    try {
      for (const [k, jOns] of gewijzigd) {
        let j = jOns;
        /* De oude inhoud is alleen nodig bij een externe wijziging. Haal voor
           eigen versies geen grote JSON/ciphertext naar JS om die weg te gooien.
           Beide lezingen vallen onder hetzelfde BEGIN IMMEDIATE-schrijfslot. */
        const rij = versie.get(k);
        if (rij && rij.deleted) {
          /* Delete-wins ook wanneer DIT proces de grafsteen bij load() al heeft
             toegepast. Na een herstart zetten de vormdefaults ontbrekende
             collecties namelijk weer als lege container in RAM; de eerstvolgende
             gewone save mag dat niet lezen als een bewuste herschepping. Alleen
             bewerkCollectieSqlite mag onder hetzelfde DB-slot vanaf de lege basis
             en na een echte mutatie de grafsteen vervangen. */
          overgenomenGrafstenen.push({ k, ver: Number(rij.ver) });
          continue;
        }
        // Schreef een ander proces deze collectie ondertussen? Voeg per item samen
        // in plaats van hun wijzigingen te overschrijven.
        if (rij && rij.ver > (toegepast.get(k) || 0)) {
          const base = laatsteJson.has(k) ? JSON.parse(laatsteJson.get(k)) : undefined;
          const samen = merge3(base, db.data[k], JSON.parse(uitStore(lees.get(k).val)), melder(k), undefined, k);
          j = JSON.stringify(samen);
          // Ook RAM en de voorcheck mogen de merge pas na COMMIT zien; een
          // later conflict of schrijffout rolt alle voorbereide merges terug.
          samengevoegd.push([k, samen, j.length]);
        }
        bump.run();
        const v = huidig.get().v;
        up.run(k, naarStore(j, k), v);
        vastgelegd.push([k, j, v]);
      }
      for (const k of verwijderd) {
        bump.run();
        const v = huidig.get().v;
        weg.run(k, v);
        weggeschreven.push([k, v]);
      }
      // map en geen push: een index-setter ERBIJ krijgt geen resultaat.
      auditResultaten = auditOps.map(op => audits.pasToe(op));
      auditSnapshots = audits.publicaties(auditResultaten);
      // Ook een herhaalde auditopdracht kan netto niets schrijven. Een fysieke
      // tik maakt FULL-COMMIT dan werkelijk een WAL-barrière, zonder checkpoint.
      if (duurzaam) require('./sqlite-barriere').tikDuurzameBarriere(barriere);
      kvdb.exec('COMMIT');
    } catch (e) {
      try { kvdb.exec('ROLLBACK'); } catch (x) {}
      for (const [k] of gewijzigd) voorcheck.vergeet(k);
      throw e;
    }
    for (const [k, waarde, lengte] of samengevoegd) {
      db.data[k] = waarde; voorcheck.onthoud(k, lengte, waarde);
    }
    for (const [k, j, v] of vastgelegd) { laatsteJson.set(k, j); toegepast.set(k, v); }
    for (const [k, v] of weggeschreven) { laatsteJson.delete(k); toegepast.set(k, v); voorcheck.vergeet(k); }
    for (const x of overgenomenGrafstenen) {
      delete db.data[x.k];
      laatsteJson.delete(x.k);
      toegepast.set(x.k, x.ver);
      voorcheck.vergeet(x.k);
      mutaties.vergeet(x.k);
    }
    audits.naCommit(auditResultaten, doos, auditSnapshots);
    mutaties.bevestig(nagekeken);
    /* `collecties`: wat deze commit werkelijk schreef. Het verraad richt er zijn
       dood na de commit op (server/lib/verraad.js, RTG_VERRAAD_DOEL). */
    return { alGelijk: geenWerk && !uitgesteld, committed: true, collecties: [...new Set([...vastgelegd.map(([k]) => k),
      ...weggeschreven.map(([k]) => k), ...auditOps.map(op => op.naam)])] };
  }
  return saveSqlite;
};
