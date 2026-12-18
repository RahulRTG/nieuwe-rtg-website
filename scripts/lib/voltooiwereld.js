/* ============================================================================
   DE WERELD VAN EEN VOLTOOIPROEF -- een wegwerpserver die je mag herstarten,
   laten crashen en daarna in de opslag mag nakijken.

   Wat dit toevoegt boven scripts/lib/wegwerpserver.js is precies wat bewijs 5
   (persistent) en bewijs 7 (herstelbaar) uit BETROUWBAARHEID.md nodig hebben en
   een ketenproef niet heeft (scripts/lib/appcontract.js, kop):

     herstart()   een NETTE stop (SIGTERM, wachten tot het proces weg is) en
                  dezelfde datamap opnieuw starten. Dat is een deploy.
     crash()      SIGKILL en opnieuw starten. Dat is een stroomstoring: de server
                  krijgt geen kans iets weg te schrijven. Die twee zijn met opzet
                  twee functies -- wie een garantie over herstarts met een
                  stroomstoring toetst (of andersom) slaagt om de verkeerde reden
                  (zie de kop van stopNetjes in test/helper.js).
     opslag()     een tabel lezen UIT HET BESTAND, met een eigen verbinding die
                  alleen leest. Niet via een route: "na de herstart geeft de route
                  het juiste antwoord" en "het staat op schijf" zijn twee
                  beweringen, en een cache kan de eerste waar maken terwijl de
                  tweede vals is.
     berichten()  de postvanger uitlezen (./postvanger.js).

   DE TESTWERELD IS FAIL-CLOSED. Voordat er iets start, vraagt deze module aan de
   postvanger of er in DEZE omgeving post naar buiten kan; zo ja, dan weigert hij
   te meten met de reden. Een proef die "wij hebben u gemaild" afmaakt en daarbij
   echte post verstuurt, is een ongeluk en geen meting.
   ========================================================================== */
