/* Publiceer een reeds GECOMMITTE collectiemutatie terug naar de levende
   werkkopie, zonder gewone mutaties uit hetzelfde proces weg te drukken.

   Een databasebewerking werkt op een geisoleerde kopie en wacht onderweg op
   I/O. In dat wachtvenster kan een normale route db.data wijzigen en save()
   plannen. `db.data[sleutel] = commitWaarde` zou die wijziging na de commit
   alsnog wissen. Daarom is de publicatie een drie-weg-samenvoeging:

     basis  = de levende waarde op het moment dat de werkkopie werd gemaakt
     live   = wat db.data NU bevat (inclusief gewone openstaande mutaties)
     commit = wat de databasebewerking zojuist committe

   Bij een botsing op hetzelfde veld wint de database-transactie. Dat is het
   fail-closed beleid voor beveiligingsstaat: een gewone, verouderde live
   mutatie mag een gecommitte intrekking, teller of nieuwe binding niet
   terugdraaien. Onafhankelijke live velden blijven wel behouden.

   Die basis kan al gewone, openstaande mutaties bevatten die vóór het DB-slot
   ontstonden. Het is NIET de verenigde werkkopie: die kan verse wijzigingen
   van een andere DB-instance bevatten die nog niet in live stonden. Alleen de
   delta tussen deze live-basis en live-nu mag boven op de commit worden gelegd.
   `laatsteJson` blijft bewust de COMMIT-json en niet de samengevoegde live
   waarde. Het verschil tussen beide is precies het nog openstaande werk dat de
   gewone write-behind flush moet zien. Versieboekhouding mag bij twee lokaal
   overlappende commits nooit achteruit lopen.

   Voor economische collecties kan `combineer` domeinspecifieke semantiek
   leveren (bijvoorbeeld een saldo-delta); standaard geldt de hieronder
   vastgelegde commit-wint-merge. */
'use strict';

const { itemSleutel, soort } = require('./merge');

const vasteDelen = require('./collectie-vast');
const MIST = Symbol('mist');
/* De ruwe levende waarde, langs de aanwijzer (./mutatietracker.js). */
const ruw = (data, k) => Object.getOwnPropertyDescriptor(data, k).value;
/* `live` is de trackerproxy van db.data; JSON.stringify valt daarop in het
   trage generieke pad. serialiseerVoorOpslag leest dezelfde waarde langs de
   ruwe target en geeft letterlijk dezelfde tekst (zie ./mutatietracker.js);
   voor een gewone waarde is het gewoon JSON.stringify. */
const { serialiseerVoorOpslag: tekst } = require('./mutatietracker');
const gelijk = (a, b) => tekst(a) === tekst(b);
const heeft = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);

/* De gewone merge3 laat bij `ours verwijdert / theirs wijzigt` de wijziging
   winnen. Voor een reeds gecommitte code-intrekking of geheimverwijdering is
   dat onveilig. Deze variant houdt dezelfde recursieve, keybare-arraymerge,
   maar laat COMMIT bij iedere echte botsing winnen, ook als COMMIT verwijdert. */
function commitWint(basis, commit, live, hb = true, hc = true, hl = true) {
  const cAnders = hc !== hb || (hc && hb && !gelijk(commit, basis));
  const lAnders = hl !== hb || (hl && hb && !gelijk(live, basis));
  if (!cAnders) return hl ? live : MIST;
  if (!lAnders) return hc ? commit : MIST;
  if (!hc) return MIST;
  if (!hl || gelijk(commit, live)) return commit;

  const sc = soort(commit), sl = soort(live), sb = hb ? soort(basis) : sc;
  if (sc !== sl || (hb && sb !== sc)) return commit;
  if (sc === 'object') {
    const b = hb ? basis : {}, uit = {};
    for (const k of new Set([...Object.keys(b), ...Object.keys(commit), ...Object.keys(live)])) {
      const r = commitWint(b[k], commit[k], live[k], heeft(b, k), heeft(commit, k), heeft(live, k));
      if (r !== MIST) uit[k] = r;
    }
    return uit;
  }
  if (sc === 'array') {
    const b = hb ? basis : [];
    const keybaar = [b, commit, live].every(a => Array.isArray(a) && a.every(x => itemSleutel(x) != null));
    if (!keybaar) return commit;
    const map = a => new Map(a.map(x => [itemSleutel(x), x]));
    const mb = map(b), mc = map(commit), ml = map(live), uit = [];
    for (const k of new Set([...mb.keys(), ...mc.keys(), ...ml.keys()])) {
      const r = commitWint(mb.get(k), mc.get(k), ml.get(k), mb.has(k), mc.has(k), ml.has(k));
      if (r !== MIST) uit.push(r);
    }
    return uit;
  }
  return commit;
}

