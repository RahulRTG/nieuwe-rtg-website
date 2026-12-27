/* De naam van een personeelslid, in de kluis.

   supplier_staff hield de echte naam van medewerkers leesbaar, naast hun member_id:
   in rtg.db, in de PostgreSQL-spiegel en dus in elke back-up. Wie bij een van die
   drie kon, voerde een codenaam via de werkplek terug op een mens, en dat is precies
   wat de scheiding tussen codenaam en kluis moet voorkomen. De naam staat nu
   gezegeld aan zijn eigen rij (./gebonden), op dezelfde sleutelring als de
   ledennamen.

   Alles in deze laag dat personeel leest of schrijft gaat hierlangs. `open` geeft de
   rij zoals aanroepers haar altijd zagen, met een leesbare naam; `geschreven` sluit
   elke schrijfactie af. Alleen de spiegel (./mirror, rawStaff) leest met opzet de
   kale rij: PostgreSQL hoort de gezegelde waarde te krijgen. */
'use strict';
const S = require('./state');
const gebonden = require('./gebonden');
const mirror = require('./mirror');

const TABEL = 'supplier_staff';
const zegel = (id, naam) => gebonden.zegel('name', id, naam, TABEL);

/* Een naam die niet opengaat -- een verplaatste waarde, een sleutel die ontbreekt --
   wordt een neutrale aanduiding en nooit het blob zelf: dat zou in een rooster of op
   een bon terechtkomen. Hoeveel het er zijn zegt `npm run kluisbeheer`. */
function open(rij) {
  if (!rij || rij.name == null) return rij || null;
  const naam = gebonden.lees('name', rij, TABEL);
  rij.name = naam == null ? 'Medewerker ' + rij.id : naam;
  return rij;
}

/* Na elke schrijfactie op een rij: is de naam nog leesbaar of zit hij op een oude
   sleutel, dan gaat hij nu mee. Binnen een productieverzoek is dat dezelfde werkkopie
   als de schrijfactie zelf, dus de spiegel krijgt beide in een commit. */
function geschreven(id) {
  require('./onderhoud').herzegel(S.huidigeDb(), id, TABEL);
  mirror.markStaff(id);
}

/* Een nieuwe rij. Het zegel hoort aan het rij-id en zonder PostgreSQL deelt SQLite dat
   pas bij de INSERT uit; de naam gaat er daarom in een tweede zin in, in hetzelfde
   savepoint. Zo staat hij op geen enkel moment leesbaar op schijf en laat een crash
   ertussen geen rij zonder naam achter. `kolommen` en `waarden` zijn de overige. */
function voegToe(naam, kolommen, waarden) {
  const plekken = waarden.map(() => ', ?').join('');
  let id = mirror.nieuwId();
  if (id != null) {
    S.zin(`INSERT INTO supplier_staff (id, name, ${kolommen}) VALUES (?, ?${plekken})`).run(id, zegel(id, naam), ...waarden);
  } else {
    const db = S.huidigeDb();
    db.exec('SAVEPOINT personeelsplek');
    try {
      id = S.zin(`INSERT INTO supplier_staff (name, ${kolommen}) VALUES (''${plekken})`).run(...waarden).lastInsertRowid;
      S.zin('UPDATE supplier_staff SET name = ? WHERE id = ?').run(zegel(id, naam), id);
      db.exec('RELEASE personeelsplek');
    } catch (e) {
      try { db.exec('ROLLBACK TO personeelsplek; RELEASE personeelsplek'); } catch (x) {}
      throw e;
    }
  }
  mirror.markStaff(id);
  return id;
}

module.exports = { open, geschreven, voegToe };