'use strict';
const { randomUUID } = require('node:crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { start, gereedschapsomgeving } = require('./wegwerpserver');
const postvanger = require('./postvanger');
// lui, zoals de kluis in vindInOpslag: die leest RTG_ENC_KEY bij het laden
const kvLezer = () => require('../../server/db/kv-lezer');

const WACHT_STOP_MS = 30000;

function wachtOpEinde(kind, ms) {
  if (kind.exitCode !== null || kind.signalCode !== null) return Promise.resolve(true);
  return new Promise((res) => {
    const t = setTimeout(() => res(false), ms);
    kind.once('exit', () => { clearTimeout(t); res(true); });
  });
}

async function maakWereld(naam, eigenEnv, opties = {}) {
  const datamap = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-voltooi-' + naam + '-'));
  const env = Object.assign({ NODE_ENV: 'test' }, eigenEnv || {}, postvanger.omgeving());
  /* Dezelfde omgeving die het kind krijgt, en dezelfde waaromNiet() die de
     server leest: de vraag "kan hier post naar buiten" heeft een antwoord. */
  let srv;
  const herstarts = { netjes: 0, crash: 0 };
  async function eigenServer() {
    if (!opties.behoudAdres) return;
    try {
      const r = await fetch(srv.basis + '/api/health', { signal: AbortSignal.timeout(5000) });
      const j = await r.json();
      if (!r.ok || j.pid !== srv.kind.pid || srv.kind.exitCode !== null || srv.kind.signalCode !== null)
        throw new Error('de vaste origin antwoordt niet namens het eigen testproces');
    } catch (e) {
      srv.klaar();
      throw e;
    }
  }
  try {
    postvanger.eis(gereedschapsomgeving({ poort: 0, datamap }, env));
    srv = await start({ naam: 'voltooi-' + naam, datamap, env, gereed: 'ready' });
    await eigenServer();
  } catch (e) {
    if (srv) srv.klaar();
    fs.rmSync(datamap, { recursive: true, force: true });
    throw e;
  }

  /* ELK ANTWOORD DAT HET LID KREEG, voor bewijs 8 (menselijk). De scenario's
     schrijven hun eigen schakels voor voltooibaar, persistent en herstelbaar;
     wat de gebruiker intussen te zien kreeg -- ook tijdens de dubbeltik, het
     afgebroken verzoek en na de crash -- leidt scripts/voltooiproef.js hieruit
     af. Alleen de soort en de melding, nooit de inhoud van het antwoord. */
  const antwoorden = [];
  function noteer(pad, status, data) {
    const weigering = status >= 400;
    const melding = data && typeof data.error === 'string' ? data.error : null;
    antwoorden.push({ pad, status, lijf: data !== null && data !== undefined, melding: weigering ? melding : null,
      hoe: status === 503 && data && typeof data.hoe === 'string' ? data.hoe : null });
  }

  /* `koppen`: extra kopregels, zoals het bezitsbewijs van een gebonden toestel. */
  async function post(pad, lijf, tok, koppen) {
    const h = Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}, koppen || {});
    let r;
    try { r = await fetch(srv.basis + pad, { method: 'POST', headers: h, body: JSON.stringify(lijf || {}) }); }
    catch (e) { noteer(pad, 0, null); return { status: 0, data: null, fout: String(e && e.message || e) }; }
    const data = await r.json().catch(() => null);
    noteer(pad, r.status, data);
    return { status: r.status, data };
  }

  /* Een verzoek dat de client halverwege opgeeft. Het lijf is verstuurd; het
     antwoord wordt niet afgewacht. Wat de server ermee deed, is precies wat de
     proef daarna moet uitzoeken -- het kan beide zijn. */
  async function afgebroken(pad, lijf, tok, kop) {
    const ac = new AbortController();
    const h = Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}, kop || {});
    const belofte = fetch(srv.basis + pad, { method: 'POST', headers: h, body: JSON.stringify(lijf || {}), signal: ac.signal })
      .then((r) => ({ status: r.status }), (e) => ({ status: 0, afgebroken: /abort/i.test(String(e && e.name || e)) }));
    setTimeout(() => ac.abort(), 2);
    const uit = await belofte;
    /* Geef de server even de tijd om af te maken wat hij eventueel begon,
       zodat de volgende stap niet met een half verzoek racet. */
    await new Promise((r) => setTimeout(r, 300));
    return uit;
  }

  /* EEN DUBBELTIK: hetzelfde verzoek twee keer TEGELIJK, zoals een tweede tik
     op een trage verbinding aankomt terwijl de eerste nog loopt. Achter elkaar
     sturen is een andere (mildere) proef: dan is de eerste al klaar. */
  async function dubbel(pad, lijf, tok, koppen) {
    return Promise.all([post(pad, lijf, tok, koppen), post(pad, lijf, tok, koppen)]);
  }

  async function opnieuw() {
    // Browseropslag is aan de origin gebonden. Een herstelproef mag haar niet
    // naar een nieuwe origin kopiëren en dat vervolgens persistentie noemen.
    const poort = opties.behoudAdres ? srv.poort : undefined;
    srv = await start({ naam: 'voltooi-' + naam, datamap, env, poort, gereed: 'ready' });
    await eigenServer();
  }

  async function herstart() {
    srv.kind.kill('SIGTERM');
    const weg = await wachtOpEinde(srv.kind, WACHT_STOP_MS);
    if (!weg) {
      srv.kind.kill('SIGKILL');
      await wachtOpEinde(srv.kind, 5000);
      throw new Error('de server stopte niet binnen ' + (WACHT_STOP_MS / 1000) + ' s na SIGTERM; een nette herstart is dan niet te meten');
    }
    herstarts.netjes++;
    await opnieuw();
  }

  async function crash() {
    srv.kind.kill('SIGKILL');
    if (!await wachtOpEinde(srv.kind, 5000)) throw new Error('de server stierf niet na SIGKILL; crashherstel is niet te meten');
    herstarts.crash++;
    await opnieuw();
  }

  /* Een tabel lezen uit het bestand zelf. node:sqlite met readOnly, zodat de
     meting niets kan schrijven in de wereld die hij meet. */
  function opslag(bestand, sql, ...args) {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(path.join(datamap, bestand), { readOnly: true });
    try { return db.prepare(sql).all(...args); } finally { db.close(); }
  }

  /* Een collectie uit de kv-opslag (server/db/sqlite.js), ontsleuteld met
     dezelfde kluis als de server, via server/db/kv-lezer.js: van een omgezette
     collectie (server/db/deelrijen.js) staat in kv alleen een kopregel. null
     als hij er niet staat. */
  function collectie(naamCollectie) {
    const tekst = kvLezer().leesKvTekst(path.join(datamap, 'store.db'), naamCollectie);
    return tekst == null ? null : JSON.parse(tekst);
  }

  /* De sleutels waarvan de KALE bytes, zonder opslagsleutel, het merk dragen:
     de val in kv en, bij een omgezette collectie, haar rijen in kv_deel. Een
     kale zoektocht in kv alleen zou die rijen nooit zien. */
  function kaalInOpslag(merk) {
    return opslag('store.db', 'SELECT key FROM kv WHERE deleted = 0 AND val LIKE ?1 ' +
      'UNION SELECT sleutel FROM kv_deel WHERE val LIKE ?1', '%' + merk + '%');
  }

  /* WAAR STAAT DIT MERKTEKEN OP SCHIJF? Een scenario dat zijn uitkomst met een
     uniek merkteken maakt (een reisnaam, een notitie), kan zonder de
     opslagvorm van elk domein te kennen nagaan dat het ERGENS in de opslag
     staat -- en, net zo belangrijk, dat het na een verwijdering NERGENS meer
     staat. Gelezen uit de bestanden zelf, readOnly, met dezelfde kluis als de
     server (zonder RTG_ENC_KEY is dat een doorgeefluik). Elke rij van elke
     tabel in elk .db-bestand van de datamap; bij de kv-opslag de sleutel erbij,
     zodat de uitslag zegt WELKE collectie het draagt (samengesteld via
     server/db/kv-lezer.js, dus ook de leden die in kv_deel staan). kvTeksten
     leest alles of niets: een kv-rij die niet opent of een omgezette collectie
     die niet samen te stellen is, laat vindInOpslag gooien, en het scenario
     stopt daar; er is dan geen uitslag "niet gevonden". Een kluis- of
     auditspoor telt mee als vindplaats: dat het daar staat is waar, en een
     scenario dat "weg" bewijst, moet zelf zeggen welke vindplaats het bedoelt. */
  function vindInOpslag(merk) {
    const { DatabaseSync } = require('node:sqlite');
    const kluis = require('../../server/kluis');
    const uit = [];
    for (const bestand of fs.readdirSync(datamap).filter((f) => f.endsWith('.db')).sort()) {
      const db = new DatabaseSync(path.join(datamap, bestand), { readOnly: true });
      try {
        const tabellen = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name);
        for (const tabel of tabellen) {
          if (bestand === 'store.db' && tabel === 'kv') {
            for (const r of kvLezer().kvTeksten(db)) if (r.tekst != null && r.tekst.includes(merk)) uit.push({ bestand, tabel, sleutel: r.key });
            continue;
          }
          // de leden van een omgezette collectie tellen hierboven mee, onder haar sleutel
          if (bestand === 'store.db' && tabel === 'kv_deel') continue;
          for (const rij of db.prepare('SELECT * FROM "' + tabel.replace(/"/g, '') + '"').all()) {
            const tekst = Object.values(rij).map((v) => {
              if (typeof v !== 'string') return String(v);
              try { return kluis.ontsleutel(v); } catch (e) { return v; }
            }).join('\u0000');
            if (tekst.includes(merk)) uit.push({ bestand, tabel });
          }
        }
      } finally { db.close(); }
    }
    return uit;
  }

  function klaar() {
    // Een afgerond scenario houdt geen procesbrede opruimhaak vast.
    // Actieve werelden blijven bij procesafsluiting wel opgeruimd worden.
    process.removeListener('exit', klaar);
    try { srv.kind.kill('SIGKILL'); } catch (e) { /* al weg */ }
    try { fs.rmSync(datamap, { recursive: true, force: true }); } catch (e) { /* al weg */ }
  }
  process.on('exit', klaar);

  return { post, dubbel, afgebroken, herstart, crash, opslag, collectie, vindInOpslag, kaalInOpslag, klaar, datamap, herstarts,
    antwoorden: () => antwoorden.slice(),
    berichten: () => postvanger.berichten(datamap),
    get basis() { return srv.basis; } };
}