module.exports = function publiceerCollectie({ dataNu, sleutel, basisJson,
  commitWaarde, commitJson, versie, toegepast, laatsteJson, combineer, basisOngebruikt, uitLive }) {
  if (!dataNu || !sleutel || typeof basisJson !== 'string' ||
      typeof commitJson !== 'string' || !toegepast || !laatsteJson) {
    throw new Error('Collectiepublicatie mist data, sleutel, basis of cachekaarten.');
  }
  /* basisOngebruikt (alleen de SQLite-sleutelboeking geeft die vlag): saldoSamen
     en boekingenSamen lezen basis niet. Met de vlag en een combinator wordt de
     basis pas ontleed als de combinator erom vraagt; anders meteen. */
  const lui = basisOngebruikt && typeof combineer === 'function';
  const liveBestaat = heeft(dataNu, sleutel);
  const live = dataNu[sleutel];
  /* De twee vragen waar commitWint mee begint, op de tekst die er al is: veranderde de
     commit niets, dan blijft live; veranderde live niets, dan is het de commit. */
  const vast = typeof combineer === 'function' ? null
    : commitJson === basisJson ? { waarde: liveBestaat ? live : MIST }
    : liveBestaat && ((uitLive && uitLive.ongemoeid?.(live)) || tekst(live) === basisJson) ? { waarde: uitLive ? uitLive() : commitWaarde } : null;
  if (uitLive && !vast) commitWaarde = JSON.parse(commitJson);
  let basis = lui || vast ? null : JSON.parse(basisJson);
  const samen = vast ? vast.waarde : typeof combineer === 'function' ? combineer(lui ? { get basis() {
    return basis ??= JSON.parse(basisJson); }, live, commit: commitWaarde } : { basis, live, commit: commitWaarde })
    : commitWint(basis, commitWaarde, live, true, true, liveBestaat);
  /* Een ongewijzigde transactie op een nog afwezige live collectie hoort die
     key niet als `undefined`/sentinel aan te maken. saveSqlite serialiseert
     iedere aanwezige key; JSON.stringify(undefined).length zou daar crashen. */
  if (samen === MIST || samen === undefined) delete dataNu[sleutel];
  else dataNu[sleutel] = samen;

  const nummer = versie == null ? null : Number(versie);
  const bekend = Number(toegepast.get(sleutel) || 0);
  /* Een andere lokale schrijfbaan kan tussen COMMIT en deze callback al een
     nieuwere DB-versie hebben gepubliceerd. De levende merge blijft nuttig,
     maar haar oudere DB-basis mag de nieuwere cache dan niet terugzetten. */
  /* Geen versie betekent dat er geen autoritatieve DB-rij is geschreven; dan
     mag deze helper ook niet doen alsof commitJson al een DB-basis is. */
  const cacheBijgewerkt = nummer != null && Number.isFinite(nummer) && nummer >= bekend;
  if (cacheBijgewerkt) {
    laatsteJson.set(sleutel, commitJson);
    toegepast.set(sleutel, nummer);
  }
  return { waarde: samen === MIST ? undefined : samen, cacheBijgewerkt };
};

// Twee fysiek vergeleken entries publiceren als één synchroon besluit. Eerst
// alles bereiden: een oudere/asymmetrische versie mag geen halve RAM-winnaar maken.
module.exports.uitLive = (data, s, metWachten) => s.vastNa && Object.assign(() => vasteDelen.levend(s, ruw(data, s.k)),
  metWachten ? {} : { ongemoeid: live => vasteDelen.ongemoeid(s, live) });
module.exports.paar = function publiceerPaar({ dataNu, standen, contract, toegepast, laatsteJson }) {
  const onzeker = () => Object.assign(new Error('Het bevestigde collectiepaar vereist herlezing vóór publicatie.'),
    { code: 'COLLECTIE_PUBLICATIE_ONZEKER', collectieCommit: 'bevestigd', herlezen: true });
  const klaar = standen.map(s => {
    const n = Number(s.versieNa), bekend = Number(toegepast.get(s.k) || 0);
    if (!Number.isSafeInteger(n) || n <= 0 || !Number.isSafeInteger(bekend) || bekend < 0 || n < bekend ||
        toegepast.has(s.k) !== laatsteJson.has(s.k) ||
        (n === bekend && laatsteJson.has(s.k) && laatsteJson.get(s.k) !== s.jsonNa)) throw onzeker();
    const d = Object.getOwnPropertyDescriptor(dataNu, s.k);
    if ((d && (!Object.hasOwn(d, 'value') || !d.writable)) || (!d && !Object.isExtensible(dataNu))) throw onzeker();
    const live = dataNu[s.k], basis = JSON.parse(s.publicatieBasisJson), commit = JSON.parse(s.jsonNa);
    if (d && (!live || typeof live !== 'object' || Array.isArray(live))) throw onzeker();
    if (d) contract.controleer(s.k, live);
    const samen = commitWint(basis, commit, live, true, true, !!d);
    const waarde = samen === MIST ? {} : JSON.parse(JSON.stringify(samen));
    const entry = contract.vergelijk.entries[s.k];
    // Ook bij een no-op wint de HELE bevestigde entry, nooit losse velden.
    waarde[entry] = JSON.parse(JSON.stringify(commit[entry]));
    return { s, n, waarde };
  });
  for (const { s, waarde } of klaar) dataNu[s.k] = waarde;
  for (const { s, n } of klaar) { toegepast.set(s.k, n); laatsteJson.set(s.k, s.jsonNa); }
  return klaar.map(({ s }) => s);
};

// De gewone PG-publicatie blijft dezelfde merge; alleen de expliciete paarstand
// heeft de bovenstaande strengere semantiek. Cache-statistiek blijft bij PG.
module.exports.reeks = function publiceerReeks({ dataNu, standen, contract, toegepast, laatsteJson, na }) {
  if (contract.vergelijk) {
    for (const s of module.exports.paar({ dataNu, standen, contract, toegepast, laatsteJson })) na(s);
    return;
  }
  for (const s of standen) {
    if (contract.isTeller?.(s.k) && s.versieNa != null && Number(s.versieNa) < Number(toegepast.get(s.k) || 0)) continue;
    const uit = module.exports({ dataNu, sleutel: s.k, basisJson: s.publicatieBasisJson,
      commitWaarde: s.waardeNa, commitJson: s.jsonNa, versie: s.versieNa, toegepast, laatsteJson, uitLive: module.exports.uitLive(dataNu, s, true),
      combineer: contract.isTeller?.(s.k) ? ({ commit }) => commit : undefined });
    if (uit.cacheBijgewerkt) na(s);
  }
};
