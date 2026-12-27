/* ============================================================================
   HET ANKER -- de kop van het auditboek, getekend en naar buiten gebracht.

   Een anker zegt: "op dit tijdstip stond de kop van boek X op regel N met hash H,
   en dit is het K-de anker". Het is getekend met twee sleutels die NIET in de
   database staan (Ed25519 en ML-DSA-87, zie ./sleutels.js), en elk anker draagt de
   hash van zijn voorganger. Daarmee zijn drie aanvallen zichtbaar:

     kop afknippen     de database heeft minder regels dan een anker vastlegde;
     herschrijven      de regel op het ankerpunt heeft een andere hash;
     anker weggooien   de ankerketen heeft een gat of een sink heeft er minder
                       dan de andere (twee sinks vergelijken elkaar).

   Een aanvaller met ALLEEN de database kan dit niet herstellen: hij heeft de
   sleutels niet en kan de sinks niet overschrijven. Een aanvaller met database,
   beide sleutels EN alle sinks wel -- dat is de grens van dit ontwerp (AUDITBOEK.md).
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const hybride = require('../../lib/hybride-handtekening');
const { kanoniek } = require('./regel');
const { DOMEIN } = require('./sleutels');
const { ANKERSLOT } = require('./schema');

const FORMAAT = 'rtg-auditanker-v2';
const inhoud = v => { const z = { ...v }; delete z.handtekening; return kanoniek(z); };
const ankerHash = v => crypto.createHash('sha256').update(DOMEIN + '\0' + inhoud(v)).digest('hex');

/* `sleutels` komt uit laadSleutels(). Kan deze Node ML-DSA-87 niet tekenen of niet
   nakijken, dan gooien deze twee (hybride.isRuntimeFout): dat is geen "nee". */
function teken(v, { publiek, prive }) {
  return { ...v, handtekening: hybride.teken({ domein: DOMEIN, set: publiek, prive }, inhoud(v)) };
}
const controleerHandtekening = (v, publiek) => hybride.verifieer({ domein: DOMEIN, set: publiek }, inhoud(v), v.handtekening);

/* De lijst van één sink nalopen: handtekening, boek-id, volgnummers vanaf 1
   zonder gat, en de ketenhash. Geeft de klachten terug; leeg = in orde. Een anker
   van een ander formaat, ook het oude v1, telt niet mee.

   `alleenKop`: van de handtekeningen alleen de laatste. Die staat onder de hash van
   zijn voorganger, en zo verder terug, dus daarmee ligt de inhoud van de hele lijst
   vast. Genoeg om op voort te bouwen; het nakijken (./verifieer.js) wil ze allemaal. */
function controleerLijst(lijst, { boekId, publiek, alleenKop = false }) {
  const k = [];
  let vorige = null, verwacht = 1;
  for (const v of lijst) {
    if (!v || v.formaat !== FORMAAT) { k.push('anker met onbekend formaat'); continue; }
    if ((!alleenKop || v === lijst[lijst.length - 1]) && !controleerHandtekening(v, publiek)) { k.push('anker ' + v.ankerNr + ': handtekening klopt niet'); }
    if (v.boekId !== boekId) k.push('anker ' + v.ankerNr + ' hoort bij een ander boek');
    if (v.ankerNr !== verwacht) k.push('ankerketen heeft een gat: verwacht ' + verwacht + ', gevonden ' + v.ankerNr);
    if ((v.vorigeAnkerHash || null) !== vorige) k.push('anker ' + v.ankerNr + ' wijst niet naar zijn voorganger');
    verwacht = v.ankerNr + 1; vorige = ankerHash(v);
  }
  return k;
}

async function kop(pool) {
  const r = (await pool.query('SELECT nr, hash FROM auditboek ORDER BY nr DESC LIMIT 1')).rows[0];
  return r ? { nr: Number(r.nr), hash: r.hash } : null;
}