/* Een vers lid langs de echte registratie, met een eigen account (de
   sessiepagina en de postpagina eisen dat; een demo-persona heeft er geen). */
/* `tier`: standaard een RTG Pass; 'guest' is het gratis account (SAMENLEVING.md
   par. 11.4), waarvoor sommige deuren pas na een paspoortcontrole opengaan. */
async function nieuwLid(w, merk, tier) {
  const u = Date.now().toString().slice(-8) + Math.floor(Math.random() * 90 + 10);
  const email = (merk || 'vp') + u + '@voorbeeld.nl';
  const wachtwoord = 'geheim12345';
  const r = await w.post('/api/auth/register', { name: 'Voltooilid', email, phone: '06' + u.slice(0, 8),
    password: wachtwoord, geboortedatum: '1985-05-05', tier: tier || 'rtg' });
  if (r.status !== 200 || !r.data || !r.data.token) throw new Error('registratie lukte niet (' + r.status + ')');
  // Registratie geeft altijd guest. Een scenario dat een bestaande RTG-pas
  // vraagt, krijgt de expliciete fixture in zijn eigen tijdelijke database.
  // Dit bewijst geen betaling; die keten heeft afzonderlijke protocolproeven.
  if (!tier || tier === 'rtg') require('../../test/helper').maakBetaaldRtgTestaccount(w.datamap, email);
  return { token: r.data.token, email, wachtwoord };
}

