/* Accounts, deel "onderhoud": het beheer van de identiteitskluis.

   ./gebonden doet de crypto (zegelen en gebonden lezen). Dit deel doet wat je
   ERMEE moet kunnen: rijen herzegelen, een bestaande installatie migreren, de
   stand opnemen, de kluissleutel roteren en de resten van oude waarden opruimen.

   Afgesplitst omdat het een ander onderwerp is dan de binding zelf -- en omdat
   ./gebonden er anders over de 10 KB van keuringsregel 13 heen ging. */
const crypto = require('crypto');
const S = require('./state');
const g = require('./gebonden');

const TABELLEN = g.TABELLEN;

/* WAAROM HIER GEEN S.zin() STAAT.
   De rest van de accounts-laag haalt zijn statements uit de zinnencache in
   ./state, omdat prepare op het warme pad bijna een tiende van de rekentijd
   kostte. Dit bestand doet daar bewust niet aan mee, om twee redenen:

   1. de SQL wordt hier SAMENGESTELD. herzegel() bouwt de SET-lijst uit de kolommen
      die deze rij toevallig nodig heeft: dat zijn 2^n verschillende zinnen. Een
      cache op de tekst zou daar ongemerkt vol mee lopen, en een cache die groeit
      met je gegevens is een lek met een nette naam.
   2. dit is geen warm pad. Migreren, de stand opnemen en roteren gebeuren met de
      hand of bij het opstarten, een keer per rij, niet per verzoek. Er valt hier
      niets te winnen dat de eerste reden waard is.

   De statements die WEL constant zijn ('SELECT id FROM ' + tabel) zouden veilig te
   cachen zijn, maar dan zou dit bestand twee regels volgen in plaats van een, en
   dat is de duurdere fout. */
function haalRij(db, id, tabel) {
  return db.prepare('SELECT * FROM ' + tabel + ' WHERE id = ?').get(id);
}

/* Wat er in een rij nog verzegeld moet worden, als { kolom: waarde }; leeg als hij
   klaar is. Los van de database, want scripts/lib/kluisbeheer-pg.js doet hetzelfde
   met rijen uit PostgreSQL.

   Een kolom die niet opengaat laten we met opzet staan: herzegelen mag nooit
   gegevens vernietigen (dezelfde regel als de sleutelrotatie in de Rust-kluis). */
function nieuweWaarden(rij, tabel) {
  const uit = {};
  for (const kolom of TABELLEN[tabel]) {
    if (rij[kolom] == null) continue;
    const r = g.leesMet(kolom, rij, tabel);
    if (r == null) continue;                    // onleesbaar: niet aanraken
    if (r.gebonden && r.idx === 0) continue;    // al gebonden EN op de actieve sleutel
    uit[kolom] = g.zegel(kolom, rij.id, r.tekst, tabel);
  }
  return uit;
}

/* Herzegel alle kluiskolommen van een rij, gebonden aan haar id en met de ACTIEVE
   sleutel. Drie rollen:

   1. na een INSERT, want dan is het id pas bekend (SQLite deelt het uit). Tussen
      de INSERT en dit moment staat de rij er ongebonden -- versleuteld, dus geen
      leesbare gegevens -- en een crash ertussen laat een leesbare rij achter die
      bij de eerstvolgende schrijfactie alsnog gebonden raakt. De terugvalweg voor
      oude vormen is hier dus ook de crash-veiligheid.
   2. als migratie voor bestaande, nog ongebonden rijen; de personeelsnaam doet dat
      bij elke schrijfactie op zijn rij (./staff-naam.js).
   3. na een sleutelrotatie, om een rij naar de nieuwe sleutel te tillen.

   De oude waarde staat in de UPDATE. Het commando is een ander proces dan de app;
   schrijft die intussen, dan blijft staan wat hij schreef.
   Geeft het aantal herzegelde kolommen terug. */
function herzegel(db, id, tabel = g.TABEL) {
  const rij = haalRij(db, id, tabel);
  const nieuw = rij ? nieuweWaarden(rij, tabel) : {};
  const zet = Object.keys(nieuw);
  if (!zet.length) return 0;
  const r = db.prepare('UPDATE ' + tabel + ' SET ' + zet.map(k => k + ' = ?').join(', ') +
    ' WHERE id = ?' + zet.map(k => ' AND ' + k + ' = ?').join('')).run(...Object.values(nieuw), id, ...zet.map(k => rij[k]));
  return r.changes ? zet.length : 0;
}

/* Migreer alle tabellen: herzegel elke rij die nog werk nodig heeft. Veilig om
   vaker te draaien (een rij die al klaar is wordt overgeslagen).

   NIET VOOR EEN INSTALLATIE OP POSTGRESQL. Daar is rtg.db een cache, en een rij die
   alleen lokaal is herzegeld wijkt af van de gedeelde: elk volgend verzoek op die
   rij strandt dan op PG_REQUEST_CONFLICT. Daarvoor is scripts/lib/kluisbeheer-pg.js. */
