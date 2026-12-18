'use strict';
/* De SQLite-save: plan, één transactie, en pas NA de commit publiceren.

   Het plan (./sqlite-saveplan.js) kiest de collecties die de mutatietracker
   aanwees, plus geld en een periodieke volledige vangrail voor onbekende
   mutatievormen. Collecties, tombstones en de auditrijen van ./audit-sqlite.js
   gaan samen in dezelfde `BEGIN IMMEDIATE ... COMMIT`; laatsteJson, versies en
   trackergeneraties worden pas bevestigd als die commit werkelijk geslaagd is.
   Met `duurzaam` loopt dezelfde save onder FULL-sync (./sqlite-duurzaam.js).
   Deelrijen: eerst rijen, dan de kopregel (./sqlite-deelrijen.js). */
const maakSaveplan = require('./sqlite-saveplan');
const deelrijen = require('./deelrijen');
const zijkant = require('./sqlite-deelrijen');
const { losVanVerzoek } = require('../lib/losvanverzoek');
const { melder } = require('./botsing'); // C6: een botsing is hoorbaar

module.exports = ({ db, verbinding, statements, auditMotor, mutaties, voorcheck, merge3,
  uitStore, naarStore, laatsteJson, toegepast, deelMemo, bevestigNoop }) => {
  const saveplan = maakSaveplan({ db, mutaties, voorcheck, deelMemo });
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
    const vastgelegd = [], weggeschreven = [], overgenomenGrafstenen = [];
    const auditResultaten = [];
    let auditSnapshots;
    kvdb.exec('BEGIN IMMEDIATE'); // pak meteen de schrijflock, zodat de versie en de merge kloppen
    try {
      for (let [k, j, p] of gewijzigd) {
        let m = deelMemo.get(k);
        const ser = lid => mutaties.serialiseerVoorOpslag(lid, k);
        /* De oude inhoud is alleen nodig bij een externe wijziging. Haal voor
           eigen versies geen grote JSON/ciphertext naar JS om die weg te gooien.
           Beide lezingen vallen onder hetzelfde BEGIN IMMEDIATE-schrijfslot. */
        const rij = versie.get(k);
        // zonder kv-rij is kv_deel onbekend: alles opnieuw
        if (p && !rij && m) p = deelrijen.plan(k, mutaties.ruwVoorOpslag(db.data[k]), m = undefined, ser);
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
        if (rij && rij.ver > (toegepast.get(k) || 0) && deelrijen.geregistreerd(k)) {
          ({ j, p, m } = zijkant.samenvoeg({ kvdb, db, k, p, m, laatsteJson, merge3, ser, voorcheck }));
        } else if (rij && rij.ver > (toegepast.get(k) || 0)) {
          const base = laatsteJson.has(k) ? JSON.parse(laatsteJson.get(k)) : undefined;
          const samen = merge3(base, db.data[k], JSON.parse(uitStore(lees.get(k).val)), melder(k));
          db.data[k] = samen;
          j = JSON.stringify(samen);
          // na een merge is de collectie een ANDER object: de maten van de
          // voorcheck horen bij deze nieuwe inhoud, niet bij die van voor de merge
          voorcheck.onthoud(k, j.length, samen);
        }
        bump.run();
        const v = huidig.get().v;
        if (p) { deelrijen.schrijf(kvdb, p); j = deelrijen.maakKop(v, p.delen); up.run(k, j, v); }
        else up.run(k, naarStore(j), v);
        vastgelegd.push([k, j, v, p, m]);
      }
      for (const k of verwijderd) {
        bump.run();
        const v = huidig.get().v;
        if (deelrijen.geregistreerd(k)) deelrijen.wis(kvdb, k);
        weg.run(k, v);
        weggeschreven.push([k, v]);
      }
      for (const op of auditOps) auditResultaten.push(audits.pasToe(op));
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
    for (const [k, j, v, p, m] of vastgelegd) { laatsteJson.set(k, j); toegepast.set(k, v); if (p) deelMemo.set(k, deelrijen.bevestig(m, p)); }
    for (const [k, v] of weggeschreven) { laatsteJson.delete(k); deelMemo.delete(k); toegepast.set(k, v); voorcheck.vergeet(k); }
    for (const x of overgenomenGrafstenen) {
      delete db.data[x.k];
      laatsteJson.delete(x.k); deelMemo.delete(x.k);
      toegepast.set(x.k, x.ver);
      voorcheck.vergeet(x.k);
      mutaties.vergeet(x.k);
    }
    audits.naCommit(auditResultaten, doos, auditSnapshots);
    mutaties.bevestig(nagekeken);
    zijkant.orakel(vastgelegd, kvdb, db, mutaties);
    /* `collecties`: wat deze commit werkelijk schreef. Het verraad richt er zijn
       dood na de commit op (server/lib/verraad.js, RTG_VERRAAD_DOEL). */
    return { alGelijk: geenWerk && !uitgesteld, committed: true, collecties: [...new Set([...vastgelegd.map(([k]) => k),
      ...weggeschreven.map(([k]) => k), ...auditOps.map(op => op.naam)])] };
  }
  return saveSqlite;
};