async function inloggen(w, lid) {
  const r = await w.post('/api/auth/login', { login: lid.email, password: lid.wachtwoord });
  if (r.status !== 200 || !r.data || !r.data.token) throw new Error('inloggen lukte niet (' + r.status + ')');
  return r.data.token;
}

/* DE KANTOORWERELD: een wegwerpserver waarin een HERLEIDBAAR mens van RTG kan
   beslissen. Een Lifestyle- of Business Pass ontstaat uitsluitend na menselijke
   goedkeuring (kern/aanmeldingen/besluit.js), en de gedeelde kantoorcode is geen
   mens -- die weigert het besluit terecht. De testomgeving (NODE_ENV=test met
   RTG_DEMO=1, server/testomgeving.js) maakt bij de opstart het
   eigenaarsaccount aan; met DIE inlog beslist de proef, precies zoals
   scripts/toelatingsproef.js. Geen nieuwe deur en geen vlag in de poort: in
   productie weigert de configuratie RTG_DEMO (server/config/productie-lokaal.js),
   en de sleutel hieronder gaat alleen naar deze wegwerpserver. */
const EIGENAAR = { email: process.env.RTG_OWNER_EMAIL || 'roellie.i@gmail.com',
  wachtwoord: process.env.DEMO_PASS || 'Imran' };
const KANTOORWERELD = { RTG_DEMO: '1', RTG_OWNER_BOOTSTRAP: 'proefsleutel-voltooiwereld-2026',
  OFFICE_CODE: 'RTG-VOLTOOI-KANTOOR' };

async function eigenaarSessie(w) {
  const r = await w.post('/api/auth/login', { login: EIGENAAR.email, password: EIGENAAR.wachtwoord });
  if (r.status !== 200 || !r.data || !r.data.token) {
    throw new Error('geen eigenaarssessie (status ' + r.status + ') -- draait het scenario in de kantoorwereld (omgeving: KANTOORWERELD)?');
  }
  return r.data.token;
}

/* Een lid met een Lifestyle Pass, langs de ENIGE weg die die pas geeft: een
   vers RTG-lid vraagt hem aan, en een herleidbaar mens van het kantoor
   accepteert met een afgesproken contractbedrag. Daarna logt het lid opnieuw in
   (de pas hoort bij de nieuwe sessie). Lukt een stap niet, dan gooit dit met de
   stap erbij: een scenario dat op een Lifestyle-lid bouwt, mag niet stil met een
   RTG-lid verder. */
