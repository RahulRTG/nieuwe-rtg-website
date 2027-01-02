/* EEN VERSE DATABASE: ELK ADRES EEN KEER, EN GEEN ENKEL ADRES VALT OM.

   WAAROM DEZE TOETS ER IS. Op 28 december 2026 bleek een lege productie op
   PostgreSQL onbruikbaar: de eerste bezoeker van buiten kreeg op elke pagina een
   500, en van de adressen die een lid, een zaak of het kantoor aanroept vielen er
   honderden om. Alle toetsen waren groen. Zij draaien op een gezaaide database of
   op een opslag die een vergeten save() laat zitten, en op een gezaaide database
   bestaat vrijwel elke bak al. De oorzaak was overal dezelfde: een lezer die bij
   zijn eerste blik iets klaarlegt. De responsepoort van PostgreSQL weigert zo'n
   antwoord (server/db/postgres-verzoeken.js), en daar heeft zij gelijk in.

   Wat hij doet. Een lege database en een server zoals hij in productie staat.
   Eerst de bezoeker van buiten. Dan de eerste dag langs de echte deuren
   (test/lib/eerste-dag.js), en na elke stap alle adressen die daardoor opengaan:
   het eerste lid, het kantoor en het technische bord, zijn werkruimte, entiteit en
   onderneming, de eerste zaak, en per branche een zaak die vandaag is goedgekeurd. De
   adressen komen uit DEKKING.json, dus een nieuw adres loopt vanzelf mee. Tijdens zo'n
   ronde bewaart de requestcommit niets (test/lib/verzoekcommit-stil.js): elk adres ziet
   dezelfde lege database, in welke volgorde dan ook. Daarna nog een keer in de
   demostand, voor de producten die in productie dicht zijn: een betaalde RTG Pass, een
   Business Pass, een gezin met een kind in de klas, een school, een genootschap, een lab,
   een stadsafdeling, een festival, en de branches waar een vergunning of een uitnodiging
   voor nodig is.

   Wat hij NIET bewijst:
   - dat het antwoord klopt. Elk adres krijgt een lege opdracht en zegt dus vaak nee;
     dat is goed. Fout is een 500, een opslag die weigert, geen antwoord, of een adres
     dat pas NA zijn antwoord bewaart. Een 503 van een product dat bewust dicht is telt
     niet als fout;
   - iets over een deur waar deze proef geen sleutel van heeft, zoals die van een
     app-ontwikkelaar, een rekening bij de bank of een personeelssysteem van buiten. Zo'n
     adres zegt nee voordat zijn lezer draait. De laatste toets telt ze, noemt de families
     en houdt een bovengrens.

   De regel per onderdeel: test/leeszonderscheppen-verse-database.test.js. De regel
   van de poort: test/legebak.test.js. Deze toets hoort bij de verplichte
   PostgreSQL-lijst (scripts/lib/pg-toetslijst.js).
   Draai: DATABASE_URL=postgres://... node --test test/verse-database.pg.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopNet, maakBetaaldRtgTestaccount, kantoorAlsPersoon, keurLidGoed, elevateTier } = require('./helper');
const { OWNER_EMAIL } = require('../server/eigenaar');
const eersteDag = require('./lib/eerste-dag');

const BRON = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!BRON, 'DATABASE_URL ontbreekt; een verse database vraagt PostgreSQL');

/* Elk adres zonder iets in te vullen, met wie er aanklopt. */
const VAN = { lid: [], zaak: [], kantoor: [], techniek: [] };
for (const regel of require('../DEKKING.json').aangeraakt) {
  const [methode, pad] = regel.split(' ');
  const wie = /^\/api\/(supplier|staff)\//.test(pad) ? 'zaak' : /^\/api\/techniek\//.test(pad) ? 'techniek'
    : /^\/api\/(office|boardroom|kantoor|command|cluster|rtfkantoor)(\/|$)/.test(pad) ? 'kantoor' : 'lid';
  VAN[wie].push({ methode, pad });
}
const naamVan = adres => adres.methode + ' ' + adres.pad;
// waar het pad een nummer of een sleutel verwacht en `vul` er geen geeft, staat er een die niet bestaat
const ingevuld = (pad, vul = {}) => pad.replace(/:(\w+)/g, (_, naam) => vul[naam] || 'bestaat-niet');
const LES = /^\/api\/foundation\/(les|bord|schrift|opgave|opgaven|agenda)(\/|$)/;
const onder = regel => VAN.lid.filter(({ pad }) => regel.test(pad));
/* Zegt een adres tegen een lid dat hier iemand anders hoort te staan, dan gaat het mee in die ronde. */
const HOORT_BIJ = [['kantoor', /Geen backoffice-sessie/], ['zaak', /Niet ingelogd als leverancier/]];

