/* PostgreSQL-opslag, deel "inlezen": de LEESKANT van de gedeelde staat.

   Afgesplitst uit ./sync.js, dat daarmee over de tien kilobyte ging en -- de
   echte reden -- twee onderwerpen droeg. Schrijven en inlezen zijn elkaars
   spiegelbeeld maar hebben niets met elkaar te maken: de schrijfkant beslist
   wat er weg moet en in welke volgorde, de leeskant haalt op wat een ANDER
   proces heeft geschreven. Ze delen alleen de staat-maps uit de context. */

const { voegBijzonderSamen } = require('./verzoekbijzonder');
const { onthoud, volg } = require('./verzoekbasis');
const { ruw } = require('../db/mutatietracker');

module.exports = (ctx) => {
  const { pool, merge3, uitStore, toegepast, laatsteJson, wacht = () => false } = ctx;
  const blokken = require('./blokken').van(ctx), spoorstand = require('./spoorstand').van(ctx);

  /* Haal collecties op die een ander proces sinds onze laagst-toegepaste versie
     schreef en werk db.data bij (met merge als wij lokaal iets openstaan hebben).
     Wordt getriggerd door NOTIFY en als vangnet ook periodiek. */
  async function haalNieuwer(dataNu, opSessieWijziging) {
    let laagst = 0;
    for (const v of toegepast.values()) if (v < laagst || laagst === 0) laagst = v;
    // Eerst alleen key+ver: de drempel is de LAAGSTE toegepaste versie over alle
    // collecties, dus deze lijst bevat ook collecties die we allang hebben. Met
    // "val" erbij zou elke poll (elke 2 s) de volledige blobs van alle sinds de
    // start herschreven collecties (op mega-schaal tientallen MB's) over de lijn
    // trekken om ze hieronder meestal over te slaan; dat vrat geheugen en band-
    // breedte. Nu halen we de blob alleen op voor wat echt nieuw voor ons is.
    const { rows } = await pool.query('SELECT key, ver FROM kv WHERE ver > $1', [laagst]);
    let sessie = false;
    for (const r of rows) {
      if (Number(r.ver) <= (toegepast.get(r.key) || 0)) continue;
      // De blob apart ophalen, MET zijn eigen versienummer: tussen de lijst-query
      // en deze fetch kan een ander proces alweer geschreven hebben, en dan zou
      // het lijst-versienummer achterlopen op de inhoud die we toepassen.
      const vr = await pool.query('SELECT val, ver, weg FROM kv WHERE key = $1', [r.key]);
      if (!vr.rows.length) continue;
      vr.rows[0] = await blokken.openLos(r.key, vr.rows[0]);
      if (!vr.rows[0]) continue;
      const ver = Number(vr.rows[0].ver);
      if (ver <= (toegepast.get(r.key) || 0)) continue;
      // hier staat iets open van buiten een verzoek: dat gaat voor, en het herstel leest dit daarna (../db/resync.js)
      if (wacht()) break;
      /* Een GRAFSTEEN: een ander proces heeft deze collectie bewust gewist. Hier
         toepassen en niet mergen -- anders zet deze node hem bij de volgende
         flush gewoon weer terug, en is het wissen alleen gelukt op de machine
         waar het commando toevallig liep (TAKEN.md 4.38). */
      if (vr.rows[0].weg) {
        delete dataNu[r.key];
        laatsteJson.delete(r.key);
        toegepast.set(r.key, ver);
        continue;
      }
      const baseJson = laatsteJson.get(r.key);
      const hunJson = uitStore(vr.rows[0].val);
      const lokaal = dataNu[r.key];
      const spoor = r.key === 'handelingLog';   // alleen de nieuwe regels ontleden (./spoorstand.js)
      const eigen = baseJson !== undefined && lokaal !== undefined &&
        !(spoor && spoorstand.is(ruw(lokaal), baseJson)) && JSON.stringify(lokaal) !== baseJson;
      let stand = spoor ? spoorstand.lees(hunJson) : JSON.parse(hunJson);
      if (eigen) {
        const basis = JSON.parse(baseJson), bijzonder = voegBijzonderSamen(r.key, basis, lokaal, stand);
        // een boeking is een geheel (../db/merge.js); anders wint wat de ander vastlegde (./verzoekbasis.js)
        stand = bijzonder !== null ? bijzonder : r.key === 'boekingen'
          ? merge3(basis, ruw(lokaal), stand, undefined, undefined, r.key) : volg(basis, ruw(lokaal), stand);
      }
      /* Wat hier openstaat staat nu boven op DEZE stand, en die is dus de basis (./verzoekbasis.js). Met de vorige
         basis telde een delta-merge dezelfde wijziging nog eens mee, en leek een veld dat de ander twee keer
         veranderde bij de tweede keer van ons: dan bleef hier de oude waarde staan. */
      dataNu[r.key] = onthoud(stand, hunJson);
      laatsteJson.set(r.key, hunJson);
      toegepast.set(r.key, ver);
      if (r.key === 'sessions') sessie = true;
    }
    if (sessie && opSessieWijziging) opSessieWijziging();
    return rows.length;
  }

  return { haalNieuwer };
};