async function lifestyleLid(w, merk) {
  // De aanvraag begint met een gratis account. Alleen het echte eigenaarbesluit
  // hieronder kent Lifestyle toe; een vooraf gezette RTG-testpas is niet nodig.
  const lid = await nieuwLid(w, merk, 'guest');
  const a = await w.post('/api/aanmelding/aanvraag', { idem: randomUUID(), pas: 'lifestyle', naam: 'Voltooilid ' + merk,
    contact: lid.email, viaUitnodiging: true }, lid.token);
  const id = a.data && a.data.ontvangst && a.data.ontvangst.aanvraagId;
  if (a.status !== 200 || !id) throw new Error('de Lifestyle-aanvraag lukte niet (' + a.status + ')');
  const K = await eigenaarSessie(w);
  const b = await w.post('/api/aanmelding/beslis', { id, besluit: 'geaccepteerd', contractEuro: 20000 }, K);
  if (b.status !== 200) throw new Error('het kantoor kon de Lifestyle Pass niet toekennen (' + b.status + ': ' + (b.data && b.data.error) + ')');
  lid.token = await inloggen(w, lid);
  lid.aanmelding = id;
  return lid;
}

/* Een lid wiens identiteit RTG heeft gezien (niveau A3), langs de enige weg:
   het lid stuurt een beeld in, een medewerker op naam keurt goed en neemt de
   geboortedatum van het document over (routes/office/verificaties.js). Het
   beeld is een pixel; de schakels van die keuring zelf staan in het scenario
   van Identiteit aantonen (./voltooi/verificatie.js). Gooit met de stap erbij
   als het niet lukt. */
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
async function geverifieerdLid(w, merk, tier) {
  const lid = await nieuwLid(w, merk, tier);
  const u = await w.post('/api/verify/upload', { image: PIXEL }, lid.token);
  if (u.status !== 200) throw new Error('het identiteitsbewijs insturen lukte niet (' + u.status + ')');
  const K = await eigenaarSessie(w);
  const rij = ((await w.post('/api/office/verifications', {}, K)).data || {}).pending || [];
  const mijn = rij.find((x) => x.email === lid.email);
  if (!mijn) throw new Error('het lid staat niet in de verificatiewachtrij van het kantoor');
  const b = await w.post('/api/office/verify', { userId: mijn.userId || mijn.id, decision: 'approve', geboortedatum: '1985-05-05' }, K);
  if (b.status !== 200) throw new Error('het kantoor kon de identiteit niet goedkeuren (' + b.status + ')');
  lid.token = await inloggen(w, lid);
  lid.userId = mijn.userId || mijn.id;
  return lid;
}

/* EEN GEBONDEN TOESTEL. Zware handelingen (een machtiging geven, een toestel op
   afstand sluiten) vragen een bezitsbewijs: het toestel tekent elk verzoek met
   een niet-exporteerbare P-256-sleutel, zoals de browser dat doet
   (kern/identiteit/bezitsbewijs.js). Dit bindt zo'n sleutel aan de sessie langs
   de routes van "Waar ben ik aanwezig" en geeft `bewijs(methode, pad)` terug:
   de kopregel voor een getekend verzoek. Hetzelfde recept als in
   ./voltooi/sessies.js, waar het binden zelf als schakel wordt gemeten. */
async function gebondenToestel(w, tok) {
  const { webcrypto, randomBytes } = require('crypto');
  const kp = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  const jwk = await webcrypto.subtle.exportKey('jwk', kp.publicKey);
  const teken = async (t) => Buffer.from(await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' },
    kp.privateKey, Buffer.from(t, 'utf8'))).toString('base64url');
  const u = await w.post('/api/mijn/toestel/uitdaging', {}, tok);
  if (!u.data || !u.data.nonce) throw new Error('geen uitdaging voor het toestel (' + u.status + ')');
  const b = await w.post('/api/mijn/toestel/bind', { jwk, handtekening: await teken(u.data.nonce), naam: 'Voltooitoestel' }, tok);
  if (b.status !== 200) throw new Error('het toestel binden lukte niet (' + b.status + ')');
  const bewijs = async (methode, pad) => {
    const kop = Buffer.from(JSON.stringify({ methode, pad, tijd: Date.now(),
      jti: 'v' + randomBytes(12).toString('base64url').replace(/[^A-Za-z0-9_-]/g, 'x') })).toString('base64url');
    return { 'rtg-bezitsbewijs': kop + '.' + await teken(kop) };
  };
  return { bewijs };
}