/* Een adres dat voor een branche bestaat zegt tegen elke andere zaak nee voordat het iets leest.
   Per branche dus een eigen zaak, en dan alleen de adressen van die branche: de naam achter
   /api/supplier/ of /api/staff/. */
const familie = pad => pad.split('/')[/^\/api\/(supplier|staff)\//.test(pad) ? 3 : 2] || pad;
const BRANCHES = {
  // vandaag goedgekeurd: het soort zaak en zijn families
  productie: { boerderij: 'boerderij', groothandel: 'groothandel', journalistiek: 'redactie', rijschool: 'vak', kantoorgebouw: 'gebouw',
    retail: 'retail mode', creator: 'creator', wintersport: 'alpine', marina: 'marina', petcare: 'petcare', fitnessclub: 'fitclub',
    vracht: 'vracht', golfclub: 'golf', beautysalon: 'beauty', charter: 'mob charter boot ghost flits', verhuur: 'huur verkoop auto',
    professioneel: 'advies', restaurant: 'ticket activiteit bezorg programma', vastgoed: 'pand aanbieding bezichtiging bod vastgoed',
    activiteit: 'transfer' },
  // de code van een zaak uit de demostand; de zorg en de hulpdiensten delen hun families
  demo: { RIJK: 'overheid', FCRTG: 'sport', AEGIS: 'beveiliging', LUCHT: 'lucht', GARNIZOEN: 'def', CONSULTA: 'hulp zorg keten',
    CANMISSES: 'hulp zorg', BOMBERS: 'hulp keten', SEGUR: 'zorgpolis polis', GEMEENTE: 'gemeente', KMAR: 'kmar', NIDO: 'opvang',
    TRANSIT: 'ov mob', AURELIA: 'weddings', CLARA: 'care' }
};

/* Deze twee sluiten de sessie waarmee de rest nog moet kijken. Zij lopen niet mee in de
   ronde maar komen erna aan de beurt, elk met een eigen lid en zonder dempen. */
// en deze twee sluiten de les: die komen aan de beurt als elke rol erin is geweest
const LES_SLUIT = ['/api/foundation/les/sluit', '/api/les/sluit'];
const SLUIT = ['/api/logout', '/api/privacy/delete'];

/* De opslag die niet kon bevestigen. Zo'n antwoord draagt geen code (db/opslagfout.js, db/opstartpoort). */
const OPSLAG = /opslagbevestiging|duurzaam bevestigen|laadt zijn gegevens|schrijfgezond/i;
/* Een dichte deur meet niets. De voorlader legt de drukte-grens van De Wacht hoger; gaat de deur
   toch op een kier, dan is de ronde mislukt en niet stil groen. */
const KIER = /op een kier gezet/;

/* Wat in deze proef minstens een keer voorbij de deur kwam, over alle rondes heen. Een nee dat
   alleen zegt dat er geen werkruimte, gezin of zaak achter de vraag staat is ook een deur: dan is
   het adres niet bekeken, welk nummer er ook boven het antwoord staat. */
const binnen = new Set(); let rondgekomen = 0;
const DEUR = new RegExp(['Kies een werkruimte', 'Dit (bedrijf|gezin) kennen', 'opnieuw in bij je gezin', 'staat niet op (uw naam|naam van uw zaak)',
  'Dit (onderzoek|lab|genootschap) bestaat niet', 'Deze (stadsafdeling bestaat|les kennen)', 'Klas niet gevonden', 'geen enkele organisatie'].join('|'));
const voorDeDeur = r => [401, 403, 409, 503].includes(r.status) || (r.status >= 400 && DEUR.test(r.tekst));

async function verseServer(t, env) {
  const db = await require('./lib/living-world-pg-database')(BRON);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-verse-db-')), vlag = path.join(tmp, 'stil');
  let srv;   // ook een server die niet opkomt laat geen database en geen map achter
  t.after(async () => {
    try { if (srv) await stopNet(srv.child); await db.close(); } finally { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
  });
  srv = await startServer({ env: { ...env(tmp), DATABASE_URL: db.url, PG_URL: '', RTG_PROEF_STIL: vlag,
    NODE_OPTIONS: ((process.env.NODE_OPTIONS || '') + ' -r ' + path.join(__dirname, 'lib', 'verzoekcommit-stil.js')).trim() } });
  let teller = 0;
  const vraag = async (methode, pad, body, token, teken) => {
    // elke tweehonderd vragen een ander adres van buiten: de deurrem van 300 per minuut is hier niet het onderwerp
    const kop = { 'Content-Type': 'application/json', 'X-Forwarded-Proto': 'https', 'X-Forwarded-For': '203.0.113.' + (1 + Math.floor(teller++ / 200) % 250) };
    if (token) kop.Authorization = 'Bearer ' + token;
    if (teken) {
      const bewijs = Buffer.from(JSON.stringify({ jti: require('node:crypto').randomUUID(), tijd: Date.now(), methode, pad })).toString('base64url');
      kop['RTG-Bezitsbewijs'] = bewijs + '.' + await teken(bewijs);
    }
    const r = await fetch(srv.base + pad, { method: methode, headers: kop, redirect: 'manual', signal: AbortSignal.timeout(20000),
      ...(methode === 'GET' ? {} : { body: JSON.stringify(body || {}) }) });
    if (/event-stream/.test(r.headers.get('content-type') || '')) { await r.body.cancel(); return { status: r.status, body: {}, tekst: '' }; }
    const tekst = await r.text(); let b = {};
    try { b = JSON.parse(tekst); } catch (e) {}
    return { status: r.status, body: b, tekst: tekst.slice(0, 300) };
  };
  /* Een klok van het huis die buiten een verzoek om bewaart, zet de opslag een
     tiende seconde dicht voor iedereen; het antwoord zegt dan met Retry-After dat je
     het nog eens moet proberen. Dat doet een scherm, en dat doen wij dus ook. Een
     adres dat de opslag in zijn antwoord dichtgooit doet dat elke keer, en blijft dus
     staan. Wie dat pas na zijn antwoord doet treft een ander: die schrijft de voorlader
     op, en teLaat() leest dat aan het eind van de proef. */
  let gewacht = 0;
  const metGeduld = async (...wat) => {
    for (let keer = 0; ; keer++) {
      const r = await vraag(...wat);
      if (r.status !== 503 || !OPSLAG.test(r.tekst) || keer > 7) return r;
      gewacht++; await new Promise(ja => setTimeout(ja, 250));
    }
  };
  const post = (pad, body, token) => metGeduld('POST', pad, body, token);

  /* Alle adressen van een deur, zes tegelijk. Geeft hoeveel er slaagden. `leeft` is het adres dat
     zegt of de sessie er na de ronde nog is, `vul` wat er in een pad op de plek van :naam komt. */
  const elders = { lid: new Set(), zaak: new Set(), kantoor: new Set(), techniek: new Set() };
  async function veeg(wie, token, leeft, { adressen = [...VAN[wie], ...elders[wie]], naam = wie, body = {}, vul } = {}) {
    fs.writeFileSync(vlag, '');
    const rij = adressen.filter(({ pad }) => !SLUIT.includes(pad) && !LES_SLUIT.includes(pad)), fout = [], tel = { gelukt: 0, dicht: 0, binnen: 0 };
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let adres; (adres = rij.shift());) {
        try {
          const r = await metGeduld(adres.methode, ingevuld(adres.pad, vul), body, token);
          if (r.status < 400) tel.gelukt++;
          if (!voorDeDeur(r)) { binnen.add(naamVan(adres)); tel.binnen++; }
          if (r.status === 500 || (r.status > 500 && (OPSLAG.test(r.tekst) || KIER.test(r.tekst)))) fout.push(naamVan(adres) + ' -> ' + r.status + ' ' + (r.body.error || r.tekst));
          else if (r.status > 500) tel.dicht++;
          else if (r.status === 401) for (const [deur, zin] of HOORT_BIJ) if (deur !== wie && zin.test(r.tekst)) elders[deur].add(adres);
        } catch (e) { fout.push(naamVan(adres) + ' -> geen antwoord (' + e.message + ')'); }
      }
    }));
    fs.rmSync(vlag);
    assert.deepEqual(fout.sort(), [], naam + ': ' + fout.length + ' van ' + adressen.length + ' adressen vallen om op een verse database');
    // een ronde waarin de sessie halverwege dichtging heeft niets gemeten
    const nog = await metGeduld(...(leeft.startsWith('GET ') ? ['GET', leeft.slice(4)] : ['POST', leeft]), {}, token);
    assert.equal(nog.status, 200, naam + ': de sessie leeft na de ronde nog: ' + nog.tekst);
    t.diagnostic(naam + ': ' + adressen.length + ' adressen, ' + tel.gelukt + ' gelukt, ' + tel.dicht + ' bewust dicht, ' + gewacht + ' keer opnieuw geprobeerd');
    return tel;
  }
  /* De adressen van een branche, met een zaak uit die branche. Komt er geen enkele binnen, dan
     is dit niet zijn deur en bewijst de ronde niets. */
  async function branche(naam, families, token) {
    const adressen = [...VAN.zaak, ...elders.zaak].filter(({ pad }) => families.split(' ').includes(familie(pad)));
    const tel = await veeg('zaak', token, '/api/supplier/state', { adressen, naam });
    assert.ok(tel.binnen > 0, naam + ': van ' + adressen.length + ' adressen (' + families + ') ging er geen enkel open');
  }
  // de adressen die nog iets wilden bewaren toen hun antwoord al weg was
  const teLaat = () => fs.existsSync(vlag + '-te-laat') ? [...new Set(fs.readFileSync(vlag + '-te-laat', 'utf8').trim().split('\n'))].sort() : [];
  return { ...srv, tmp, vlag, vraag: metGeduld, post, veeg, branche, teLaat };
}

