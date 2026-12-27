/* WAT EEN LID OPENBAAR ZETTE EN SAMEN MET EEN ANDER DEED, NADAT HET ZIJN GEGEVENS LIET
   VERWIJDEREN (AVG art. 17; server/kern/vergeten/eigenladen.js), door de echte routes.

   Naast test/vergeten-eigen-route.test.js, met leden die hun paspoort lieten zien: zonder dat
   gaan de twee ontmoetapps niet open. Daar bleef een verwijderd lid gewoon kandidaat, met wat
   hij over zichzelf schreef. Zijn video's, zijn muziek, zijn Podium-kanaal en zijn suite stonden
   er ook nog.

   Wilma en Bram lopen dezelfde weg, elk met de ander als wederpartij. Wilma verwijdert haar
   gegevens; van Bram moet alles er nog staan. Wat zij onder ZIJN werk schreef blijft daar
   staan, zonder haar naam (server/kern/vergeten/anoniem.js).

   De opslag kiest de omgeving, dus deze toets draait ook op PostgreSQL.

   Draai: node --test test/vergeten-openbaar-route.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, stopNet, kantoorAlsPersoon, elevateTier } = require('./helper');
const { dag } = require('./lib/eigensporen');
const { ZALEN } = require('../server/kern/residentie/zalen');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vergeten-openbaar-'));
const WACHTWOORD = 'geheim12345';
const ENV = { NODE_ENV: 'test', RTG_DEMO: '1', RTG_DATA_DIR: TMP, RTG_AI_UIT: '1', SMTP_URL: '' };
const PASFOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const FOTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAADHRFWHRHUFMANTIuMSw0LjMwjiV2AAAAFUlEQVR4nGOokNP4D8IMJxZE/QdhAEXMCP2u5XZBAAAAAElFTkSuQmCC', 'base64');
const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(2000, 7)]);
const MP3 = Buffer.concat([Buffer.from('ID3\x04\x00\x00\x00\x00\x00\x00', 'latin1'), Buffer.alloc(256, 7)]);
let BASE, child, kantoor, wilma, bram, paar, voor, na;

async function api(pad, body, token, koppen) {
  const headers = { 'Content-Type': 'application/json', ...koppen };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + pad, { method: 'POST', headers, body: Buffer.isBuffer(body) ? body : JSON.stringify(body || {}) });
  const tekst = await r.text();
  let uit; try { uit = JSON.parse(tekst); } catch (e) { uit = { rauw: tekst }; }
  return { status: r.status, body: uit };
}
async function lukt(pad, body, token, koppen) {
  const r = await api(pad, body, token, koppen);
  assert.equal(r.status, 200, pad + ' landt: ' + JSON.stringify(r.body).slice(0, 240));
  return r.body;
}
/* Welke bestanden er liggen, los van de opslag zelf: een foto, een spraakbericht, een film. */
const bestanden = () => fs.readdirSync(TMP, { recursive: true }).map(String)
  .filter((f) => /^(media|theater)[\\/]/.test(f) && fs.statSync(path.join(TMP, f)).isFile()).sort();
async function erbij(doe) {
  const eerst = new Set(bestanden()); await doe();
  const nieuw = bestanden().filter((f) => !eerst.has(f));
  assert.ok(nieuw.length, 'er kwam een bestand op schijf bij');
  return nieuw;
}

async function nieuwLid(naam, staart) {
  const email = naam + '@example.test';
  const { token } = await lukt('/api/auth/register', { name: naam + ' Proef', email, phone: '0612' + String(Date.now()).slice(-6),
    password: WACHTWOORD, geboortedatum: '1990-05-05', tier: 'rtg' });
  await elevateTier(BASE, token, 'lifestyle', kantoor);
  const heet = async () => (await lukt('/api/state', {}, token)).state.user.codename;
  const eerst = await heet();
  await lukt('/api/verify/upload', { image: PASFOTO }, token);
  await lukt('/api/verify/selfie', { image: PASFOTO }, token);
  const rij = (await lukt('/api/office/verifications', {}, kantoor)).pending.find((p) => p.codename === eerst);
  await lukt('/api/office/verify', { userId: rij.id, decision: 'approve', faceMatch: true, geslacht: 'x' }, kantoor);
  const woorden = [], merk = (stam) => { const w = stam + staart; if (!woorden.includes(w)) woorden.push(w); return w; };
  return { email, token, codenaam: await heet(), sleutel: 'user-' + rij.id, staart, merk, woorden };
}