/* De lijst van elke sink. Een sink die niet antwoordt telt als onbereikbaar en NIET als leeg. */
const leesSinks = sinks => Promise.all(sinks.map(async s => {
  try { return { sink: s, lijst: await s.list(), fout: null }; } catch (e) { return { sink: s, lijst: null, fout: e.message }; }
}));

/* De ankers waar het volgende op voortbouwt, uit alle lijsten die kloppen. */
function verenig(gelezen, publiek, boekId) {
  const goed = new Map();
  for (const g of gelezen) if (g.lijst && !controleerLijst(g.lijst, { boekId, publiek, alleenKop: true }).length)
    for (const v of g.lijst) goed.set(v.ankerNr, v);
  return [...goed.values()].sort((a, b) => a.ankerNr - b.ankerNr);
}

/* Elke sink krijgt wat hij mist van de anderen, op volgorde. Dat is het herstel
   na een storing: een sink die even weg was, loopt niet voor altijd achter. Wat hier
   wordt weggezet is niet meer te wijzigen, dus zijn handtekening wordt eerst nagekeken. */
async function gelijkTrekken(gelezen, publiek, alle) {
  for (const g of gelezen) {
    if (!g.lijst) continue;
    const heeft = new Set(g.lijst.map(v => v.ankerNr));
    for (const v of alle) if (!heeft.has(v.ankerNr) && controleerHandtekening(v, publiek)) { try { await g.sink.append(v); } catch (e) { g.fout = e.message; } }
  }
}

const fout = (code, tekst) => Object.assign(new Error(tekst), { code });
// Welke bestemming niet meedeed en waarom, achter een foutmelding.
const waarom = paren => paren.map(([naam, reden]) => ' ' + naam + ': ' + String(reden).slice(0, 240)).join(';');
const stil = gelezen => waarom(gelezen.filter(g => !g.lijst).map(g => [g.sink.naam, g.fout]));
function eisMiddelen({ sinks, sleutels, minSinks = 1 }) {
  if (!sleutels || !sleutels.prive) throw fout('ANKER_GEEN_SLEUTEL', 'Geen ankersleutel: er kan niet worden verankerd.');
  if (!sinks.length || sinks.length < minSinks) throw fout('ANKER_TE_WEINIG_SINKS', 'Te weinig ankerbestemmingen (' + sinks.length + ' van minimaal ' + minSinks + ').');
}

/* Zou een anker hier lukken? Voor wie pas NA een handeling verankert en dat dus van
   tevoren wil weten. Tekent een proefstuk dat geen anker is, leest de bestemmingen en
   zoekt net als maakAnker() het volgende nummer op; zet niets weg. Is dat nummer al bezet,
   dan staan daar ankers van een ander boek of sleutelpaar, of die niet kloppen. Zonder
   `boekId` (de database draait nog niet) telt het boek dat de eerste bestemming noemt. Of
   een https-dienst iets aanneemt, is zonder iets te sturen niet te zien. */
async function kanAnkeren({ sinks, sleutels, boekId = null, minSinks = 1 }) {
  eisMiddelen({ sinks, sleutels, minSinks });
  teken({ formaat: 'rtg-auditanker-proef' }, sleutels);
  const alles = await leesSinks(sinks), gelezen = alles.filter(g => g.lijst);
  if (gelezen.length < minSinks) throw fout('ANKER_TE_WEINIG_SINKS', 'Van de ankerbestemmingen antwoorden er ' + gelezen.length + ', en ' + minSinks + ' zijn nodig.' + stil(alles));
  const eerste = gelezen.flatMap(g => g.lijst)[0];
  const alle = verenig(gelezen, sleutels.publiek, boekId === null ? eerste && eerste.boekId : boekId);
  const nummer = alle.length ? alle[alle.length - 1].ankerNr + 1 : 1;
  const vrij = gelezen.filter(g => !g.lijst.some(v => v.ankerNr === nummer) && (!g.sink.schrijfbaar || g.sink.schrijfbaar())).length;
  if (vrij < minSinks) throw fout('ANKER_NIET_WEGGEZET', 'Anker ' + nummer + ' is bij ' + vrij + ' bestemmingen weg te zetten, en ' + minSinks + ' zijn nodig: niet schrijfbaar, of er staan ankers van een ander boek of sleutelpaar.');
  return { bereikbaar: gelezen.length, volgende: nummer };
}