/* Twee servers met elk een eigen database, tegelijk: ze delen niets, en samen kost het de helft. */
test.describe('een verse database', { concurrency: 2 }, () => {
  test('productie: van de eerste bezoeker tot de eerste zaak valt geen enkel adres om', { timeout: 420000 }, async t => {
    assert.ok(VAN.lid.length > 3000 && VAN.zaak.length > 900 && VAN.kantoor.length > 600 && VAN.techniek.length > 50, 'de adressenlijst is er');
    const s = await verseServer(t, eersteDag.productie);
    for (const pad of ['/', '/apps/app.html', '/api/ready']) assert.equal((await s.vraag('GET', pad)).status, 200, 'de allereerste bezoeker van buiten opent ' + pad);

    const dag = eersteDag(s.post), lid = await dag.lid('Eerste Lid', 'eerste-lid@voorbeeld.test');
    assert.ok((await s.veeg('lid', lid, '/api/auth/me')).gelukt > 400);

    // Zonder protocolnummer zegt de uitvoeringslaag 409 voordat hij iets leest; dan is er niets bekeken.
    const eap = onder(/^\/api\/member\/doe\/eap\//);
    assert.ok((await s.veeg('lid', lid, '/api/auth/me', { adressen: eap, naam: 'uitvoering', body: { protocol: 1 } })).binnen > 0, 'de uitvoeringslaag ging open');

    // De chatdeur vraagt een echte geaccepteerde verbinding. Een leeg lijf
    // bewijst anders alleen dat vreemden geen gesprek kunnen openen.
    const vriend = await dag.lid('Eerste Vriend', 'eerste-vriend@voorbeeld.test');
    const mij = (await dag.stap('/api/member/connections', {}, lid)).me;
    const ander = (await dag.stap('/api/member/connections', {}, vriend)).me;
    await dag.stap('/api/member/connect', { key: ander }, lid);
    await dag.stap('/api/member/connect/respond', { key: mij, action: 'accept' }, vriend);
    // Ophangen blijft beschikbaar zonder een productie-TURN-provider.
    const chat = await s.veeg('lid', lid, '/api/auth/me', {
      adressen: onder(/^\/api\/member\/(dm(?:\/send)?|call)$/), naam: 'bevestigd contact',
      body: { withKey: ander, toKey: ander, kind: 'hangup' }
    });
    assert.equal(chat.binnen, 3, 'de echte contactdeur is gepasseerd bij lezen, sturen en bellen');
    await require('./lib/naamdeling-ronde').naamDeelRonde(async (pad, body, actor) => {
      const r = await s.vraag('POST', '/api' + pad, body, actor.token, actor.teken);
      if (r.status === 200 && pad.startsWith('/member/naam/delen/')) binnen.add('POST /api' + pad);
      return r;
    }, lid, vriend);

    /* TEGENPROEF: tijdens een ronde blijft er niets staan, en erna wel weer. */
    const inlog = async email => (await s.post('/api/auth/login', { login: email, password: eersteDag.WACHTWOORD, pasApp: 'rtg' })).status;
    fs.writeFileSync(s.vlag, '');
    await dag.lid('Vluchtig Lid', 'vluchtig@voorbeeld.test');
    fs.rmSync(s.vlag);
    assert.equal(await inlog('vluchtig@voorbeeld.test'), 401);

    for (const [i, pad] of SLUIT.entries()) {
      const email = 'vertrekt-' + i + '@voorbeeld.test', weg = await dag.lid('Vertrekt ' + i, email);
      assert.equal(await inlog(email), 200, 'buiten een ronde blijft een lid wel staan');
      await dag.stap(pad, {}, weg);
      assert.equal((await s.post('/api/auth/me', {}, weg)).status, 401, pad + ' sluit de sessie');
      assert.equal(await inlog(email), pad === '/api/logout' ? 200 : 401, pad + ': en wat er daarna van het account over is');
    }

    const { eigen, kantoor, techniek } = await dag.eigenaar();
    assert.ok((await s.veeg('kantoor', kantoor, '/api/office/state')).gelukt > 250);
    assert.ok((await s.veeg('techniek', techniek, '/api/techniek/vingerafdruk')).gelukt > 20);

    /* Wat een lid zelf begint: een werkruimte, een entiteit en een onderneming, en het bureau van
       de eigenaar. Zonder zo'n nummer in de vraag zegt elk van deze adressen nee aan de deur. */
    const { werkruimte } = await dag.stap('/api/bedrijf/werkruimte/maak', { naam: 'Proef BV' }, lid);
    const entiteit = (await dag.stap('/api/concern/entiteit/nieuw', { naam: 'Proef BV', soort: 'bv', rechtsvorm: 'bv', land: 'NL' }, lid)).entiteit.id;
    const onderneming = (await dag.stap('/api/onderneming/nieuw', { naam: 'Proef', werktitel: 'Proef' }, lid)).onderneming.id;
    for (const [naam, regel, body, token, minstens] of [
      ['werkruimte', /^\/api\/(bedrijf|tenant)\//, { werkruimte }, lid, 30],
      ['entiteit', /^\/api\/concern\//, { id: entiteit, entiteit, entiteitId: entiteit }, lid, 15],
      ['onderneming', /^\/api\/onderneming\//, { id: onderneming, onderneming, ondernemingId: onderneming }, lid, 18],
      ['werkplek', /^\/api\/werkplek\//, { code: 'rtg', huis: 'rtg', bedrijf: 'rtg' }, eigen, 15]
    ]) assert.ok((await s.veeg('lid', token, '/api/auth/me', { adressen: onder(regel), naam, body })).gelukt > minstens, naam);

    const { zaak } = await dag.eersteZaak(kantoor);
    assert.ok((await s.veeg('zaak', zaak, '/api/supplier/state')).gelukt > 220);
    for (const [soort, families] of Object.entries(BRANCHES.productie)) await s.branche(soort, families, (await dag.eersteZaak(kantoor, soort)).zaak);
    assert.deepEqual(s.teLaat(), [], 'deze adressen bewaren pas na hun antwoord; dat zet de opslag dicht voor iedereen');
    rondgekomen++;
  });

  test('demo: ook wat in productie nog dicht is valt niet om', { timeout: 420000 }, async t => {
    const s = await verseServer(t, tmp => ({ RTG_DATA_DIR: tmp, RTG_DEMO: '1', SMTP_URL: '', RTG_AI_UIT: '1' }));
    const dag = eersteDag(s.post), email = 'betaald-lid@voorbeeld.test';
    await dag.lid('Betaald Lid', email);
    maakBetaaldRtgTestaccount(s.tmp, email);
    const lid = (await dag.stap('/api/auth/login', { login: email, password: eersteDag.WACHTWOORD, pasApp: 'rtg' })).token;
    assert.equal((await dag.stap('/api/auth/me', {}, lid)).user.tier, 'rtg', 'met een betaalde pas');
    assert.ok((await s.veeg('lid', lid, '/api/auth/me')).gelukt > 480);
    const baas = async code => {
      const { staff } = await dag.stap('/api/supplier/roster', { code });
      return (await dag.stap('/api/supplier/login', { code, staffId: staff.find(x => x.role === 'manager').id, pin: '1234' })).token;
    };
    const gezin = await dag.stap('/api/foundation/gezin/maak', { gezinsnaam: 'Proef', naam: 'Ouder', pin: '1234', bevoegdGezin: true, privacyAkkoord: true });
    const { profiel } = await dag.stap('/api/foundation/gezin/profiel/maak', { code: gezin.code, token: gezin.token, naam: 'Kind Proef', rol: 'kind', groep: 'kind' });
    const kind = (await dag.stap('/api/foundation/gezin/profiel/kies', { gezinscode: gezin.gezinscode, profielId: profiel.id })).token;
    const thuis = 'GET /api/foundation/gezin/' + gezin.code + '/ochtend';
    assert.ok((await s.veeg('lid', gezin.token, thuis, { adressen: onder(/^\/api\/(foundation|rtf)\//),
      naam: 'gezin', body: { code: gezin.code, token: gezin.token }, vul: { code: gezin.code } })).gelukt > 120);

    /* Een school met een leraar en een klas, en daarna wat een lid, het kantoor en een zaak zelf
       beginnen: een genootschap, een onderzoekslab, een stadsafdeling en een festival. */
    const kantoor = await kantoorAlsPersoon(s.base, null, OWNER_EMAIL), op = '/api/foundation/school/';
    const { schoolCode, beheerToken } = await dag.stap(op + 'school/maak', { naam: 'Proefschool', plaats: 'Delft' });
    await dag.stap('/api/office/school/decide', { code: schoolCode, action: 'goedkeuren' }, kantoor);
    const { personeelId, personeelToken } = await dag.stap(op + 'personeel/aanmeld', { schoolCode, naam: 'Juf Proef', rol: 'leraar' });
    await dag.stap(op + 'personeel/besluit', { schoolCode, beheerToken, personeelId, akkoord: true });
    const klas = await dag.stap(op + 'leraar/klas/maak', { schoolCode, personeelToken, naam: 'Groep 4' });
    await dag.stap(op + 'koppel', { code: gezin.code, token: kind, klasCode: klas.code });
    /* Een open les met een leerling erin: het bord, het schrift en de opgaven, en de quizles op de
       klas-PDA. Zonder lessleutel zegt elk van deze adressen nee aan de deur. */
    const les = await dag.stap('/api/foundation/les/maak', { vak: 'Rekenen', naam: 'Juf Proef' }, lid);
    const mee = await dag.stap('/api/foundation/les/join', { lescode: les.lescode, naam: 'Kind Proef', gezinCode: gezin.code, gezinToken: kind });
    const quiz = await dag.stap('/api/les/maak', { onderwerp: 'breuken', niveau: 'kind' });
    const speler = await dag.stap('/api/les/mee', { code: quiz.code, naam: 'Kind Proef' });
    const groep = (await dag.stap('/api/genootschap/richt-op', { naam: 'Proefkring', soort: 'openbaar' }, lid)).groep.id;
    const lab = (await dag.stap('/api/lab2/lab/maak', { stad: 'Proefstad', naam: 'Proeflab' }, kantoor)).lab.id;
    // Onderzoeksroutes vragen een onderzoek, niet het id van het lab erboven.
    // Maak het langs de echte deur; de veeg bewaart daarna nog steeds niets.
    const onderzoek = (await dag.stap('/api/lab2/studie/maak', { labId: lab,
      titel: 'Zitplekken bij de school', soort: 'leefomgeving',
      vraagstuk: 'Welke zitplekken gebruiken buurtbewoners bij de school?',
      doel: 'Begrijpen waar zitplekken nodig zijn' }, kantoor)).studie.id;
    const stad = (await dag.stap('/api/rtfos/stad/maak', { naam: 'Haarlem' }, kantoor)).stad.id;
    await dag.stap('/api/rtfos/stad/status', { id: stad, status: 'actief' }, kantoor);
    const gastheer = await baas('ESVEDRA'), festival = (await dag.stap('/api/festival/nieuw', { naam: 'Proeffeest' }, gastheer)).festival.id;
    const editie = (await dag.stap('/api/festival/editie', { festival, jaar: 2027 }, gastheer)).editie.id;
    for (const [naam, regel, body, token, leeft, minstens] of [
      ['school', /^\/api\/foundation\/school\//, { schoolCode, beheerToken, personeelToken, klasCode: klas.code, code: gezin.code, token: gezin.token }, gezin.token, thuis, 60],
      ['leerling', /^\/api\/(foundation|rtf)\//, { code: gezin.code, token: kind, klasCode: klas.code, profielId: profiel.id }, kind, thuis, 110],
      ['begeleider', LES, { code: les.lesId }, les.token, 'GET /api/foundation/les/' + les.lesId, 4],
      ['klasgenoot', LES, { code: les.lesId, studentId: mee.studentId }, mee.token, 'GET /api/foundation/les/' + les.lesId, 3],
      ['klas-PDA', /^\/api\/les\//, { code: quiz.code, leraarToken: quiz.leraarToken, naam: 'Kind Proef', deelnemerToken: speler.deelnemerToken }, lid, '/api/auth/me', 3],
      ['genootschap', /^\/api\/genootschap\//, { groep, id: groep }, lid, '/api/auth/me', 12],
      ['lab', /^\/api\/lab2\//, { labId: lab, lab, id: lab }, kantoor, '/api/office/state', 11],
      ['onderzoek', /^\/api\/lab2\/(studie|mens|thema|themas|bewijs|werk|uit|uitleen|vraag|publicatie|protocol)(\/|$)/,
        { id: onderzoek, studieId: onderzoek, labId: lab }, kantoor, '/api/office/state', 1],
      ['stad', /^\/api\/rtfos\//, { stadId: stad, stad, id: stad }, kantoor, '/api/office/state', 30],
      ['festival', /^\/api\/festival\//, { festival, editie, id: festival }, gastheer, '/api/supplier/state', 13]
    ]) assert.ok((await s.veeg('lid', token, leeft, { adressen: onder(regel), naam, body, vul: { code: gezin.code, ...(LES === regel ? { code: les.lesId, studentId: mee.studentId } : {}) } })).gelukt > minstens, naam);
    for (const [i, wat] of [{ code: les.lesId, token: les.token }, { code: quiz.code, leraarToken: quiz.leraarToken }].entries()) {
      await dag.stap(LES_SLUIT[i], wat, i ? lid : les.token);
      binnen.add('POST ' + LES_SLUIT[i]);
    }
    assert.notEqual((await s.vraag('GET', '/api/foundation/les/' + les.lesId, {}, les.token)).status, 200, 'na het sluiten opent de lessleutel niets meer');

    /* De hoogste pas, langs de keuring en het besluit van een mens, en alleen voor wat de
       RTG Pass niet open kreeg. */
    const zakelijk = 'business-lid@voorbeeld.test', aanvrager = await dag.lid('Business Lid', zakelijk);
    await keurLidGoed(s.base, aanvrager, (await dag.stap('/api/auth/me', {}, aanvrager)).user.codename);
    await elevateTier(s.base, aanvrager, 'business');
    const business = (await dag.stap('/api/auth/login', { login: zakelijk, password: eersteDag.WACHTWOORD, pasApp: 'business' })).token;
    assert.equal((await dag.stap('/api/auth/me', {}, business)).user.tier, 'business');
    await s.veeg('lid', business, '/api/auth/me', { adressen: VAN.lid.filter(adres => !binnen.has(naamVan(adres))), naam: 'business' });

    assert.ok((await s.veeg('zaak', await baas('KIKUNOI'), '/api/supplier/state')).gelukt > 220);
    for (const [code, families] of Object.entries(BRANCHES.demo)) await s.branche(code, families, await baas(code));
    assert.ok((await s.veeg('kantoor', kantoor, '/api/office/state')).gelukt > 250);
    assert.deepEqual(s.teLaat(), [], 'deze adressen bewaren pas na hun antwoord; dat zet de opslag dicht voor iedereen');
    rondgekomen++;
  });
});

test('wat deze proef niet zag: adressen die nergens verder kwamen dan de deur', t => {
  assert.equal(rondgekomen, 2, 'niet geteld: een ronde hierboven is niet afgemaakt');
  const rest = Object.values(VAN).flat().filter(adres => !binnen.has(naamVan(adres))), per = {};
  for (const { pad } of rest) { const f = familie(pad); per[f] = (per[f] || 0) + 1; }
  const lijst = Object.entries(per).sort((a, b) => b[1] - a[1]).map(([f, n]) => f + ' ' + n).join(', ');
  t.diagnostic(rest.length + ' van ' + Object.values(VAN).flat().length + ' adressen kwamen nergens voorbij de deur: ' + lijst);
  if (rest.length >= 520) t.diagnostic('onbereikte adressen: ' + JSON.stringify(rest.map(naamVan)));
  assert.ok(rest.length < 520, 'voor ' + rest.length + ' adressen heeft deze proef geen sleutel; hoort er een ronde of een branche bij? ' + lijst);
});