/* Wat elk lid eerst voor zichzelf neerzet. */
async function eigenPlek(lid) {
  const { token: t, merk } = lid;
  await lukt('/api/member/rendezvous/profiel/zet', { aan: true, over: 'Houdt van ' + merk('ZEILEN'), zoekt: 'iemand met ' + merk('HUMOR'),
    locaties: ['Amsterdam'], aanwezig: [{ stad: 'Amsterdam', van: dag(10), tot: dag(14) }] }, t);
  await lukt('/api/vonk/profiel', { over: 'Altijd in voor ' + merk('SUSHI'), stad: 'Utrecht', lat: 52.09, lng: 5.12, leeftijdMin: 18, leeftijdMax: 99, maxKm: 100 }, t);
  lid.foto = await erbij(() => lukt('/api/member/rendezvous/profile-photo', FOTO, t, { 'Content-Type': 'image/png', 'X-RTG-Visibility': 'DISCOVERY', 'Idempotency-Key': 'foto-' + lid.staart + '-0000001' }));
  await lukt('/api/member/rendezvous/concierge/request', { subject: 'Een avond uit', request: 'Graag in het ' + merk('MUIDERSLOT'), city: 'Muiden',
    idempotencyKey: 'vraag-' + lid.staart + '-0000001' }, t);

  const post = (await lukt('/api/salon/plaats', { tekst: 'Vanavond ' + merk('AVONDROOD') }, t)).post.id;
  await lukt('/api/office/salon/uitlicht', { postId: post, grond: 'bijzonder' }, kantoor);
  lid.bericht = (await lukt('/api/member/pulse/post', { tekst: 'Vroeg op voor de ' + merk('ZONSOPGANG') }, t)).post.id;
  lid.clip = (await lukt('/api/clips/maak', { titel: merk('HAVENAVOND'), duurS: 30, mbGeschat: 5, poster: PASFOTO }, t)).id;

  await lukt('/api/theater/kanaal/aanmeld', { naam: merk('ATELIER'), genre: 'ambacht', bio: 'Over ' + merk('HANDWERK') }, t);
  const wacht = (await lukt('/api/office/theater', {}, kantoor)).wacht.find((k) => k.naam === merk('ATELIER'));
  await lukt('/api/office/theater/beslis', { id: wacht.id, besluit: 'goedgekeurd' }, kantoor);
  lid.video = (await lukt('/api/theater/video/maak', { titel: merk('WERKBANK'), duurS: 74 }, t)).id;
  lid.film = await erbij(() => lukt('/api/theater/upload/' + lid.video, WEBM, t, { 'Content-Type': 'video/webm' }));

  lid.nummer = await erbij(async () => { lid.lied = (await lukt('/api/muziek/bestand', MP3, t, { 'Content-Type': 'audio/mpeg', 'X-RTG-Bestandsnaam': 'opname.mp3',
    'X-RTG-Titel': merk('KADEWALS'), 'X-RTG-Eigenwerk': 'ja', 'Idempotency-Key': 'lied-' + lid.staart + '-0000001' })).nummer.id; });
  const stuk = async (naam) => { const id = (await lukt('/api/muziek/maak', { naam }, t)).track.id; await lukt('/api/muziek/bewaar', { id, klaar: true }, t); return id; };
  lid.uitgave = (await lukt('/api/muziek/uitgeven', { id: await stuk(merk('HAVENLIED')), toelichting: 'Voor ' + merk('OMARIE') }, t)).uitgave.id;
  lid.samen = await stuk('Duet van ' + lid.staart);

  await lukt('/api/member/leren/schrijf-bewaar', { opdracht: 'Schrijf over vroeger', tekst: 'Mijn opa had een ' + merk('DUIVENTIL') }, t);
  lid.project = (await lukt('/api/member/leren/project-maak', { titel: 'Spreekbeurt van ' + lid.staart, wat: 'Over dolfijnen' }, t)).id;

  const titel = (await lukt('/api/carriere/ledger/zet', { kapitaal: 'reputatie', wat: 'Won de ' + merk('GOUDENPEN'), op: '2019-05-05' }, t)).regel.id;
  lid.code = (await lukt('/api/carriere/ledger/deel', { id: titel, voor: 'De bond' }, t)).code;

  lid.podium = (await lukt('/api/podium/kanaal/aanmeld', { naam: merk('VRIJDAGAVOND'), zone: 'creator', genre: 'lifestyle', bio: merk('VERHALEN') }, t)).kanaal.id;
  await lukt('/api/office/podium/beslis', { id: lid.podium, besluit: 'goedgekeurd' }, kantoor);
  await lukt('/api/podium/live', { aan: true, titel: merk('LIVEAVOND') }, t);

  // eerst inrichten: alleen openen legt de suite wel aan maar bewaart haar niet, en dat weigert PostgreSQL
  await lukt('/api/residentie/suite/zet', { naam: merk('TORENKAMER'), open: true }, t);
  lid.suite = (await lukt('/api/residentie/suite', {}, t)).suite.adres;

  lid.brief = (await lukt('/api/kantoorpakket/maak', { soort: 'tekst', titel: merk('TESTAMENT') }, t)).id;
  await lukt('/api/kantoorpakket/bewaar', { id: lid.brief, inhoud: { tekst: '<p>Mijn ' + merk('LAATSTEWIL') + '</p>' } }, t);
  lid.vraag = (await lukt('/api/kantoorpakket/maak', { soort: 'formulier', titel: 'Rondvraag ' + merk('DINER') }, t)).id;
  await lukt('/api/kantoorpakket/bewaar', { id: lid.vraag, inhoud: { vragen: [
    { soort: 'keuze', tekst: 'Vis of vlees?', opties: ['vis', 'vlees'] }, { soort: 'open', tekst: 'Iets dat wij moeten weten?' }] } }, t);
}