function migreer(db) {
  let rijen = 0, kolommen = 0;
  for (const tabel of Object.keys(TABELLEN)) {
    for (const { id } of db.prepare('SELECT id FROM ' + tabel).all()) {
      const n = herzegel(db, id, tabel);
      if (n) { rijen++; kolommen += n; }
    }
  }
  return { rijen, kolommen };
}

/* De stand. Drie tellingen die je uit elkaar moet houden:

     gebonden     de rij zit aan zijn id vast (en `oudeSleutel` zegt of dat nog op
                  een pre-rotatie sleutel is)
     ongebonden   leesbaar, maar nog in een oude vorm -- herzegelen lost dat op
                  (`plat` zegt hoeveel daarvan helemaal niet versleuteld zijn)
     onleesbaar   gaat met geen enkele sleutel open. Dat is GEEN migratieachterstand
                  maar een signaal: een verkeerde sleutel, of een blob die iemand
                  heeft verplaatst. Herzegelen raakt die rijen niet aan, dus ze
                  blijven staan tot iemand ernaar kijkt.

   Rijen zonder enkele kluiswaarde tellen niet mee; daar valt niets te binden. */
function tel(som, rijen, tabel) {
  for (const r of rijen) {
    som.rijen++;
    const gevuld = TABELLEN[tabel].filter(k => r[k] != null);
    if (!gevuld.length) continue;
    const gelezen = gevuld.map(k => g.leesMet(k, r, tabel));
    if (gelezen.some(x => x == null)) { som.onleesbaar++; continue; }
    if (!gelezen.every(x => x.gebonden)) {
      som.ongebonden++;
      if (gelezen.some(x => x.idx === -1)) som.plat++;
      continue;
    }
    som.gebonden++;
    if (gelezen.some(x => x.idx !== 0)) som.oudeSleutel++;
  }
  return som;
}
const legeStand = () => ({ rijen: 0, gebonden: 0, ongebonden: 0, plat: 0, onleesbaar: 0, oudeSleutel: 0,
  sleutels: g.ring().length });
function stand(db) {
  const som = legeStand();
  for (const tabel of Object.keys(TABELLEN))
    tel(som, db.prepare('SELECT id, ' + TABELLEN[tabel].join(', ') + ' FROM ' + tabel).all(), tabel);
  return som;
}

/* DE RESTEN VAN EEN OUDE WAARDE. SQLite wist niet wat het overschrijft: de oude tekst
   blijft staan in de vrije ruimte van het bestand en in de WAL, en een back-up neemt
   die ruimte mee. secure_delete (./index.js) haalt het meeste weg, maar niet wat
   achterblijft als SQLite rijen over pagina's verdeelt: gemeten 24 van de 2000. Een
   VACUUM bouwt het bestand opnieuw op zonder resten; daarna moet de WAL leeg.
   false = een ander proces hield de WAL vast, dus dan is het nog niet weg. */
function ruimOp(db) {
  db.exec('VACUUM');
  return Number(db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get().busy) === 0;
}

/* ---------- sleutelrotatie ----------

   Een gecompromitteerde kluissleutel moet te vervangen zijn zonder de gegevens te
   verliezen. Dat gaat zo (een app die al draait kent de nieuwe sleutel pas na een
   herstart; hoe je dat plant staat in scripts/kluisbeheer.js):

     1. een verse sleutel VOORAAN in de ring (die wordt de actieve);
     2. de ring EERST duurzaam naar schijf, vóór er iets is hersleuteld -- zo wijst
        elk blob altijd naar een sleutel die op schijf staat, ook als het proces er
        middenin omvalt. Dezelfde ordening als motor/src/kluis.rs;
     3. daarna rij voor rij herzegelen naar de nieuwe sleutel.

   Crasht stap 3 halverwege, dan staat een deel op de nieuwe en een deel op de oude
   sleutel. Dat is niet erg: lezen probeert de hele ring, en opnieuw draaien maakt
   het af.

   Wat NIET meeroteert: de zoek-hashes op e-mail en telefoon. Die zijn een HMAC met
   de oorspronkelijke sleutel en staan als opzoeksleutel in de database. Zouden ze
   meebewegen, dan kon niemand meer op zijn e-mailadres inloggen -- en halverwege
   een rotatie zou de helft van de leden buitenstaan. Die sleutel blijft dus gepind
   (S.VAULT, zie ./state) en de rotatie raakt alleen de versleuteling. */
function nieuweSleutel(schrijfRing) {
  if (typeof schrijfRing !== 'function') {
    throw new Error('roteer heeft schrijfRing nodig: de ring moet eerst duurzaam op schijf.');
  }
  const nieuweRing = [crypto.randomBytes(32)].concat(g.ring());
  schrijfRing(nieuweRing);        // stap 2: eerst duurzaam, dan pas hersleutelen
  S.RING = nieuweRing;
  return nieuweRing.length;
}
function roteer(db, { schrijfRing } = {}) {
  const sleutels = nieuweSleutel(schrijfRing);
  return Object.assign({ sleutels }, migreer(db));
}

module.exports = { herzegel, migreer, stand, roteer, ruimOp, nieuweSleutel, nieuweWaarden, tel, legeStand, TABELLEN };
