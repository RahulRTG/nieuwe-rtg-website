/* RTG Bestanden owns the vault, quotas and metadata. Its private byte adapter
   uses the existing kluis encryption configuration; no extra transport profile. */
const { maakBestandenDelen } = require('./bestanden-delen');
const { pasAlsVast } = require('../db/terugdraaien');

const QUOTUM = 200 * 1024 * 1024;       // per lid, alles bij elkaar (ook de prullenbak)
const MAX_BESTAND = 15 * 1024 * 1024;   // per bestand; groot genoeg voor kantoorwerk
const MAX_ITEMS = 500;
const MAX_MAPPEN = 100;
const MAX_VERSIES = 10;                 // per bestand; de oudste valt eraf
const PRULLENBAK_DAGEN = 30;
const MAX_NAAM = 120;

function maakBestanden({ db, save, bijeen, inBundel, bewerkCollectie, store, crypto, schoon, keyVanCodenaam, codenaamVan, sseToCustomer, dir, antivirus }) {
  const id = () => 'b' + crypto.randomBytes(6).toString('hex');
  const nu = () => new Date().toISOString();

  function borden() {
    if (!db.data.bestanden || typeof db.data.bestanden !== 'object') db.data.bestanden = {};
    return db.data.bestanden;
  }
  function bord(key) {
    const alle = borden();
    const k = 'lid:' + key;
    if (!alle[k]) alle[k] = { mappen: [], items: [] };
    return alle[k];
  }
  // Over alle borden heen zoeken: nodig om een gedeeld bestand terug te vinden.
  function vind(bid) {
    for (const k of Object.keys(borden())) {
      const it = borden()[k].items.find(x => x.id === bid);
      if (it) return { eigenaar: k.replace(/^lid:/, ''), item: it, bord: borden()[k] };
    }
    return null;
  }
  function magErbij(key, v) {
    if (!v) return false;
    if (v.eigenaar === key) return true;
    if (v.item.weg) return false;
    const code = codenaamVan(key);
    return !!(code && (v.item.gedeeldMet || []).includes(code));
  }

  const { schrijfBytes, leesBytes, wisBytes } = require('./bestanden-bytes')({ dir, crypto });
  // Alle verwijzingen van een item (huidige + versies) opruimen.
  /* De bytes gaan pas weg als de rij ook echt weg is. De opdracht daarvoor ligt in dezelfde vastlegging: valt de server
     of de lijn precies ertussen weg, dan haalt de bewaarveger ze alsnog weg (./vergeten/rest.js). */
  let rest = null;
  function wisItem(...items) {
    const refs = items.flatMap(it => [it.ref, ...(it.versies || []).map(v => v.ref)]).filter(Boolean);
    if (rest) rest.maakAf(rest.leg(refs.map(wat => ({ soort: 'kluis', wat }))));
    else pasAlsVast(() => refs.forEach(wisBytes));
  }

  function gebruik(key, gelezenBord) {
    let n = 0;
    for (const it of (gelezenBord || bord(key)).items) { n += it.bytes || 0; for (const v of (it.versies || [])) n += v.bytes || 0; }
    return n;
  }
  const schoonNaam = n => schoon(String(n || ''), MAX_NAAM).replace(/[/\\]/g, '-').trim();

  // Durable metadata confirmation; document actions use the collection transaction.
  const vastleggen = require('../lib/duurzaam')({ bijeen, save, inBundel, bron: 'bestanden' });

  /* ---- mappen: plat opgeslagen, genest via 'ouder' ---- */
  async function mapNieuw(key, naam, ouder) {
    const b = bord(key);
    if (b.mappen.length >= MAX_MAPPEN) return { status: 409, error: 'U heeft het maximum van ' + MAX_MAPPEN + ' mappen.' };
    naam = schoonNaam(naam);
    if (!naam) return { status: 400, error: 'Geef de map een naam.' };
    ouder = String(ouder || '') || null;
    if (ouder && !b.mappen.find(m => m.id === ouder)) return { status: 404, error: 'Die bovenliggende map bestaat niet.' };
    const m = { id: id(), naam, ouder, op: nu() };
    const mis = await vastleggen(() => { b.mappen.push(m); });
    return mis || { id: m.id };
  }
  async function mapWijzig(key, mid, wat) {
    const b = bord(key);
    const m = b.mappen.find(x => x.id === String(mid || ''));
    if (!m) return { status: 404, error: 'Die map bestaat niet.' };
    if (wat.naam !== undefined) { const n = schoonNaam(wat.naam); if (!n) return { status: 400, error: 'Geef de map een naam.' }; m.naam = n; }
    if (wat.weg) {
      // de inhoud verhuist netjes een niveau omhoog; er verdwijnt niets stiekem
      for (const kind of b.mappen) if (kind.ouder === m.id) kind.ouder = m.ouder;
      for (const it of b.items) if (it.map === m.id) it.map = m.ouder;
      b.mappen = b.mappen.filter(x => x.id !== m.id);
    }
    const mis = await vastleggen();   // legt de mutaties hierboven duurzaam vast
    return mis || { ok: true };
  }

  // Uploads and new versions share the antivirus boundary.
  const { scanOk } = require('./bestanden-poort')({ antivirus });

  /* ---- uploaden: een data-URL in, een verwijzing terug ---- */
  async function upload(key, { naam, map, dataUrl }) {
    const b = bord(key);
    if (b.items.length >= MAX_ITEMS) return { status: 409, error: 'U heeft het maximum van ' + MAX_ITEMS + ' bestanden; ruim eerst op.' };
    const m = /^data:([\w.+-]+\/[\w.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
    if (!m) return { status: 400, error: 'Dat is geen leesbaar bestand.' };
    let buf; try { buf = Buffer.from(m[2], 'base64'); } catch (e) { return { status: 400, error: 'Dat is geen leesbaar bestand.' }; }
    if (!buf.length) return { status: 400, error: 'Het bestand is leeg.' };
    if (buf.length > MAX_BESTAND) return { status: 413, error: 'Een bestand mag hooguit 15 MB zijn.' };
    if (gebruik(key) + buf.length > QUOTUM) return { status: 413, error: 'Uw kluis van 200 MB is vol; ruim eerst op (de prullenbak telt mee).' };
    const besmet = await scanOk(key, dataUrl);
    if (besmet) return besmet;
    naam = schoonNaam(naam);
    if (!naam) return { status: 400, error: 'Geef het bestand een naam.' };
    map = String(map || '') || null;
    if (map && !b.mappen.find(x => x.id === map)) map = null;
    let ref;
    try { ref = schrijfBytes(buf); }
    catch (_) { return { status: 503, code: 'file_storage_unavailable', error: 'Het bestand is niet opgeslagen. Probeer het opnieuw.' }; }
    const it = { id: id(), naam, map, mime: m[1], bytes: buf.length, ref,
      versies: [], gedeeldMet: [], ster: false, weg: false, wegOp: null, op: nu(), gewijzigd: nu() };
    const mis = await vastleggen(() => { b.items.push(it); });
    return mis || { id: it.id, documentVersion: require('./document-contracten').versie(it), bytes: it.bytes };
  }

  const { poort: officeUitgang } = require('./office/uitgangspoort');
  const wijzig = require('./bestanden-metadata')({ bord, bewerkCollectie, schoonNaam, nu });

  /* ---- de lijst: het hele bord in een keer, plus de Office-spiegel ---- */
  function lijst(key, opties) {
    const alleenLezen = opties && opties.alleenLezen === true;
    // Viewing an empty vault must not create metadata outside a write transaction.
    const alle = db.data.bestanden || {};
    const b = alle['lid:' + key] || { mappen: [], items: [] };
    if (!alleenLezen) veegPrullenbak(b);
    const eigen = b.items.map(it => toon(it, true));
    const code = codenaamVan(key);
    const gedeeld = [];
    for (const k of Object.keys(alle)) {
      if (k === 'lid:' + key) continue;
      for (const it of alle[k].items) {
        if (!it.weg && code && (it.gedeeldMet || []).includes(code)) gedeeld.push(toon(it, false));
      }
    }
    // RTG Office-documenten als alleen-lezen spiegel: kijken kan hier, werken doet u daar
    const office = Object.values(db.data.officeDocs || {}).filter(d => d.key === key)
      .map(d => ({ id: d.id, titel: d.titel, soort: d.soort, gewijzigd: d.gewijzigd || d.gemaakt,
        // ook de spiegel is een uitgang: de classificatie reist mee (kern/office/uitgangspoort.js)
        classificatie: officeUitgang(d, 'spiegel').classificatie }));
    return { mappen: b.mappen, items: eigen, gedeeld, office,
      gebruik: gebruik(key, b), quotum: QUOTUM };
  }
  function toon(it, vanMij) {
    return { id: it.id, documentVersion: require('./document-contracten').versie(it), naam: it.naam, map: vanMij ? it.map : null, mime: it.mime, bytes: it.bytes,
      versies: (it.versies || []).length, gedeeldMet: it.gedeeldMet || [], ster: !!it.ster,
      weg: !!it.weg, wegOp: it.wegOp || null, op: it.op, gewijzigd: it.gewijzigd, vanMij: !!vanMij };
  }
  // De prullenbak leegt zichzelf na 30 dagen; lui geveegd bij elke lijst-aanroep.
  function veegPrullenbak(b) {
    const grens = Date.now() - PRULLENBAK_DAGEN * 864e5;
    const oud = b.items.filter(it => it.weg && it.wegOp && Date.parse(it.wegOp) < grens);
    if (!oud.length) return;
    wisItem(...oud);
    b.items = b.items.filter(it => !oud.includes(it)); save();
  }

  // vastleggen gaat mee: delen en versies zijn dezelfde kluis (LAT.md regel 1)
  const basis = { db, save, vastleggen, bewerkCollectie, crypto, schoon, keyVanCodenaam, codenaamVan, sseToCustomer,
    bord, borden, vind, magErbij, schrijfBytes, leesBytes, wisBytes, wisItem, gebruik, nu,
    QUOTUM, MAX_BESTAND, MAX_VERSIES, antivirus, scanOk };
  const documentActie = require('./document-capability')({ bewerkCollectie, store, leesBytes, nu });
  basis.documentActie = documentActie;
  const delen = maakBestandenDelen(basis);
  // grote bestanden komen in stukken binnen (bestanden-stukken.js) en lopen
  // aan het eind gewoon door dezelfde upload-weg, met quotum en al
  const stukken = require('./bestanden-stukken').maakStukken(basis, upload, delen.bestandenVersieNieuw);
  // vergetelheid (AVG art. 17) raakt ook de bytes; zie ./bestanden-vergeten.js
  const vergeten = require('./bestanden-vergeten')({ borden, bestandenMap: require('node:path').join(dir, 'bestanden'), codenaamVan });
  const drop = require('./bestanden-drop')({ bewerkCollectie, toelatingTransactie: typeof bewerkCollectie === 'function' ? require('./bestanden-drop-opslag')(bewerkCollectie) : null, store, leesBytes, schrijfBytes, QUOTUM, MAX_ITEMS, keyVanCodenaam, codenaamVan });
  return Object.assign({ drop, bestandenLijst: lijst, bestandenMapNieuw: mapNieuw, bestandenMapWijzig: mapWijzig,
    koppelRest: r => { rest = r; }, bestandenUpload: upload, bestandenWijzig: wijzig, documentActie }, delen, stukken, vergeten);
}

module.exports = { maakBestanden };