/* Het volgende nummer kiezen en het wegzetten is een handeling. Twee tegelijk zouden
   hetzelfde nummer kiezen, en dan houdt de ene bestemming het ene anker 5 en de andere
   het andere: niet te herstellen, want ze zijn write-once. Daarom gebeurt alles onder een
   slot in de database van het boek, dat bij een gebroken verbinding vanzelf vrijkomt. */
async function maakAnker({ pool, ...rest }) {
  eisMiddelen(rest);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [ANKERSLOT]);
    const uit = await onderSlot(client, rest);
    await client.query('COMMIT');
    return uit;
  } catch (e) { try { await client.query('ROLLBACK'); } catch (x) {} throw e; }
  finally { client.release(); }
}

async function onderSlot(client, { sinks, sleutels, boekId, nu = Date.now(), minSinks = 1, force = false }) {
  const top = await kop(client);
  if (!top) return { overgeslagen: 'leeg' };
  const gelezen = await leesSinks(sinks);
  /* Eerst lezen, dan pas schrijven, bij genoeg bestemmingen. Anders krijgt vandaag de een
     en morgen de ander een eigen anker met hetzelfde nummer, als ze om de beurt weg zijn. */
  const bereikbaar = gelezen.filter(g => g.lijst).length;
  if (bereikbaar < minSinks) throw fout('ANKER_NIET_WEGGEZET', 'Er is niets verankerd: van de bestemmingen antwoorden er ' + bereikbaar + ', en ' + minSinks + ' zijn nodig.' + stil(gelezen));
  const alle = verenig(gelezen, sleutels.publiek, boekId);
  await gelijkTrekken(gelezen, sleutels.publiek, alle);
  const laatste = alle[alle.length - 1] || null;
  if (laatste && laatste.kop.nr === top.nr && !force) return { overgeslagen: 'ongewijzigd', ankerNr: laatste.ankerNr };
  const v = teken({ formaat: FORMAAT, boekId, ankerNr: laatste ? laatste.ankerNr + 1 : 1, vorigeAnkerHash: laatste ? ankerHash(laatste) : null,
    kop: top, tijd: new Date(nu).toISOString() }, sleutels);
  // Leeft de verbinding nog? Zo niet, dan is het slot weg en mag er niets meer uit.
  await client.query('SELECT 1');
  const uitslag = await Promise.allSettled(sinks.map(s => s.append(v)));
  const ontvangsten = uitslag.map((u, i) => ({ sink: sinks[i].naam, ok: u.status === 'fulfilled', ontvangst: u.status === 'fulfilled' ? u.value : String(u.reason && u.reason.message || u.reason) }));
  const gelukt = ontvangsten.filter(o => o.ok).length;
  if (gelukt < minSinks) throw Object.assign(fout('ANKER_NIET_WEGGEZET', 'Anker ' + v.ankerNr + ' is niet weggezet: ' + gelukt + ' van minimaal ' + minSinks + ' bestemmingen namen het aan.' + waarom(ontvangsten.filter(o => !o.ok).map(o => [o.sink, o.ontvangst]))), { ontvangsten });
  await client.query('INSERT INTO auditboek_anker(anker_nr, nr, hash, tijd, verklaring, ontvangsten) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',
    [v.ankerNr, top.nr, top.hash, v.tijd, kanoniek(v), JSON.stringify(ontvangsten)]);
  return { ankerNr: v.ankerNr, kop: top, ontvangsten, gelukt };
}

module.exports = { teken, controleerHandtekening, controleerLijst, ankerHash, maakAnker, kanAnkeren, leesSinks, gelijkTrekken, kop, FORMAAT };
