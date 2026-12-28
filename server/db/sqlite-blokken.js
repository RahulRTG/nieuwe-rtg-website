/* De drie kv-statements van ./sqlite.js, met grote geldlijsten in blokken
   (./kv-delen.js). Buiten dit bestand ziet niemand het verschil: lees geeft de
   hele tekst, up krijgt de hele tekst, weg laat niets achter. Voor elke andere
   collectie gaan de kolomwaarden er ongewijzigd door.

   Lezen kan altijd. SCHRIJVEN in blokken staat achter RTG_OPSLAG_BLOKKEN=1:
   eerst moet elke server blokken kunnen lezen. Staat de schakelaar uit, dan
   zet de eerstvolgende schrijf de lijst weer als een geheel in kv. */
'use strict';
const D = require('./kv-delen');
const LIJSTEN = new Set(['facturen', 'payIdem', 'payIdemAfdruk']);

/* De leesbare tekst van zo'n lijst; versleuteld wordt hier, per blok. */
const aan = () => process.env.RTG_OPSLAG_BLOKKEN === '1';
class Tekst { constructor(json) { this.json = json; } }

module.exports = ({ kv, versleutel, ontsleutel }) => {
  const rauw = {
    lees: kv.prepare('SELECT val, ver, deleted FROM kv WHERE key = ?'),
    up: kv.prepare('INSERT INTO kv(key,val,ver,deleted) VALUES(?,?,?,0) ON CONFLICT(key) DO UPDATE SET val=excluded.val, ver=excluded.ver, deleted=0'),
    weg: kv.prepare('INSERT INTO kv(key,val,ver,deleted) VALUES(?,NULL,?,1) ON CONFLICT(key) DO UPDATE SET val=NULL, ver=excluded.ver, deleted=1'),
    blok: kv.prepare('SELECT val FROM kv_blok WHERE key = ? AND naam = ?'),
    zet: kv.prepare('INSERT INTO kv_blok(key,naam,val) VALUES(?,?,?)'),
    wis: kv.prepare('DELETE FROM kv_blok WHERE key = ? AND naam = ?'),
    leeg: kv.prepare('DELETE FROM kv_blok WHERE key = ?')
  };
  const standen = new Map(); // collectie -> laatst gelezen of geschreven stand

  function inhoud(k, val) {
    const tekst = ontsleutel(val);
    if (!D.isOpgave(tekst)) { standen.delete(k); return tekst; }
    const stand = D.lees(tekst, standen.get(k), namen => new Map(namen.map(naam => {
      const rij = rauw.blok.get(k, naam);
      return [naam, rij && ontsleutel(rij.val)];
    })));
    standen.set(k, stand);
    return stand.json;
  }
  /* Wat er nu ligt, uit de database en niet uit het geheugen: een
     teruggedraaide transactie mag nooit als basis gelden. */
  function huidig(k) {
    const rij = rauw.lees.get(k);
    if (!rij || rij.deleted || rij.val == null) return null;
    inhoud(k, rij.val);
    return standen.get(k) || null;
  }
  return {
    inhoud,
    /* Buiten een transactie kan een ander proces vastleggen tussen de
       inhoudsopgave en de blokken. Is de rij intussen veranderd, dan opnieuw. */
    lees: { get(k) {
      for (let vorige; ;) {
        const rij = rauw.lees.get(k);
        if (!rij || !LIJSTEN.has(k) || rij.deleted || rij.val == null) return rij;
        try { return { val: new Tekst(inhoud(k, rij.val)), ver: rij.ver, deleted: rij.deleted }; }
        catch (e) { if (vorige === rij.val) throw e; vorige = rij.val; }
      }
    } },
    up: { run(k, waarde, ver) {
      if (!(waarde instanceof Tekst) && !LIJSTEN.has(k)) return rauw.up.run(k, waarde, ver);
      const tekst = waarde instanceof Tekst ? waarde : new Tekst(ontsleutel(waarde)), oud = huidig(k);
      if (aan() && tekst.json.length > D.DREMPEL) {
        const { stand, nieuw, weg } = D.schrijf(tekst.json, oud);
        for (const [naam, deel] of nieuw) rauw.zet.run(k, naam, versleutel(deel));
        for (const naam of weg) rauw.wis.run(k, naam);
        standen.set(k, stand);
        return rauw.up.run(k, versleutel(stand.opgave), ver);
      }
      if (oud) { rauw.leeg.run(k); standen.delete(k); }
      return rauw.up.run(k, versleutel(tekst.json), ver);
    } },
    weg: { run(k, ver) {
      if (LIJSTEN.has(k)) { rauw.leeg.run(k); standen.delete(k); }
      return rauw.weg.run(k, ver);
    } }
  };
};
Object.assign(module.exports, { Tekst, LIJSTEN, aan });