/* TWEE LEDEN DIE ELKAAR KENNEN, langs de Salon: A zoekt B op codenaam, stuurt
   een verzoek, B accepteert (routes/social/leden.js). Veel beloftes rusten op
   een bestaande connectie (de veiligheidskring, berichten, samen betalen); de
   proef maakt die connectie zoals leden dat doen, en legt hem niet neer. Geeft
   per lid de sessiesleutel (`key`, waarop de vriendenlaag draait) en de
   codenaam terug. */
async function verbind(w, A, B) {
  const ca = (await w.post('/api/member/connections', {}, A.token)).data || {};
  const cb = (await w.post('/api/member/connections', {}, B.token)).data || {};
  const f = await w.post('/api/member/find', { q: cb.codename }, A.token);
  const doel = ((f.data && f.data.results) || []).find((x) => x.codename === cb.codename);
  if (!doel) throw new Error('A vindt B niet op codenaam (' + f.status + ')');
  const c = await w.post('/api/member/connect', { key: doel.key }, A.token);
  if (c.status !== 200) throw new Error('het verzoek van A aan B lukte niet (' + c.status + ')');
  const r = await w.post('/api/member/connect/respond', { key: ca.me, action: 'accept' }, B.token);
  if (r.status !== 200 || (r.data && r.data.status) !== 'verbonden') throw new Error('B kon A niet accepteren (' + r.status + ')');
  return { a: { key: ca.me, codenaam: ca.codename }, b: { key: cb.me, codenaam: cb.codename } };
}

/* EEN MEDEWERKER VAN HET KANTOOR OP NAAM, langs de enige weg die die rol aan
   een account hangt (AUTHORITY.md fase 2): een vers lid, de eigenaar maakt een
   uitnodiging op zijn codenaam, het lid koppelt de kantoorrol met die
   uitnodiging en start daarna met zijn eigen account een kantoorsessie
   (/api/account/start, rol kantoor) -- precies wat RTG One, Decision Room en
   Project Room zelf doen. Buiten productie maakt de eigenaar de uitnodiging
   zonder passkey (de terugval die de route zelf zo noemt). Geeft het lid terug
   met `kantoor` (de kantoorsessie) en `codenaam`. */
async function kantoorMedewerker(w, merk) {
  const lid = await nieuwLid(w, merk);
  const c = (await w.post('/api/member/connections', {}, lid.token)).data || {};
  if (!c.codename) throw new Error('het nieuwe lid heeft geen codenaam');
  const K = await eigenaarSessie(w);
  const u = await w.post('/api/office/kantoor/uitnodiging', { codenaam: c.codename, idem: 'voltooi-' + merk + '-' + c.codename }, K);
  if (u.status !== 200 || !u.data || !u.data.code) throw new Error('de eigenaar kon geen kantooruitnodiging maken (' + u.status + ')');
  const k = await w.post('/api/account/koppel', { soort: 'kantoor', uitnodiging: u.data.code }, lid.token);
  if (k.status !== 200) throw new Error('de kantoorrol koppelen lukte niet (' + k.status + ')');
  const s = await w.post('/api/account/start', { rol: 'kantoor' }, lid.token);
  if (s.status !== 200 || !s.data || !s.data.token) throw new Error('de kantoorsessie starten lukte niet (' + s.status + ')');
  lid.codenaam = c.codename;
  lid.key = c.me;
  lid.kantoor = s.data.token;
  return lid;
}

module.exports = { maakWereld, nieuwLid, inloggen, eigenaarSessie, lifestyleLid, geverifieerdLid, gebondenToestel, verbind, kantoorMedewerker, KANTOORWERELD };