/* En wat elk lid bij de ander doet. `eronder` zijn woorden die onder diens werk staan: zij
   blijven, zonder naam. */
async function bijDeAnder(lid, ander) {
  const { token: t, merk } = lid, eronder = (stam) => stam + lid.staart;
  lid.eronder = ['MOOILICHT', 'GOEDPLAN', 'PRACHTFILM', 'WELKOM', 'SPELFOUT', 'MEEZINGER', 'BRONNENLIJST'].map(eronder);
  await lukt('/api/member/pulse/reactie', { id: ander.bericht, tekst: 'Wat een ' + eronder('MOOILICHT') }, t);
  await lukt('/api/member/pulse/like', { id: ander.bericht }, t);
  await lukt('/api/member/pulse/volg', { key: ander.sleutel }, t);
  await lukt('/api/clips/reactie', { id: ander.clip, tekst: eronder('GOEDPLAN') }, t);
  await lukt('/api/clips/volg', { id: ander.clip, aan: true }, t);
  await lukt('/api/connect/naklank', { id: 'clip:' + ander.clip, soort: 'geleerd' }, t);
  await lukt('/api/mediaos/aanwezig/volg', { id: 'lid:' + ander.sleutel }, t);
  await lukt('/api/clips/meld', { id: ander.clip, reden: 'Verkeerd geluid' }, t);
  await lukt('/api/theater/reactie', { id: ander.video, tekst: eronder('PRACHTFILM') }, t);
  await lukt('/api/muziek/mooi', { id: ander.lied, aan: true }, t);
  await lukt('/api/muziek/uitgave/reageer', { id: ander.uitgave, tekst: eronder('MEEZINGER') }, t);
  await lukt('/api/muziek/samen/nodig', { id: lid.samen, codenaam: ander.codenaam, rol: 'zang' }, t);
  await lukt('/api/member/leren/project-uitnodig', { id: lid.project, codenamen: [ander.codenaam] }, t);
  await lukt('/api/member/leren/project-antwoord', { id: lid.project, akkoord: true }, ander.token);
  await lukt('/api/rtgid/machtig', { dienst: 'Gemeente Utrecht', codenaam: ander.codenaam, dagen: 30 }, t);
  await lukt('/api/podium/kijk', { id: ander.podium }, t);
  await lukt('/api/podium/chat', { id: ander.podium, tekst: eronder('WELKOM'), idem: 'chat-' + lid.staart }, t);
  await lukt('/api/podium/meld', { id: ander.podium, reden: 'Geluid valt weg' }, t);
  await lukt('/api/kantoorpakket/deel', { id: lid.brief, codenaam: ander.codenaam, rechten: 'schrijven' }, t);
  await lukt('/api/kantoorpakket/deel', { id: lid.vraag, codenaam: ander.codenaam }, t);
  await lukt('/api/member/rendezvous/like', { id: ander.sleutel }, t);
  await lukt('/api/vonk/like', { codenaam: ander.codenaam }, t);
}
async function daarna(lid, ander) {
  const { token: t, merk } = lid;
  lid.duet = (await lukt('/api/muziek/uitgeven', { id: lid.samen }, t)).uitgave.id;
  await lukt('/api/member/leren/notitie', { id: ander.project, tekst: 'Hier is de ' + 'BRONNENLIJST' + lid.staart }, t);
  await lukt('/api/kantoorpakket/opmerking', { id: ander.brief, tekst: 'Hier staat een ' + 'SPELFOUT' + lid.staart }, t);
  await lukt('/api/kantoorpakket/vul', { id: ander.vraag, antwoorden: [1, 'Ik heb een ' + merk('NOTENALLERGIE')] }, t);
  await lukt('/api/connection/rendezvous/text', { id: paar, text: 'Zullen we ' + merk('KENNISMAKEN') + '?' }, t);
  lid.stem = await erbij(() => lukt('/api/connection/rendezvous/message-media', WEBM.subarray(0, 8), t, { 'Content-Type': 'audio/webm',
    'X-RTG-Context': paar, 'X-RTG-Media-Kind': 'voice', 'X-RTG-Transcript': 'Tot in de ' + merk('ORANJERIE'), 'Idempotency-Key': 'stem-' + lid.staart + '-0000001' }));
  // pas hier: de lijst met matches legt de gesprekslade aan zonder haar te bewaren, en dat weigert PostgreSQL
  lid.match = (await lukt('/api/vonk/mijn', {}, t)).matches[0].id;
  await lukt('/api/vonk/bericht', { id: lid.match, tekst: 'Zin in ' + merk('KOFFIE') }, t);
  await lukt('/api/member/rendezvous/akkoord', { id: ander.sleutel, ja: true }, t);
}

