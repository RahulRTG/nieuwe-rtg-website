'use strict';
/* Rijopslag voor auditjournalen; import, wissing en retentie zijn
   transacties; geen tweede blobschrijver naast deze eigenaar.

   db.data[naam] telt alleen als eigen veld (migratiebron, save) en komt er
   via zetEigen (./audit-publicatie.js): een setter ERBIJ op Object.prototype
   voor die naam loopt niet; bij een eigen accessor gooit plaats.

   Met RTG_ENC_KEY gaat elke rij door kluis.ontsleutel (Decipheriv, Buffer):
   een haak daarop (een setter `_options` op EventEmitter.prototype), die
   ongemoeid() niet ziet, kan een andere tekst in de projectie leggen. DE
   GRENS VAN DE LAAG (./audit-vorm.js, ook wat erbuiten valt) geldt
   alleen zonder sleutel. Open: een toJSON ERBIJ bij het schrijven bepaalt de
   opgeslagen tekst (pasToe) en wat zegel en keten-hash zien, en kan de
   vergelijking in vervangingen() en open() (lokaal werk) gelijk maken. */
const vorm = require('./audit-vorm'), ingang = require('./audit-ingang');

module.exports = ({ db, kv, decode, encode, bump }) => {
  kv.exec('CREATE TABLE IF NOT EXISTS audit_meta (naam TEXT PRIMARY KEY, versie INTEGER NOT NULL, epoch INTEGER NOT NULL, kop INTEGER NOT NULL, totaal INTEGER NOT NULL, extra TEXT NOT NULL)');
  kv.exec('CREATE TABLE IF NOT EXISTS audit_rij (naam TEXT NOT NULL, nr INTEGER NOT NULL, waarde TEXT NOT NULL, PRIMARY KEY(naam,nr))');
  require('./audit-compat').bewaak(kv);
  const q = {
    meta: kv.prepare('SELECT * FROM audit_meta WHERE naam=?'),
    versie: kv.prepare('SELECT versie FROM audit_meta WHERE naam=?'), // bestaat en de gelijke versie
    metas: kv.prepare('SELECT naam FROM audit_meta'),
    bron: kv.prepare('SELECT val FROM kv WHERE key=?'),
    zetMeta: kv.prepare('INSERT INTO audit_meta VALUES(?,?,?,?,?,?) ON CONFLICT(naam) DO UPDATE SET versie=excluded.versie,epoch=excluded.epoch,kop=excluded.kop,totaal=excluded.totaal,extra=excluded.extra'),
    rij: kv.prepare('INSERT INTO audit_rij VALUES(?,?,?)'),
    kop: kv.prepare('SELECT waarde FROM audit_rij WHERE naam=? ORDER BY nr DESC'),
    staart: kv.prepare('SELECT MIN(nr) AS nr FROM audit_rij WHERE naam=?'),
    vanaf: kv.prepare('SELECT nr,waarde FROM audit_rij WHERE naam=? AND nr>? ORDER BY nr'),
    weg: kv.prepare('DELETE FROM audit_rij WHERE naam=?'),
    snoei: kv.prepare('DELETE FROM audit_rij WHERE naam=? AND nr<=?'),
    wegBron: kv.prepare('DELETE FROM kv WHERE key=?')
  };
  const cache = new Map();
  const { publicaties, naCommit, plaats, publiceer, resultaat: publiceerResultaat } = require('./audit-publicatie')({ db, cache, leesBinnen });
  const projectie = require('./audit-stukken')(require('./audit-projectie')()); // in stukken
  let context = () => null;
  const eigen = (d, naam) => d && Object.hasOwn(d, naam) ? d[naam] : undefined;
  function metaZet(m) { q.zetMeta.run(m.naam, m.versie, m.epoch, m.kop, m.totaal, m.extra); }
  function transaction(werk, begin = 'BEGIN IMMEDIATE') {
    kv.exec(begin);
    try { const uit = werk(); kv.exec('COMMIT'); return uit; }
    catch (e) { try { kv.exec('ROLLBACK'); } catch (x) {} throw e; }
  }
  function vervang(naam, waarde, oud) {
    const spec = vorm.eis(naam), lijst = vorm.rijen(naam, waarde);
    const volgorde = spec.omgekeerd ? [...lijst].reverse() : lijst;
    const m = { naam, versie: (oud?.versie || 0) + 1, epoch: (oud?.epoch || 0) + 1,
      kop: volgorde.length, totaal: Math.max(oud?.totaal || 0, vorm.totaal(naam, waarde)), extra: encode(JSON.stringify(vorm.extra(naam, waarde))) };
    q.weg.run(naam);
    for (let i = 0; i < volgorde.length; i++) q.rij.run(naam, i + 1, encode(JSON.stringify(volgorde[i])));
    metaZet(m); q.wegBron.run(naam); bump();
  }
  function open(naam) {
    vorm.eis(naam);
    if (!q.meta.get(naam)) {
      if (!db.writable) throw new Error('Alleen een schrijfbaar proces mag auditrijen migreren.');
      transaction(() => {
      if (q.meta.get(naam)) return;
      const bron = q.bron.get(naam);
      const waarde = bron ? JSON.parse(decode(bron.val)) : eigen(db.data, naam);
      vorm.rijen(naam, waarde); // valideer vóór de leeg-standaard, ook opgeslagen null
      if (naam === 'securityLog' && bron) {
        // Geen lokaal werk wegdrukken, flushen of mergen: beide beelden
        // blijven intact tot de eigenaar bewaart of opnieuw inleest.
        const lokaal = eigen(db.data, naam);
        if (lokaal === undefined || JSON.stringify(waarde) !== JSON.stringify(lokaal))
          throw new Error('securityLog heeft openstaand lokaal werk vóór de rijmigratie.');
      }
      vervang(naam, waarde || vorm.pak(naam, [], 0, {}), null);
      });
      cache.delete(naam); // weer versie 1: een oude lezing is geen basis
    }
    vernieuw(naam); return naam;
  }
  // Metadata en rijen uit dezelfde snapshot; de cache pas erna.
  function leesBinnen(naam, vers) {
    const m = q.meta.get(naam); if (!m) return null;
    const oud = cache.get(naam);
    if (!vers && projectie.vast(oud, naam, m)) return oud;
    // Verder alleen op het beeld van de gecachte lezing van dit journaal en
    // epoch, en de kop van toen (herkomst, ./audit-stukken.js); anders SQL.
    const h = projectie.van(oud?.waarde, m), gelijkEpoch = h !== null;
    const nieuw = q.vanaf.all(naam, gelijkEpoch ? h.kop : 0).map(r => {
      const tekst = decode(r.waarde);
      JSON.parse(tekst); // ongeldige JSON faalt binnen de snapshot
      return { nr: r.nr, tekst };
    });
    const spec = vorm.eis(naam), vanaf = q.staart.get(naam).nr;
    const beeld = projectie.volgende(gelijkEpoch ? h.beeld : null, nieuw, vanaf);
    const lijst = projectie.lijst(beeld, spec.omgekeerd);
    // root en pending eigen data (naCommit).
    return ingang(m, beeld, projectie.merk(vorm.alleenLezen(vorm.pak(naam, lijst, m.totaal, JSON.parse(decode(m.extra))), 1), beeld, m));
  }
  function vernieuw(naam) {
    // Gelijke versie (vast()): een SELECT is zelf een snapshot, geen BEGIN.
    // Anders geen tweede vast() (rijen: 'vooruit, dan de echte').
    const c = cache.get(naam), w = projectie.vast(c, naam, c && q.versie.get(naam));
    if (w) { publiceer(naam, c); return w; }
    const nieuw = transaction(() => leesBinnen(naam, 1), 'BEGIN');
    publiceer(naam, nieuw);
    return nieuw?.waarde;
  }
  function view(naam) {
    const doos = context();
    return (doos?.open && doos.auditViews?.get(naam)) || vernieuw(naam);
  }
  function bezit(data, naam) {
    const c = cache.get(naam);
    if (!c || eigen(data, naam) !== c.waarde) return false;
    c.root = data; return true;
  }
  function vervangingen(data) {
    let uit = null; // een stapel pas als er iets te vervangen is; geen push (./audit-poort.js)
    for (const [naam, c] of cache) {
      if (bezit(data, naam)) continue;
      const waarde = eigen(data, naam) ?? vorm.pak(naam, [], c.meta.totaal, {});
      if (JSON.stringify(waarde) === JSON.stringify(c.waarde)) { plaats(data, naam, c.waarde); c.root = data; continue; }
      const verwacht = c.pending?.root === data && c.pending?.waarde === eigen(data, naam) ? c.pending.versie : c.meta.versie;
      (uit ||= vorm.stapel()).leg({ naam, type: 'vervang', verwacht, waarde: vorm.kopie(waarde), resultaat: {} });
    }
    return uit ? uit.af() : [];
  }
  function pasToe(op) {
    const m = q.meta.get(op.naam); if (!m) throw new Error('Auditjournaal is niet geopend.');
    if (op.type === 'append') {
      let top = null;
      for (const r of q.kop.iterate(op.naam)) {
        const waarde = JSON.parse(decode(r.waarde));
        if (!op.kopTest || op.kopTest(waarde)) { top = waarde; break; }
      }
      const rij = op.maak(top, m.totaal);
      if (rij && typeof rij.then === 'function') throw new Error('Auditbewerker moet synchroon zijn.');
      const veilig = vorm.kopie(rij);
      q.rij.run(op.naam, m.kop + 1, encode(JSON.stringify(veilig)));
      q.snoei.run(op.naam, m.kop + 1 - vorm.eis(op.naam).max);
      metaZet({ ...m, versie: m.versie + 1, kop: m.kop + 1, totaal: m.totaal + 1 });
      bump(); return { op, resultaat: veilig };
    }
    if (op.type === 'vervang' && op.verwacht !== m.versie) throw new Error('Auditprojectie is verouderd; ververs voor vervanging.');
    const waarde = op.type === 'vervang' ? op.waarde : vorm.kopie(leesBinnen(op.naam).waarde);
    const resultaat = op.type === 'rewrite' ? op.werk(waarde) : {};
    if (resultaat && typeof resultaat.then === 'function') throw new Error('Auditbewerker moet synchroon zijn.');
    vervang(op.naam, waarde, m); return { op, resultaat };
  }
  // de bundel, voorlopig in een doos (./audit-stage.js)
  const stage = require('./audit-stage')({ projectie, view, publiceerResultaat });
  function snapshots() { return q.metas.all().map(({ naam }) => [naam, leesBinnen(naam)]); }
  function publiceerSnapshots(lijst) { for (const [naam, nieuw] of lijst) publiceer(naam, nieuw); }
  function laad(data, lijst) {
    for (const [naam, nieuw] of lijst) { plaats(data, naam, nieuw.waarde); nieuw.root = data; cache.set(naam, nieuw); }
    return data;
  }
  function poll() { publiceerSnapshots(require('./sqlite-poll').snapshot(kv, snapshots)); }
  return { open, view, bezit, vervangingen, pasToe, stage, publicaties, naCommit, laad, poll, snapshots, publiceerSnapshots,
    bestaat: naam => Boolean(q.versie.get(naam)), beheert: naam => cache.has(naam),
    context: fn => { context = fn; }, doos: () => { const d = context(); return d?.committen ? d : null; } };
};