/* Alles wat Bram en het kantoor hiervan lezen, voor en na de wissing dezelfde vragen. */
async function kijk() {
  const t = bram.token, vormen = await lukt('/api/clips/feed', {}, t);
  return {
    kandidaten: (await lukt('/api/member/rendezvous/kandidaten', {}, t)).kandidaten,
    matches: (await lukt('/api/member/rendezvous/matches', {}, t)).matches,
    vonk: (await lukt('/api/vonk/mijn', {}, t)).matches,
    vonkSelectie: (await lukt('/api/vonk/selectie', {}, t)).mensen,
    pulse: (await lukt('/api/member/pulse/feed', { soort: 'ontdek' }, t)).feed,
    pulseProfiel: await lukt('/api/member/pulse/profiel', {}, t),
    naklank: (await lukt('/api/connect/naklank/tel', { id: 'clip:' + bram.clip }, t)).soorten.find((s) => s.soort === 'geleerd').aantal,
    gevonden: (await lukt('/api/mediaos/aanwezig/zoek', { q: wilma.codenaam }, t)).aanwezigheden,
    volgt: (await lukt('/api/mediaos/aanwezig/mijn', {}, t)).aanwezigheden, momenten: (await lukt('/api/mediaos/momenten', {}, t)).momenten,
    clips: vormen.clips, clipReacties: (await lukt('/api/clips/reacties', { id: bram.clip }, t)).reacties,
    theater: await lukt('/api/theater/zaal', {}, t), filmReacties: (await lukt('/api/theater/reacties', { id: bram.video }, t)).reacties,
    muziekFeed: (await lukt('/api/muziek/feed', {}, t)).nummers, zaal: (await lukt('/api/muziek/zaal', {}, t)).uitgaven,
    zaalReacties: (await lukt('/api/muziek/uitgave/reacties', { id: bram.uitgave }, t)).reacties, mijnMuziek: (await lukt('/api/muziek/mijn', {}, t)).tracks,
    projecten: (await lukt('/api/member/leren/projecten', {}, t)).projecten, project: (await lukt('/api/member/leren/project-staat', { id: bram.project }, t)).project,
    podium: (await lukt('/api/podium/kanalen', { zone: 'creator' }, t)).kanalen, mijnPodium: await lukt('/api/podium/mijn', {}, t),
    office: await lukt('/api/kantoorpakket/mijn', {}, t), brief: await lukt('/api/kantoorpakket/open', { id: bram.brief }, t),
    opmerkingen: await lukt('/api/kantoorpakket/samen', { id: bram.brief }, t),
    uitslag: await lukt('/api/kantoorpakket/uitslag', { id: bram.vraag }, t),
    suites: (await lukt('/api/residentie/gids', {}, t)).suites, rtgid: await lukt('/api/rtgid/inzage', {}, t),
    // met een deelcode kijkt een vreemde, zonder account
    loopbaan: [(await api('/api/carriere/regel/toon', { code: wilma.code })).body, (await api('/api/carriere/regel/toon', { code: bram.code })).body],
    dossier: await lukt('/api/member/rechterhand/table', {}, t), bel: (await lukt('/api/notifications', {}, t)).notifications,
    kantoorAvonden: (await lukt('/api/office/rendezvous/arrangements', {}, kantoor)).requests,
    kantoorVragen: (await lukt('/api/office/rendezvous/concierge', {}, kantoor)).requests,
    kantoorClips: await lukt('/api/office/clips', {}, kantoor), kantoorTheater: await lukt('/api/office/theater', {}, kantoor), kantoorPodium: await lukt('/api/office/podium', {}, kantoor)
  };
}
const teLezen = (lid, wat) => {
  const t = JSON.stringify(wat);
  return [lid.codenaam, ...lid.woorden].filter((w) => t.includes(w)).concat(new RegExp(lid.sleutel + '(?!\\d)').test(t) ? [lid.sleutel] : []);
};

test.before(async () => {
  ({ child, base: BASE } = await startServer({ env: ENV }));
  kantoor = await kantoorAlsPersoon(BASE, 'RTG-OFFICE');
  wilma = await nieuwLid('wilma', 'PROEF'); bram = await nieuwLid('bram', 'BUUR');
  paar = [wilma.sleutel, bram.sleutel].sort().join('|');
  for (const lid of [wilma, bram]) await eigenPlek(lid);
  await bijDeAnder(wilma, bram); await bijDeAnder(bram, wilma);
  await lukt('/api/member/rendezvous/arrange', { id: bram.sleutel, setting: 'diner' }, wilma.token);
  await daarna(wilma, bram); await daarna(bram, wilma);
  for (const state of ['ACKNOWLEDGED', 'IN_PROGRESS']) await lukt('/api/office/rendezvous/arrangement/step', { id: paar, state }, kantoor);
  // de gids van De Résidence legt een kamer waar nog niemand was aan zonder haar te bewaren, en dat
  // weigert PostgreSQL: Bram loopt ze eerst allemaal langs
  for (const kamer of [...Object.keys(ZALEN), wilma.suite, bram.suite]) await lukt('/api/residentie/betreed', { kamer }, bram.token);
  voor = await kijk();
});
test.after(async () => { if (child) await stop(child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('0. voor het verwijderen lezen Bram en het kantoor overal wat Wilma schreef', async () => {
  for (const deel of ['kandidaten', 'matches', 'vonk', 'pulse', 'clips', 'clipReacties', 'theater', 'filmReacties', 'podium', 'mijnPodium',
    'muziekFeed', 'zaal', 'zaalReacties', 'projecten', 'project', 'rtgid', 'loopbaan', 'gevonden', 'volgt', 'momenten',
    'office', 'opmerkingen', 'uitslag', 'suites', 'dossier', 'bel', 'kantoorAvonden', 'kantoorVragen', 'kantoorClips', 'kantoorPodium'])
    assert.ok(teLezen(wilma, voor[deel]).length, deel + ' noemt haar');
});

test('1. "al mijn gegevens" zegt van elk van deze plekken dat het er niet in zit', async () => {
  const uit = await lukt('/api/privacy/export', {}, wilma.token);
  for (const soort of [/Vonk en Rendez-vous/, /Pulse/, /Clips/, /Theater/, /Podium/, /RTG Office/, /De Résidence/])
    assert.ok(uit.nietInDezeUitvoer.some((r) => soort.test(r)), String(soort) + ' staat in de lijst met wat ontbreekt');
});

test('2. Wilma laat haar gegevens verwijderen; daarna start de server opnieuw', async () => {
  await lukt('/api/privacy/delete', {}, wilma.token);
  assert.ok([401, 403].includes((await api('/api/state', {}, wilma.token)).status), 'haar sessie is voorbij');
  await stopNet(child);
  ({ child, base: BASE } = await startServer({ env: ENV }));
  kantoor = await kantoorAlsPersoon(BASE, 'RTG-OFFICE');
  bram.token = (await lukt('/api/auth/login', { login: bram.email, password: WACHTWOORD, pasApp: 'lifestyle' })).token;
  na = await kijk();
});

test('3. op geen enkel scherm staat nog iets van haar, en van Bram staat alles er nog', async () => {
  for (const [deel, wat] of Object.entries(na)) assert.deepEqual(teLezen(wilma, wat), [], deel);
  const schreef = (wat) => bram.woorden.filter((w) => JSON.stringify(wat).includes(w));
  for (const [deel, wat] of Object.entries(na)) {
    if (deel === 'vonk') continue;   // hun gesprek hoorde bij de match, en die is er niet meer
    assert.deepEqual(schreef(wat), schreef(voor[deel]), deel);
  }
});

test('4. wat zij onder zijn werk schreef staat er nog, als "(verwijderd)"', async () => {
  const [licht, plan, film, welkom, fout, zinger, bron] = wilma.eronder;
  const bericht = na.pulse.find((p) => p.id === bram.bericht), rij = (lijst, woord) => lijst.find((r) => r.tekst.includes(woord));
  assert.equal(rij(bericht.reacties, licht).codenaam, '(verwijderd)');
  assert.equal(rij(na.clipReacties, plan).codenaam, '(verwijderd)');
  assert.equal(rij(na.filmReacties, film).codenaam, '(verwijderd)');
  assert.equal(rij(na.mijnPodium.chat, welkom).codenaam, '(verwijderd)');
  assert.equal(rij(na.opmerkingen.opmerkingen, fout).door, '(verwijderd)');
  assert.equal(rij(na.zaalReacties, zinger).codenaam, '(verwijderd)');
  assert.equal(rij(na.project.notities, bron).van, '(verwijderd)');
  const duet = na.zaal.find((u) => u.id === bram.duet);
  assert.deepEqual(duet.makers.map((m) => [m.codenaam, m.rol]), [[bram.codenaam, 'productie'], ['(verwijderd)', 'zang']], 'wie meezong staat nog in de aftiteling, zonder naam');
});

test('5. haar foto, haar spraakbericht, haar nummer en haar film zijn van de schijf; die van Bram liggen er nog', async () => {
  const ligt = (lijst) => lijst.filter((f) => fs.existsSync(path.join(TMP, f)));
  assert.deepEqual(ligt([...wilma.foto, ...wilma.stem, ...wilma.nummer, ...wilma.film]), []);
  assert.deepEqual(ligt([...bram.foto, ...bram.nummer, ...bram.film]), [...bram.foto, ...bram.nummer, ...bram.film]);
  assert.equal((await api('/api/theater/reacties', { id: wilma.video }, bram.token)).body.reacties.length, 0);
});

test('6. de avond bij De Rechterhand staat er nog als "kan niet doorgaan", en haar eigen vraag niet', async () => {
  assert.equal(na.kantoorAvonden.length, 1);
  assert.equal(na.kantoorAvonden[0].state, 'CANNOT_FULFIL');
  assert.ok(JSON.stringify(na.kantoorAvonden[0]).includes(bram.codenaam), 'het kantoor ziet voor wie het was');
  assert.equal(na.kantoorVragen.length, voor.kantoorVragen.length - 1);
});

test('7. zijn formulier telt haar antwoord nog mee, zonder haar en zonder haar eigen woorden', async () => {
  assert.deepEqual([voor.uitslag.aantal, na.uitslag.aantal], [1, 1]);
  assert.deepEqual(na.uitslag.vragen[0].telling, voor.uitslag.vragen[0].telling, 'haar keuze telt nog');
  assert.deepEqual([voor.uitslag.vragen[1].teksten.length, na.uitslag.vragen[1].teksten.length], [1, 0]);
  assert.deepEqual(na.uitslag.wie.map((w) => w.van), ['(verwijderd) 1']);
});

test('8. in de bel van Bram staat nog dat er iets was, niet meer van wie', async () => {
  assert.equal(na.bel.length, voor.bel.length);
  const over = na.bel.filter((n) => n.title === 'Melding vervallen');
  assert.ok(over.length >= 3, 'de match, de tafel en de reactie');
  for (const n of over) assert.deepEqual(Object.keys(n).filter((k) => k !== 'scope').sort(), ['at', 'body', 'icon', 'id', 'read', 'title']);
});

test('9. wat zij samen met Bram maakte is nu van hem: haar stuk en haar project kan hij afmaken of opruimen', async () => {
  assert.equal(na.zaal.some((u) => [wilma.uitgave, wilma.duet].includes(u.id)), false, 'wat zij uitgaf is weg');
  const stuk = na.mijnMuziek.find((s) => s.id === wilma.samen);
  assert.deepEqual([stuk.vanMij, stuk.klaar], [true, true]);
  assert.equal((await api('/api/muziek/uitgeven', { id: wilma.samen }, bram.token)).status, 200, 'hij kan het opnieuw uitgeven');
  const p = (await lukt('/api/member/leren/project-staat', { id: wilma.project }, bram.token)).project;
  assert.deepEqual([p.ikMaakte, p.leden], [true, [bram.codenaam]]);
  await lukt('/api/member/leren/project-weg', { id: wilma.project }, bram.token);
});

test('10. haar kanalen zijn dicht: kijken, volgen en abonneren gaat niet meer', async () => {
  assert.deepEqual([voor.loopbaan[0].feit.wat, na.loopbaan[0].error], ['Won de GOUDENPENPROEF', 'Deze code doet niets meer.'], 'ook niet voor wie nog een deelcode had');
  assert.deepEqual([voor.rtgid.machtigingen.length, na.rtgid.machtigingen], [2, []], 'en niemand logt nog namens haar in');
  assert.deepEqual([voor.naklank, na.naklank], [1, 0], 'haar naklank telt niet meer mee');
  assert.equal((await api('/api/muziek/bestand-ticket', { id: wilma.lied }, bram.token)).status, 404);
  assert.equal((await api('/api/podium/kijk', { id: wilma.podium }, bram.token)).status, 404);
  assert.equal((await api('/api/podium/abonneer', { id: wilma.podium, idem: 'abb-0000000000000001' }, bram.token)).status, 404);
  assert.equal((await api('/api/residentie/betreed', { kamer: wilma.suite }, bram.token)).status, 404);
  assert.equal((await api('/api/kantoorpakket/open', { id: wilma.brief }, bram.token)).status, 404);
});
