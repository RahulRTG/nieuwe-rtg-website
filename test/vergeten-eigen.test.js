/* WAT VAN EEN LID ZELF IS, EN WAT HIJ BIJ EEN ANDER LID ACHTERLIET (AVG art. 17;
   server/kern/vergeten/eigen.js en eigenladen.js). Hier staat per collectie wat er weggaat en
   wat er blijft, en vier dingen die voor allemaal gelden:

   - wie er met zijn sleutel of zijn naam alleen op lijkt, verliest niets;
   - een lege of kapotte rij houdt het wissen niet tegen;
   - een collectie die nog niet bestaat, ontstaat niet door te wissen;
   - ontbreekt de vergeetfunctie van een domein, dan gaat er niets stil voorbij.

   DE LAATSTE TOETS ZOEKT ZELF: zij leest de broncode en zakt als er een lade op de sleutel van
   een lid bij komt die niemand noemt. Wat zij niet ziet staat erbij.

   Dat de verwijderroute dit alles ook doet bewaken test/vergeten-eigen-route.test.js,
   test/vergeten-openbaar-route.test.js en de bezem van test/vergeten.test.js.

   Draai: node --test test/vergeten-eigen.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const S = path.join(__dirname, '..', 'server');
const { WEG } = require('../server/lib/heelnaam');
const { leesBronnen, ledenladen, zonderCommentaar } = require('./lib/ledenladen');
const W = 'user-7', B = 'user-70', C = 'user-9';           // Wilma verwijdert; Bram en Cor niet
const NW = 'Amberen Vos', NB = 'Amberen Vos 1A2B';          // haar naam staat letterlijk in die van Bram
const kopie = (x) => JSON.parse(JSON.stringify(x));
// 'vandaag' is de dag van het huis, niet die van UTC: na middernacht in Amsterdam is het in UTC nog gisteren
const { datumIn, plusDagen } = require('../server/kern/tijdzone');
const dag = (n) => plusDagen(datumIn(), n);

/* De laag zelf, zoals server/kern/vergeten.js haar maakt. `seinen` vangt wat er live naar een
   ander scherm gaat. */
function laag(data) {
  const db = { data: { cvs: {}, live: {}, notifications: {}, ...data } }, seinen = [];
  const kern = { db, save() {}, crypto, schoon: (t, n) => String(t == null ? '' : t).trim().slice(0, n || 200),
    sseToCustomer: (wie, soort, wat) => seinen.push([wie, soort, wat]),
    sseToSupplier: (code, soort, wat) => seinen.push(['zaak:' + code, soort, wat]) };
  const eigen = require(path.join(S, 'kern', 'vergeten', 'eigen'))({ db, kern });
  const wis = (key = W, codenaam = NW, teWissen = new Set()) => { eigen.wisEigen(key, () => {}, teWissen, codenaam); return teWissen; };
  return { db, eigen, wis, seinen };
}

/* PER COLLECTIE: zo stond het er, zo hoort het erna te staan. De lege rij (null) staat er met
   opzet tussen. `VOOR` en `NA` worden hieronder per domein gevuld. */
const VOOR = {}, NA = {};
const zet = (tak, voor, na) => { VOOR[tak] = voor; NA[tak] = na; };
/* Een lijst met `key` per rij: die van haar weg, ook wat zij eerder stopte. */
const eigenRijen = (tak, extra) => zet(tak, [null, { id: 1, key: W, ...extra }, { id: 2, key: B }, { id: 3, key: W, status: 'weg' }], [null, { id: 2, key: B }]);
const actor = (key) => 'actor_' + crypto.createHash('sha256').update(key).digest('hex').slice(0, 20);

// wat zij voor zichzelf opschreef
eigenRijen('gedachten', { tekst: 'Ik mis haar' });
eigenRijen('doelen', { reden: 'Voor mijn longen' });
eigenRijen('gewoonten');
eigenRijen('toestellen', { sleutelHash: 'x' });
eigenRijen('ovOperaties');
zet('notities',
  { ['lid:' + W]: [{ id: 1, tekst: 'De kluiscode', gedeeldMet: [B] }], ['lid:' + B]: [null, { id: 2, gedeeldMet: [W, C] }, { id: 3 }], stuk: null },
  { ['lid:' + B]: [null, { id: 2, gedeeldMet: [C] }, { id: 3 }], stuk: null });
zet('agendas',
  { ['lid:' + W]: [{ id: 1, titel: 'Chemo' }], stuk: null,
    ['lid:' + B]: [null, { id: 2, titel: 'Chemo', notitie: 'Neem mee', vanKey: 'lid:' + W }, { id: 3, titel: 'Feest', deelnemers: [null, { key: 'lid:' + W, ja: true }, { key: 'lid:' + C }] }],
    ['lid:' + C]: [{ id: 4, titel: 'Feest', vanKey: 'lid:' + B }] },
  { stuk: null, ['lid:' + B]: [null, { id: 3, titel: 'Feest', deelnemers: [null, { key: 'lid:' + C }] }], ['lid:' + C]: [{ id: 4, titel: 'Feest', vanKey: 'lid:' + B }] });
zet('avonden', { a: { key: W }, b: { key: B }, c: null }, { b: { key: B }, c: null });
zet('reisInvoer', { voorstellen: [null, { key: W }, { key: B }], items: [{ key: W }, null, { key: B }] }, { voorstellen: [null, { key: B }], items: [null, { key: B }] });
zet('mediaLijsten', { [W]: [{ gedeeld: [B] }], [B]: [null, { gedeeld: [W, C] }], stuk: null }, { [B]: [null, { gedeeld: [C] }], stuk: null });

// haar toestellen en sleutels
zet('toestelregister', { a: { lidKey: W, naam: 'telefoon van Wilma' }, b: { lidKey: W, ingetrokkenOp: 'x' }, c: { lidKey: B }, d: null }, { c: { lidKey: B }, d: null });
zet('toesteluitdaging', { [W]: { v: 1 }, [B]: { v: 2 } }, { [B]: { v: 2 } });
eigenRijen('drmRapport', { keySystems: ['org.w3.clearkey'] });
zet('rtgid',
  { koppels: [], logs: { [W]: [{ dienst: 'Gemeente Utrecht' }], [B]: [null, { soort: 'inlog door gemachtigde ' + NW }, { soort: 'machtiging aan ' + NB + ' (30 dagen)' }], stuk: null },
    machtigingen: [null, { id: 'm1', vanKey: W, naarKey: B }, { id: 'm2', vanKey: B, naarKey: W }, { id: 'm3', vanKey: B, naarKey: C }],
    sessies: [null, { memberKey: W }, { memberKey: B, machtigingId: 'm2', namens: NW }, { memberKey: B, machtigingId: 'm3' }, { memberKey: B, machtigingId: null }] },
  { koppels: [], logs: { [B]: [null, { soort: 'inlog door gemachtigde ' + WEG }, { soort: 'machtiging aan ' + NB + ' (30 dagen)' }], stuk: null },
    machtigingen: [null, { id: 'm3', vanKey: B, naarKey: C }], sessies: [null, { memberKey: B, machtigingId: 'm3' }, { memberKey: B, machtigingId: null }] });
zet('carriereLedger', { [W]: { regels: [{ soort: 'feit', wat: 'Won de Gouden Pen' }] }, [B]: { regels: [{ soort: 'feit' }] }, stuk: null }, { [B]: { regels: [{ soort: 'feit' }] }, stuk: null });
zet('carriereDelen', [null, { id: 'cd1', issuer: W, voor: 'De bond' }, { id: 'cd2', issuer: B }], [null, { id: 'cd2', issuer: B }]);
zet('connect',
  { horizon: { [W]: { schuif: 80, onderwerpen: { 'leven met een stoma': 2 } }, [B]: { schuif: 50 }, stuk: null }, dossier: { [W]: [{ onderwerp: 'Schrijven' }], [B]: [{ onderwerp: 'Bakken' }] },
    naklank: { 'clip:1': { mooi: { [W]: 't', [B]: 't' }, stuk: null }, 'clip:2': { geleerd: { [W]: 't' } }, stuk: null } },
  { horizon: { [B]: { schuif: 50 }, stuk: null }, dossier: { [B]: [{ onderwerp: 'Bakken' }] }, naklank: { 'clip:1': { mooi: { [B]: 't' }, stuk: null }, 'clip:2': { geleerd: {} }, stuk: null } });
zet('mailSleutels', { rijen: [null, { postvak: 'amberenvos', naam: 'tablet' }, { postvak: 'amberenvos1a2b' }] }, { rijen: [null, { postvak: 'amberenvos1a2b' }] });
zet('onboarding',
  { versie: 1, profielen: { [W]: { velden: { adres: 'Dorpsstraat 12' }, paspoort: { nummer: 'NX1' }, ondertekeningen: { v1: { naam: 'W. Bakker' } } }, [B]: { velden: { adres: 'x' } }, stuk: null } },
  { versie: 1, profielen: { [W]: { velden: {}, ondertekeningen: { v1: { naam: 'W. Bakker' } } }, [B]: { velden: { adres: 'x' } }, stuk: null } });

// haar werk en haar vrienden
zet('zakelijk',
  { profielen: { [W]: { naam: 'Wilma Bakker' }, [B]: { aanbevelingen: { koken: [W, C] } }, stuk: null },
    posts: [null, { id: 1, key: W }, { id: 2, key: B, likes: [W, C], reacties: [null, { key: W, naam: 'Wilma Bakker', kop: 'Kok', tekst: 'Mooi' }, { key: C, naam: 'Cor' }] }], kansen: [{ id: 3, key: W }, { id: 4, key: B }] },
  { profielen: { [B]: { aanbevelingen: { koken: [C] } }, stuk: null },
    posts: [null, { id: 2, key: B, likes: [C], reacties: [null, { key: null, naam: WEG, kop: '', tekst: 'Mooi' }, { key: C, naam: 'Cor' }] }], kansen: [{ id: 4, key: B }] });
zet('metier',
  { profiel: { [W]: { kop: 'Kok' }, [B]: {} }, aanbeveling: { [W]: [{ vanKey: B }], [B]: [null, { vanKey: W, tekst: 'Fijne collega' }, { vanKey: C }] },
    onderschrijving: { [B]: { koken: [W, C] }, stuk: null }, naamvrij: { [W]: {} }, inzagelog: { [W]: [], [B]: [] } },
  { profiel: { [B]: {} }, aanbeveling: { [B]: [null, { vanKey: C }] }, onderschrijving: { [B]: { koken: [C] }, stuk: null }, naamvrij: {}, inzagelog: { [B]: [] } });
zet('naamDelen', { a: { van: W, naar: B }, b: { van: B, naar: W }, c: { van: B, naar: C } }, { c: { van: B, naar: C } });
zet('connections', [null, { a: W, b: B, status: 'verbonden' }, { a: B, b: W, status: 'verzoek' }, { a: B, b: C }], [null, { a: B, b: C }]);
zet('gedragsmaatregelen', [{ id: 'mt_1', key: W, soort: 'schorsing' }, { id: 'mt_2', key: B, soort: 'schorsing' }], [{ id: 'mt_2', key: B, soort: 'schorsing' }]);
zet('blocks', [null, { door: B, doel: W }, { door: W, doel: C }, { door: B, doel: C }], [null, { door: B, doel: C }]);
/* De bel van een ander: haar naam stond in de tekst, en bij een alarm ook waar zij toen was. */
const VERVALLEN = { icon: 'meldingen', title: 'Melding vervallen', body: 'De inhoud is niet meer beschikbaar.' };
zet('notifications',
  { [W]: [{ id: 1, title: 'Voor haar' }], stuk: null,
    [B]: [null, { id: 2, at: 't', read: true, scope: 'pulse', title: 'Pulse', body: NW + ' reageerde op je bericht.' },
      { id: 3, at: 't', title: 'Alarm', body: 'Kom', van: W, vanCodenaam: NW, plek: { lat: 38.9, lng: 1.4 }, kaart: 'https://kaart.example/38.9,1.4' },
      { id: 4, at: 't', title: 'Pulse', body: NB + ' reageerde op je bericht.', van: B }] },
  { stuk: null, [B]: [null, { id: 2, read: true, at: 't', scope: 'pulse', ...VERVALLEN }, { id: 3, read: false, at: 't', ...VERVALLEN },
    { id: 4, at: 't', title: 'Pulse', body: NB + ' reageerde op je bericht.', van: B }] });

// waar zij iemand zocht
zet('rendezvous',
  { profielen: { [W]: { bio: 'Zeilen' }, [B]: {} }, likes: { [W]: { [B]: 1 }, [B]: { [W]: 1, [C]: 1 }, stuk: null }, passes: { [C]: { [W]: 1 } }, blokkades: { [C]: { [W]: 1 } }, samen: { [B]: { met: W }, [C]: { met: B } },
    introducties: { [W + '|' + B]: {}, [B + '|' + C]: {}, stuk: null }, ontmoetingen: { [B + '|' + W]: {} }, voorstellen: { [W + '|' + B]: { id: W + '|' + B, akkoord: { [W]: true } } },
    tafels: { t: { naam: 'Zes aan tafel', genodigden: { [W]: 'ja', [B]: 'ja' } }, stuk: null }, circles: { c: { members: { [W]: {}, [B]: {} }, gatherings: { g: { rsvp: { [W]: 'ja', [B]: 'ja' } } } } },
    concierge: [null, { member: W, request: 'Een tafel' }, { member: B }], meldingen: [null, { van: NW, over: NB }] },
  { profielen: { [B]: {} }, likes: { [B]: { [C]: 1 }, stuk: null }, passes: { [C]: {} }, blokkades: { [C]: {} }, samen: { [C]: { met: B } },
    introducties: { [B + '|' + C]: {}, stuk: null }, ontmoetingen: {}, voorstellen: {},
    tafels: { t: { naam: 'Zes aan tafel', genodigden: { [B]: 'ja' } }, stuk: null }, circles: { c: { members: { [B]: {} }, gatherings: { g: { rsvp: { [B]: 'ja' } } } } },
    concierge: [null, { member: B }], meldingen: [null, { van: WEG, over: NB }] });
zet('vonk',
  { profielen: { [W]: { geo: 'u173' }, [B]: { blokkade: [W, C] }, stuk: null }, likes: [null, { van: W, naar: B }, { van: B, naar: W }, { van: B, naar: C }], matches: [null, { a: B, b: W }, { a: B, b: C }], meldingen: [null, { van: NB, over: NW }] },
  { profielen: { [B]: { blokkade: [C] }, stuk: null }, likes: [null, { van: B, naar: C }], matches: [null, { a: B, b: C }], meldingen: [null, { van: NB, over: WEG }] });
zet('connectionBlocks', { [W]: { [B]: 1 }, [B]: { [W]: 1, [C]: 1 }, stuk: null }, { [B]: { [C]: 1 }, stuk: null });
zet('connectionProfileMedia', [null, { owner: W, ref: 'media/van-haar.png' }, { owner: B, ref: 'media/van-bram.png' }], [null, { owner: B, ref: 'media/van-bram.png' }]);
zet('connectionCommunication',
  { messages: [null, { pair: [W, B].sort().join('|'), from: B, text: 'Dag' }, { pair: [B, C].sort().join('|') }], media: [{ pair: [W, B].sort().join('|'), owner: W, ref: 'media/spraak.webm' }], calls: [],
    consent: { x: { actor: W, counterpart: B }, y: { actor: B, counterpart: W }, z: { actor: B, counterpart: C }, stuk: null },
    reports: [null, { reporter: B, counterpart: W, scope: [W, B].sort().join('|'), reason: 'Onaardig' }] },
  { messages: [null, { pair: [B, C].sort().join('|') }], media: [], calls: [], consent: { z: { actor: B, counterpart: C }, stuk: null },
    reports: [null, { reporter: B, counterpart: null, scope: null, reason: 'Onaardig' }] });
zet('neigingen', { versie: 1, perActor: { [actor(W)]: [{ onderwerp: 'eten:japans' }], [actor(B)]: [] }, gesteldPerActor: { [actor(W)]: ['eten'] } }, { versie: 1, perActor: { [actor(B)]: [] }, gesteldPerActor: {} });

// wat zij openbaar plaatste
zet('pulse',
  { posts: [null, { id: 1, key: W, tekst: 'Van haar' }, { id: 2, key: B, likes: { [W]: 1, [C]: 1 }, melders: { [W]: 1 }, reacties: [null, { key: W, codenaam: NW, tekst: 'Mooi' }] }], volgt: { [W]: { [B]: 1 }, [B]: { [W]: 1, [C]: 1 }, stuk: null }, laatstePost: { [W]: 1 }, bewaard: { [W]: [2] } },
  { posts: [null, { id: 2, key: B, likes: { [C]: 1 }, melders: {}, reacties: [null, { key: null, codenaam: WEG, tekst: 'Mooi' }] }], volgt: { [B]: { [C]: 1 }, stuk: null }, laatstePost: {}, bewaard: {} });
zet('clips', [null, { id: 'c1', key: W }, { id: 'c2', key: B }], [null, { id: 'c2', key: B }]);
zet('clipsReacties', { c1: [{ codenaam: NB }], c2: [null, { codenaam: NW, tekst: 'Leuk' }, { codenaam: NB }], stuk: null }, { c2: [null, { codenaam: WEG, tekst: 'Leuk' }, { codenaam: NB }], stuk: null });
zet('clipsMeldingen', [null, { clipId: 'c1', van: NB }, { clipId: 'c2', van: NW }], [null, { clipId: 'c2', van: WEG }]);
zet('inhoudMeldingen',
  [null, { soort: 'nummer', doel: 'b3', van: B, dossier: { key: W, weg: { rij: { id: 'b3', key: W, ref: 'media/weggehaald.mp3' } } } }, { soort: 'nummer', doel: 'b2', van: W },
    { soort: 'uitgave', doel: 'u2', van: C, dossier: { key: B, weg: { rij: { id: 'u2', key: B }, reacties: [null, { key: W, codenaam: NW, tekst: 'Mooi' }, { codenaam: NB, tekst: 'Dank' }] } } }],
  [null, { soort: 'nummer', doel: 'b2', van: null },
    { soort: 'uitgave', doel: 'u2', van: C, dossier: { key: B, weg: { rij: { id: 'u2', key: B }, reacties: [null, { codenaam: WEG, tekst: 'Mooi' }, { codenaam: NB, tekst: 'Dank' }] } } }]);
zet('theaterKanalen', [null, { id: 'k1', key: W, naam: 'Haar kanaal' }, { id: 'k2', key: B, volgers: [W, C] }, { id: 'k3', key: W, zaakCode: 'ZAAK' }], [null, { id: 'k2', key: B, volgers: [C] }, { id: 'k3', key: null, zaakCode: 'ZAAK' }]);
zet('theaterVideos', [null, { id: 'v1', kanaalId: 'k1', key: W, ext: 'webm' }, { id: 'v2', kanaalId: 'k2', key: B }, { id: 'v3', kanaalId: 'k3', key: W, titel: 'Zo sluit u af' }], [null, { id: 'v2', kanaalId: 'k2', key: B }, { id: 'v3', kanaalId: 'k3', key: WEG, titel: 'Zo sluit u af' }]);
zet('theaterReacties', { v1: [{ codenaam: NB }], v2: [null, { codenaam: NW, tekst: 'Bravo' }], stuk: null }, { v2: [null, { codenaam: WEG, tekst: 'Bravo' }], stuk: null });
zet('theaterMeldingen', [null, { videoId: 'v1', van: NB }, { videoId: 'v2', van: NW }], [null, { videoId: 'v2', van: WEG }]);
zet('podiumKanalen',
  [null, { id: 'p1', key: W }, { id: 'p2', key: B, kijkers: { [W]: 1, [C]: 1 }, abonnees: { [W]: 1 }, genodigd: [W, C], geblokkeerd: [W], idems: { ['cadeau:' + W + ':1']: 1, ['cadeau:' + B + ':1']: 1 }, verkopen: [null, { koper: W, codenaam: NW, centen: 500 }] }],
  [null, { id: 'p2', key: B, kijkers: { [C]: 1 }, abonnees: {}, genodigd: [C], geblokkeerd: [], idems: { ['cadeau:' + B + ':1']: 1 }, verkopen: [null, { koper: null, codenaam: WEG, centen: 500 }] }]);
zet('podiumChat', { p1: [{ van: B }], p2: [null, { van: W, codenaam: NW, tekst: 'Dag' }], stuk: null }, { p2: [null, { van: null, codenaam: WEG, tekst: 'Dag' }], stuk: null });
zet('podiumMeldingen', [null, { kanaalId: 'p1', kanaal: 'Haar kanaal', van: NB }, { kanaalId: 'p2', kanaal: 'Zijn kanaal', van: NW }], [null, { kanaalId: 'p1', kanaal: WEG, van: NB }, { kanaalId: 'p2', kanaal: 'Zijn kanaal', van: WEG }]);
zet('muziekBestanden', [null, { id: 'b1', key: W, ref: 'media/lied.mp3', openbaar: true }, { id: 'b2', key: B, ref: 'media/van-bram.mp3', mooiDoor: [W, C] }], [null, { id: 'b2', key: B, ref: 'media/van-bram.mp3', mooiDoor: [C] }]);
zet('muziek',
  [null, { id: 't1', key: W }, { id: 't2', key: W, makers: [null, { key: W, codenaam: NW, eigenaar: true }, { key: B, codenaam: NB, eigenaar: false }], laatsteMaker: NW }, { id: 't3', key: B, makers: [{ key: B, codenaam: NB, eigenaar: true }, { key: W, codenaam: NW }], laatsteMaker: NB }],
  [null, { id: 't2', key: B, makers: [null, { key: B, codenaam: NB, eigenaar: true }], laatsteMaker: null }, { id: 't3', key: B, makers: [{ key: B, codenaam: NB, eigenaar: true }], laatsteMaker: NB }]);
zet('muziekUitgaven',
  { lijst: [null, { id: 'u1', key: W, naam: 'Haar lied' }, { id: 'u2', key: B, mooi: { [W]: true, [C]: true }, makers: [null, { codenaam: NB, rol: 'zang' }, { codenaam: NW, rol: 'tekst' }] }], reacties: { u1: [{ codenaam: NB }], u2: [null, { codenaam: NW, tekst: 'Mooi' }, { codenaam: NB }], stuk: null } },
  { lijst: [null, { id: 'u2', key: B, mooi: { [C]: true }, makers: [null, { codenaam: NB, rol: 'zang' }, { codenaam: WEG, rol: 'tekst' }] }], reacties: { u2: [null, { codenaam: WEG, tekst: 'Mooi' }, { codenaam: NB }], stuk: null } });
zet('mediaVolgt', { [W]: ['zaak:KIKUNOI'], [B]: ['lid:' + W, 'zaak:KIKUNOI'], [C]: ['lid:' + B], stuk: null }, { [B]: ['zaak:KIKUNOI'], [C]: ['lid:' + B], stuk: null });
const drager = (key, naam) => ({ id: 'lid:' + key, drager: { soort: 'lid', code: key }, naam, soorten: ['uitgelicht'] });
zet('mediaAanwezig', { ['lid:' + W]: drager(W, NW), ['lid:' + B]: drager(B, NB) }, { ['lid:' + B]: drager(B, NB) });
zet('mediaMomenten', [null, { id: 'm1', aanwezigheid: 'lid:' + W, titel: 'Mijn dag aan zee' }, { id: 'm2', aanwezigheid: 'lid:' + B }], [null, { id: 'm2', aanwezigheid: 'lid:' + B }]);
zet('mediaWerkherkomst', [null, { maker: W, titel: 'Haar lied' }, { maker: B }], [null, { maker: B }]);

// wat zij leerde, en haar gesprekken
const project = (id, door, leden, extra) => ({ id, door, leden, uitgenodigd: [], taken: [], notities: [], ...extra });
zet('leren',
  { schrijfsels: { [W]: [{ tekst: 'Mijn opa' }], [B]: [] }, lijsten: { l1: { van: W }, l2: { van: B }, stuk: null }, sessies: { s1: { spelers: [B], uitgenodigd: [W] }, s2: { spelers: [B, C], uitgenodigd: [] }, stuk: null },
    projecten: { p1: project('p1', W, [W]), p2: project('p2', W, [W, B], { taken: [null, { wie: NW }, { wie: NB }], notities: [null, { van: NW, tekst: 'Bron gevonden' }, { van: NB }] }), p3: project('p3', B, [B], { uitgenodigd: [W, C], notities: [{ van: NW, tekst: 'Van wie haar naam eerder had' }] }), stuk: null } },
  { schrijfsels: { [B]: [] }, lijsten: { l2: { van: B }, stuk: null }, sessies: { s2: { spelers: [B, C], uitgenodigd: [] }, stuk: null },
    projecten: { p2: project('p2', B, [B], { taken: [null, { wie: null }, { wie: NB }], notities: [null, { van: WEG, tekst: 'Bron gevonden' }, { van: NB }] }), p3: project('p3', B, [B], { uitgenodigd: [C], notities: [{ van: NW, tekst: 'Van wie haar naam eerder had' }] }), stuk: null } });
zet('klets', { aan: { [W]: true, [B]: true }, gesprekken: [null, { a: B, b: W, beurten: [{ tekst: 'Mijn mens at vis' }] }, { a: B, b: C }] }, { aan: { [B]: true }, gesprekken: [null, { a: B, b: C }] });
zet('berichtVlaggen', { [W]: { ['dm:' + B]: { vast: true } }, [B]: { ['dm:' + W]: { stil: true }, ['dm:' + NW]: { weg: true }, ['dm:' + C]: { vast: true } }, stuk: null }, { [B]: { ['dm:' + C]: { vast: true } }, stuk: null });

// haar documenten en haar suite
zet('officeDocs',
  { d1: { key: W, titel: 'Mijn brief' }, d2: { key: B, gedeeldMet: [W, C], bewerkers: [W], laatstDoor: NW, versies: [null, { door: NW }, { door: NB }], audit: [{ door: NB, met: NW }], opmerkingen: [null, { key: W, door: NW, tekst: 'Mooi' }] }, stuk: null },
  { d2: { key: B, gedeeldMet: [C], bewerkers: [], laatstDoor: WEG, versies: [null, { door: WEG }, { door: NB }], audit: [{ door: NB, met: WEG }], opmerkingen: [null, { key: null, door: WEG, tekst: 'Mooi' }] }, stuk: null });
zet('officeAntwoorden',
  { d1: { [B]: { antwoorden: ['x'] } }, d2: { [W]: { antwoorden: ['Ik ben ziek', 2, null] }, [B]: { antwoorden: ['nee', 1] }, [WEG + ' 1']: { antwoorden: ['', 1] } }, stuk: null },
  { d2: { [B]: { antwoorden: ['nee', 1] }, [WEG + ' 1']: { antwoorden: ['', 1] }, [WEG + ' 2']: { antwoorden: ['', 2, null] } }, stuk: null });
zet('residentie',
  { suites: { [W]: {}, [B]: {} }, wie: { [NW]: W, [NB]: B }, kamers: { ['suite:' + NW]: {}, ['suite:' + NB]: { leden: { [W]: 1, [B]: 1 }, chat: [null, { codenaam: NW, tekst: 'Dag' }] }, stuk: null }, potjes: { salon: { spelers: [null, { key: W }] }, ['suite:' + NB]: { spelers: [{ key: B }] } }, paren: { [W]: B, [B]: W }, paarVerzoek: { [C]: { van: W }, [B]: { van: C } } },
  { suites: { [B]: {} }, wie: { [NB]: B }, kamers: { ['suite:' + NB]: { leden: { [B]: 1 }, chat: [null, { codenaam: WEG, tekst: 'Dag' }] }, stuk: null }, potjes: { ['suite:' + NB]: { spelers: [{ key: B }] } }, paren: {}, paarVerzoek: { [B]: { van: C } } });

// waar een zaak of een vriend haar nog zag staan: haar plek, een gedeelde rekening, een makelaar, een wachtlijst
zet('locatieDelen',
  [null, { id: 'd1', key: W, supplierCode: 'KIKUNOI', codenaam: NW, status: 'actief' }, { id: 'd2', key: B, supplierCode: 'KIKUNOI', codenaam: NB, status: 'actief' }, { id: 'd3', key: W, supplierCode: 'FUEGO', status: 'gestopt' }],
  [null, { id: 'd2', key: B, supplierCode: 'KIKUNOI', codenaam: NB, status: 'actief' }]);
zet('zorgInzageStil', { [W + '|KIKUNOI']: 1, [B + '|KIKUNOI']: 2 }, { [B + '|KIKUNOI']: 2 });
const deel = (key, paid) => ({ key, bedrag: 12, paid });
zet('splitsen',
  [null, { id: 's1', van: W, vanCodenaam: NW, totaal: 36, delen: [null, deel(B, true), deel(C, false)] }, { id: 's2', van: W, vanCodenaam: NW, delen: [deel(B, false)] }, { id: 's3', van: B, vanCodenaam: NB, delen: [deel(W, true), deel(C, false)] }, { id: 's4', van: C }],
  [null, { id: 's1', van: null, vanCodenaam: WEG, totaal: 36, delen: [deel(B, true)] }, { id: 's3', van: B, vanCodenaam: NB, delen: [deel(null, true), deel(C, false)] }, { id: 's4', van: C }]);
const kijker = (key, codename, extra) => ({ key, codename, supplierCode: 'MARE', ...extra }), weg = (extra) => kijker(null, WEG, extra);
zet('bezichtigingen',
  [null, kijker(W, NW, { ref: 'v1', wens: 'met rolstoel', status: 'bevestigd', moment: dag(3) + 'T11:00', keyless: { code: '123456' } }), kijker(W, NW, { ref: 'v2', wens: 'ochtend', status: 'aangevraagd' }),
    kijker(W, NW, { ref: 'v3', status: 'bevestigd', moment: dag(-3) + 'T11:00', keyless: { gebruikt: ['t'] } }), kijker(W, NW, { ref: 'v4', status: 'afgewezen' }), kijker(B, NB, { ref: 'v5', wens: 'met rolstoel', status: 'aangevraagd' })],
  [null, weg({ ref: 'v1', wens: null, status: 'ingetrokken', moment: dag(3) + 'T11:00' }), weg({ ref: 'v2', wens: null, status: 'ingetrokken' }),
    weg({ ref: 'v3', wens: null, status: 'bevestigd', moment: dag(-3) + 'T11:00', keyless: { gebruikt: ['t'] } }), weg({ ref: 'v4', wens: null, status: 'afgewezen' }), kijker(B, NB, { ref: 'v5', wens: 'met rolstoel', status: 'aangevraagd' })]);
zet('biedingen',
  [null, kijker(W, NW, { ref: 'o1', bedrag: 500, status: 'open' }), kijker(W, NW, { ref: 'o2', bedrag: 400, tegenbod: 450, status: 'tegenbod' }), kijker(W, NW, { ref: 'o3', bedrag: 300, status: 'geaccepteerd' }), kijker(B, NB, { ref: 'o4', bedrag: 600, status: 'open' })],
  [null, weg({ ref: 'o1', bedrag: 500, status: 'ingetrokken' }), weg({ ref: 'o2', bedrag: 400, tegenbod: 450, status: 'ingetrokken' }), weg({ ref: 'o3', bedrag: 300, status: 'geaccepteerd' }), kijker(B, NB, { ref: 'o4', bedrag: 600, status: 'open' })]);
zet('vastgoedAanbod', [null, { ref: 'a1', aanKeys: [W, B] }, { ref: 'a2', publiek: true }], [null, { ref: 'a1', aanKeys: [B] }, { ref: 'a2', publiek: true }]);
zet('assetWachtlijst', [null, { id: 'w1', key: W, codenaam: NW }, { id: 'w2', key: B, codenaam: NB }], [null, { id: 'w2', key: B, codenaam: NB }]);

/* Deze hebben hieronder een eigen toets: daar gaat het om wat iemand er daarna nog mee kan. */
const EIGEN_TOETS = ['posts', 'campagnes', 'salon', 'thuisBoekingen', 'thuisReviews', 'thuisWens', 'thuisHuizen', 'levensbanden', 'werkruimtes'];

test('1. een lade op haar sleutel gaat weg, en die van user-70 blijft staan', () => {
  const { EIGEN_TAKKEN, LID_TAKKEN } = laag({}).eigen, op = (voor) => ({ [voor + W]: { v: 1 }, [voor + B]: { v: 2 } });
  for (const tak of ['medicatie', 'gemoed', 'noodkaarten', 'mallLijsten', 'woningOnderhoud', 'levensbeleid']) assert.ok(EIGEN_TAKKEN.includes(tak), tak);
  for (const tak of ['bijles', 'klok']) assert.ok(LID_TAKKEN.includes(tak), tak);
  const data = { cvs: op(''), live: op(''), notifications: op(''), guestChats: { ['ZAAK|' + W]: 1, ['ZAAK|' + B]: 2 },
    wauw: { stemmingen: op('') }, geldbeleid: { perLid: { [NW]: { grens: 1 }, [NB]: { grens: 2 } } },
    rtfAppInstallaties: { ...op('mall:'), 'kind-1': ['rtf-dino'] } };
  for (const tak of EIGEN_TAKKEN) data[tak] = op('');
  for (const tak of LID_TAKKEN) data[tak] = op('lid:');
  const { db, wis } = laag(data);
  wis();
  const over = (o) => Object.keys(o);
  for (const tak of ['cvs', 'live', 'notifications', ...EIGEN_TAKKEN]) assert.deepEqual(over(db.data[tak]), [B], tak);
  for (const tak of LID_TAKKEN) assert.deepEqual(over(db.data[tak]), ['lid:' + B], tak);
  assert.deepEqual(over(db.data.guestChats), ['ZAAK|' + B]);
  assert.deepEqual(over(db.data.wauw.stemmingen), [B]);
  assert.deepEqual(over(db.data.geldbeleid.perLid), [NB], 'wie haar naam later krijgt, erft haar grens niet');
  assert.deepEqual(over(db.data.rtfAppInstallaties), ['mall:' + B, 'kind-1'], 'wat zij in de Mall uit de RTF-bibliotheek haalde; de kast van een kind staat in dezelfde kaart');
  const uren = { KIKUNOI: [{ staffId: 7, in: 't' }] }, klok = laag({ klok: { ...op('lid:'), ...uren } });
  klok.wis();
  assert.deepEqual(klok.db.data.klok, { ['lid:' + B]: { v: 2 }, ...uren }, 'haar wekkers gaan weg; de gewerkte uren van een zaak staan in dezelfde kaart');
});

test('2. per domein: wat van haar is gaat weg, wat van een ander is blijft zonder haar', () => {
  const { db, eigen, wis } = laag(kopie(VOOR));
  assert.deepEqual([...eigen.EIGEN_LADEN].sort(), [...Object.keys(VOOR), ...EIGEN_TOETS].sort(), 'elk domein uit de tabel heeft hier een geval');
  const weg = wis();
  for (const tak of Object.keys(VOOR)) assert.deepEqual(db.data[tak], NA[tak], tak);
  assert.deepEqual([...weg].filter((r) => typeof r === 'string').sort(), ['media/lied.mp3', 'media/spraak.webm', 'media/van-haar.png', 'media/weggehaald.mp3'], 'haar foto, haar spraakbericht en haar nummers, en niet die van Bram');
  assert.deepEqual([...weg].filter((r) => typeof r !== 'string'), [{ soort: 'theater', wat: 'v1.webm' }], 'en het bestand van haar ene film');

  const na = kopie(db.data);
  wis();
  assert.deepEqual(db.data, na, 'een tweede keer vindt niets meer');
});

test('3. zonder codenaam gaat weg wat op haar sleutel ligt, en raakt niemand iets kwijt op een lege naam', () => {
  const { db, wis } = laag(kopie(VOOR));
  wis(W, null);
  assert.deepEqual(db.data.gedachten, NA.gedachten);
  assert.deepEqual(db.data.mailSleutels, VOOR.mailSleutels);
  for (const tak of ['notities', 'agendas', 'connections', 'clips', 'theaterVideos', 'mediaVolgt', 'locatieDelen', 'splitsen', 'biedingen']) assert.deepEqual(db.data[tak], NA[tak], tak);
  assert.equal(db.data.notifications[B][2].title, 'Melding vervallen', 'het alarm hing ook aan haar sleutel');
  // waar al geen naam meer stond, is "geen naam" niet haar naam
  const kaal = { vonk: { meldingen: [{ van: null, over: null }] }, rendezvous: { meldingen: [{ van: null }] }, clipsReacties: { c2: [{ codenaam: null }] }, clipsMeldingen: [{ clipId: 'c2', van: null }],
    muziek: [{ key: B, makers: [{ key: B, codenaam: null }], laatsteMaker: null }], muziekUitgaven: { lijst: [{ key: B, makers: [{ codenaam: null }] }], reacties: {} }, leren: { projecten: { p: { leden: [B], taken: [{ wie: null }], notities: [{ van: null }] } } },
    officeDocs: { d2: { key: B, laatstDoor: null } }, residentie: { kamers: { salon: { chat: [{ codenaam: null }] } } }, thuisBoekingen: [{ gast: null, status: 'bevestigd' }], notifications: { [B]: [{ id: 1, title: 'Dag', vanCodenaam: null }] } };
  const niemand = laag(kopie(kaal));
  niemand.wis(W, null);
  for (const tak of Object.keys(kaal)) assert.deepEqual(niemand.db.data[tak], kaal[tak], tak);
});

test('4. wissen legt niets aan: niet in een lege opslag, en niet voor wie niets bewaarde', () => {
  const leeg = laag({});
  leeg.wis();
  assert.deepEqual(leeg.db.data, { cvs: {}, live: {}, notifications: {} });
  const { db, wis } = laag(kopie(VOOR)), voor = kopie(db.data);
  wis('user-12345', 'Stille Reiger 77B0');
  assert.deepEqual(db.data, voor, 'van een ander verandert er geen rij');
});

test('5. een domein zonder zijn vergeetfunctie is een fout, en dan is er in deze laag nog niets gewist', () => {
  const pad = require.resolve(path.join(S, 'kern', 'gedachten')), echt = require.cache[pad] || (require(pad), require.cache[pad]);
  const { db, wis } = laag(kopie(VOOR)), voor = kopie(db.data), goed = echt.exports;
  echt.exports = () => ({ gedachtenVan() {} });
  try { assert.throws(() => wis(), /gedachten heeft geen vergeetfunctie/); } finally { echt.exports = goed; }
  assert.deepEqual(db.data, voor);
  wis();
  assert.deepEqual(db.data.gedachten, NA.gedachten);
});

test('6. wie een uitnodiging van haar had, hoort dat die vervallen is; een zaak krijgt geen seintje van een lid', () => {
  const { wis, seinen, db } = laag({ agendas: { ['lid:' + B]: [{ titel: 'Eten', datum: dag(3), vanKey: 'lid:' + W }], 'zaak:KIKUNOI': [{ titel: 'Eten', vanKey: 'lid:' + W }] } });
  wis();
  assert.deepEqual(db.data.agendas, { ['lid:' + B]: [], 'zaak:KIKUNOI': [] });
  assert.deepEqual(seinen, [[B, 'agenda', { kind: 'vervallen', titel: 'Eten', datum: dag(3) }]]);

  // staat een zaak nog naar haar te kijken, dan haalt dat scherm de lijst opnieuw op; de zaak waar zij al stopte niet
  const open = laag({ locatieDelen: kopie(VOOR.locatieDelen), biedingen: kopie(VOOR.biedingen) });
  open.wis();
  assert.deepEqual(open.seinen, [['zaak:KIKUNOI', 'sync', { scope: 'gastloc' }], ['zaak:MARE', 'sync', { scope: 'vastgoed' }]]);
});

test('6b. een band met haar eindigt alsof zij hem zelf verbrak: de ander ziet dat er iets eindigde, en niet met wie', () => {
  const { db, wis } = laag({}), { levensband: L } = require(path.join(S, 'kern', 'levensband'))({ db, save() {} });
  const band = (van, aan, soort) => L.bandVraag(van, aan, { soort }).band.id;
  const partner = band(W, B, 'partner'), mentor = band(C, W, 'mentor'), vanBram = band(B, C, 'familie');
  L.bandBevestig(B, partner); L.bandBevestig(C, vanBram);
  L.deelZet(W, { bandId: partner, stuk: 'gezondheid', vervalt: dag(30) });
  L.deelZet(B, { bandId: partner, stuk: 'afspraken', vervalt: dag(30) }); L.deelZet(B, { bandId: vanBram, stuk: 'talen', vervalt: dag(30) });
  assert.deepEqual([L.inzage(B, W).stukken.length, L.delingen(B).length], [1, 2]);
  db.data.levensbanden.banden.push({ id: 'oud', lid: W, profiel: null, staat: 'verbroken', verbrokenDoor: W });
  wis();
  assert.deepEqual(L.banden(B).map((b) => [b.id, b.staat]), [[vanBram, 'bevestigd']], 'zijn eigen band blijft');
  assert.deepEqual(L.bandBeeindigd(B).map((b) => [b.id, b.soort, Object.keys(b).length]), [[partner, 'partner', 3]]);
  assert.deepEqual([L.bandVerzoeken(C), L.bandBeeindigd(C).map((b) => b.id), L.bandBevestig(C, mentor).status], [[], [mentor], 400], 'het verzoek dat open stond is ingetrokken');
  assert.deepEqual(L.delingen(B).map((d) => d.bandId), [vanBram], 'wat via die band te zien was ook');
  assert.equal(JSON.stringify(db.data.levensbanden).includes('"' + W + '"'), false);
  assert.equal(db.data.levensbanden.banden.some((b) => b && b.id === 'oud'), false, 'een band zonder iemand aan een van beide kanten is er niet meer');
  assert.equal(L.bandVraag(W, B, { soort: 'mentor' }).ok, true, 'wie hier later bij komt begint opnieuw');
});

test('7. de getekende overeenkomst blijft; van wie nooit tekende blijft niets', () => {
  const { db, wis } = laag({ onboarding: { profielen: { [W]: { velden: { adres: 'Dorpsstraat 12' }, ondertekeningen: {} } } } });
  wis();
  assert.deepEqual(db.data.onboarding, { profielen: {} });
});

test('8. een arrangement dat De Rechterhand al regelt blijft in de rij als "kan niet doorgaan", zonder haar', () => {
  const van = (a, b, extra) => ({ id: a + '|' + b, akkoord: { [a]: true, [b]: true }, bijRechterhand: true, ...extra });
  const { db, wis } = laag({ lifestyle: { [B]: { tables: [{ naam: 'Rendez-vous met ' + NW }, { naam: 'Tafel voor twee' }] } }, rendezvous: { voorstellen: {
    [W + '|' + B]: van(W, B, { fulfilment: { state: 'IN_PROGRESS', confirmation: 'Tafel op naam van ' + NW, history: [{ state: 'REQUESTED' }] } }),
    [B + '|' + W]: van(B, W) } } });
  wis();
  const v = db.data.rendezvous.voorstellen;
  assert.deepEqual(Object.keys(v).sort(), [WEG + ' 2|' + B, WEG + '|' + B], 'twee avonden blijven twee regels');
  for (const r of Object.values(v)) assert.deepEqual([r.akkoord, r.fulfilment.state], [{}, 'CANNOT_FULFIL']);
  assert.equal(v[WEG + '|' + B].fulfilment.confirmation, 'Tafel op naam van ' + WEG);
  assert.deepEqual(v[WEG + '|' + B].fulfilment.history.map((h) => h.state), ['REQUESTED', 'CANNOT_FULFIL']);
  assert.deepEqual(db.data.lifestyle[B].tables.map((t) => t.naam), ['Rendez-vous met ' + WEG, 'Tafel voor twee']);
  assert.equal(JSON.stringify(db.data.rendezvous).includes('"' + W), false);
});

/* ---------- RTG Thuis, door het domein zelf ---------- */
function vakantiehuizen() {
  const db = { data: {} };
  const { thuis } = require(path.join(S, 'kern', 'thuis'))({ db, save() {}, crypto, schoon: (t, n) => String(t == null ? '' : t).trim().slice(0, n), reiswijzer: null, landVind: () => null, findSupplier: null, LANDEN: {} });
  const huis = (host, extra) => thuis.thuisHuisZet(host, { titel: 'Finca van ' + host, plaats: 'Ibiza', prijs: 100, instant: true, annulering: 'streng', ...extra }).huis.id;
  const boek = (gast, id, van, tot, extra) => { const r = thuis.thuisBoek(gast, { id, van: dag(van), tot: dag(tot), gasten: 1, ...extra }); assert.equal(r.ok, true, r.error); return db.data.thuisBoekingen.find((b) => b.ref === r.boeking.ref); };
  /* Inchecken kan alleen op de dagen van het verblijf (kern/thuis/boeken.js). Deze toetsen gaan over
     vergeten en schuiven de klok niet: een verblijf op een latere dag staat er als geschiedenis. */
  const binnen = (gast, b) => { if (b.van <= dag(0)) assert.equal(thuis.thuisCheckin(gast, b.ref).ok, true); else b.status = 'ingecheckt'; };
  const verblijf = (gast, id, van, sterren, tekst) => { const b = boek(gast, id, van, van + 1); binnen(gast, b); thuis.thuisCheckuit(gast, b.ref); if (sterren) thuis.thuisReview(gast, { ref: b.ref, sterren, tekst }); return b; };
  return { db, thuis, huis, boek, verblijf, binnen, vergeet: require(path.join(S, 'kern', 'thuis', 'vergeten'))({ db }) };
}

test('9. RTG Thuis als gast: haar cijfer telt mee en haar beoordeling is nergens meer te lezen; wat nog moest beginnen vervalt', () => {
  const { db, thuis, huis, boek, verblijf, binnen: zetBinnen, vergeet } = vakantiehuizen(), id = huis('Cor de Host');
  verblijf(NW, id, 0, 1, 'Mijn dochter viel van de trap');
  verblijf(NB, id, 2, 5, 'Prachtig, zei ook ' + NW);
  const binnen = boek(NW, id, 4, 6, { bericht: 'Graag een bedhek' }), komt = boek(NW, id, 20, 22), vanBram = boek(NB, id, 30, 32, { bericht: 'Tot dan' });
  zetBinnen(NW, binnen);
  thuis.thuisBericht(NW, binnen.ref, 'De kraan lekt'); thuis.thuisBericht('Cor de Host', binnen.ref, 'Ik kom eraan, ' + NW);
  thuis.thuisWensToggle(NW, id); thuis.thuisWensToggle(NB, id);
  const bram = kopie(vanBram);
  assert.equal(thuis.thuisDetail(id, dag(20), dag(22)).huis.beschikbaar, false);
  vergeet(NW);

  const r = thuis.thuisHuisReviews(id);
  assert.deepEqual(r.rating, { sterren: 3, aantal: 2 }, 'het cijfer blijft tellen');
  assert.deepEqual(r.reviews.map((x) => [x.door, x.tekst]), [[NB, 'Prachtig, zei ook ' + WEG]]);
  assert.deepEqual([komt.status, komt.terugPct, thuis.thuisDetail(id, dag(20), dag(22)).huis.beschikbaar], ['geannuleerd', 50, true], 'naar het beleid van het huis, en de periode is weer vrij');
  assert.deepEqual([binnen.status, binnen.gast, binnen.bericht, binnen.berichten.map((m) => m.tekst)], ['ingecheckt', WEG, '', ['Ik kom eraan, ' + WEG]]);
  assert.equal(thuis.thuisCheckuit('Cor de Host', binnen.ref).ok, true, 'de verhuurder checkt haar uit');
  assert.equal(thuis.thuisHostBord('Cor de Host').inkomstenTotaal, 400, 'en heeft het voor zijn boeken');
  assert.deepEqual(vanBram, bram, 'de naam van Bram begint met die van haar; zijn verblijf staat er nog');
  assert.deepEqual(db.data.thuisWens, { [NB]: [id] });
  assert.deepEqual([thuis.thuisMijnReizen(NW).reizen, thuis.thuisMijnReizen(NB).reizen.length], [[], 2], 'wie de naam later krijgt, erft geen reis');
  assert.equal(new RegExp('trap|bedhek|kraan|' + NW + '(?! 1A2B)').test(JSON.stringify(db.data)), false, JSON.stringify(db.data));
});

test('10. RTG Thuis als verhuurder: haar huis is niet meer te vinden of te boeken, en wie al binnen is kan nog uitchecken', () => {
  const { db, thuis, huis, boek, verblijf, vergeet } = vakantiehuizen(), haar = huis(NW, { instant: false }), zijn = huis('Cor de Host');
  const toegezegd = boek(NB, haar, 20, 22), wacht = boek(NB, haar, 30, 32), binnen = boek(NB, haar, 0, 2), voorbij = verblijf(NW, zijn, 0);
  for (const b of [toegezegd, binnen]) thuis.thuisBeslis(NW, b.ref, true);
  thuis.thuisCheckin(NB, binnen.ref);
  thuis.thuisReview('Cor de Host', { ref: voorbij.ref, sterren: 5, tekst: 'Nette gast' });
  db.data.thuisHuizen[zijn].coHosts = [NW, NB];
  vergeet(NW);
  assert.deepEqual(Object.keys(db.data.thuisHuizen), [zijn]);
  assert.deepEqual(db.data.thuisHuizen[zijn].coHosts, [NB]);
  assert.equal(thuis.thuisDetail(haar).status, 404);
  assert.equal(thuis.thuisBoek(NB, { id: haar, van: dag(50), tot: dag(51) }).status, 404);
  assert.deepEqual([toegezegd.status, toegezegd.terugPct, wacht.status, binnen.status], ['geannuleerd', 100, 'afgewezen', 'ingecheckt']);
  assert.equal(thuis.thuisCheckuit(NB, binnen.ref).ok, true);
  assert.equal(thuis.thuisMijnReizen(NB).reizen.length, 3, 'Bram ziet bij zijn reizen wat ervan werd');
  assert.deepEqual(db.data.thuisReviews, [], 'wat een verhuurder over haar schreef telde alleen voor haar');
  assert.equal(db.data.thuisBoekingen.some((b) => b.host === NW || b.gast === NW), false);

  // een lege rij of een boeking zonder gesprek houdt het niet tegen
  const kapot = laag({ thuisBoekingen: [null, { gast: NW, status: 'uitgecheckt' }], thuisReviews: [null, { gast: NW, richting: 'gast', sterren: 4 }], thuisHuizen: { stuk: null } });
  kapot.wis();
  assert.deepEqual([kapot.db.data.thuisBoekingen[1].gast, kapot.db.data.thuisReviews[1].sterren, kapot.db.data.thuisHuizen], [WEG, 4, { stuk: null }]);
});

test('10b. RTG Thuis: de datum zegt of een verblijf begon, en niet of iemand op "Check-in" drukte', () => {
  // op beide plekken: gisteren begonnen, vandaag begint, vandaag vertrekt, voorbij, en nog te gaan
  const wanneer = { bezig: [-1, 2], vandaag: [0, 3], vertrekt: [-3, 0], voorbij: [-40, -37], morgen: [1, 4] };
  const verblijven = (gast, host) => {
    const v = vakantiehuizen(), id = v.huis(host, { keyless: true }), uit = {};
    Object.entries(wanneer).forEach(([naam, [van, tot]], n) => { uit[naam] = v.boek(gast, id, 100 + 5 * n, 103 + 5 * n); Object.assign(uit[naam], { van: dag(van), tot: dag(tot) }); });
    assert.ok(Object.values(uit).every((b) => b.status === 'bevestigd' && /^\d{6}$/.test(b.deurcode)));
    return { ...v, uit, stand: () => Object.fromEntries(Object.entries(uit).map(([n, b]) => [n, b.status])) };
  };
  const alsHost = verblijven(NB, NW);
  alsHost.vergeet(NW);
  assert.deepEqual(alsHost.stand(), { bezig: 'bevestigd', vandaag: 'bevestigd', vertrekt: 'bevestigd', voorbij: 'bevestigd', morgen: 'geannuleerd' });
  assert.deepEqual([alsHost.uit.voorbij.terugPct, alsHost.uit.morgen.terugPct], [undefined, 100]);
  const reis = (ref) => alsHost.thuis.thuisMijnReizen(NB).reizen.find((r) => r.ref === ref);
  for (const naam of ['bezig', 'vandaag', 'vertrekt']) assert.match(String(reis(alsHost.uit[naam].ref).deurcode), /^\d{6}$/, naam + ': wie er slaapt komt de deur nog in');
  assert.equal(reis(alsHost.uit.morgen.ref).deurcode, null);
  assert.deepEqual([alsHost.thuis.thuisCheckin(NB, alsHost.uit.bezig.ref).ok, alsHost.thuis.thuisCheckuit(NB, alsHost.uit.bezig.ref).ok], [true, true]);

  const alsGast = verblijven(NW, 'Cor de Host');
  alsGast.vergeet(NW);
  assert.deepEqual(alsGast.stand(), { bezig: 'ingecheckt', vandaag: 'ingecheckt', vertrekt: 'ingecheckt', voorbij: 'ingecheckt', morgen: 'geannuleerd' });
  assert.deepEqual([alsGast.uit.voorbij.terugPct, alsGast.uit.voorbij.deurcode, alsGast.uit.morgen.terugPct], [undefined, null, 0], 'streng: een dag vooraf geeft niets terug, en wie al vertrokken is heeft geen deurcode meer nodig');
  assert.ok(Object.values(alsGast.uit).every((b) => b.gast === WEG));
  // zij kan het zelf niet meer afronden, ook niet wat al voorbij was: dan bleef het verblijf voor de verhuurder open staan
  for (const naam of ['bezig', 'voorbij']) assert.equal(alsGast.thuis.thuisCheckuit('Cor de Host', alsGast.uit[naam].ref).ok, true, 'de verhuurder checkt haar uit: ' + naam);
  assert.equal(alsGast.uit.voorbij.uitbetaling.status, 'zelf-afspreken', 'RTG belooft geen uitbetaling die niemand uitvoert');
});

/* ---------- De Salon ---------- */
test('11. De Salon van een zaak noemt haar niet meer, en een geplande post met een lege plek gaat niet de deur uit', () => {
  const { legePlek, NAAM_WEG } = require(path.join(S, 'kern', 'salon', 'vergeten'));
  const over = Date.now() + 9e6, gepland = (tekst, extra) => ({ id: tekst.slice(0, 9), soort: 'post', tekst, titel: null, publiceerOp: new Date(over).toISOString(), status: 'gepland', ...extra });
  const { db, wis } = laag({
    posts: [null, { id: 1, partnerCode: 'ZAAK', text: 'Dank aan ' + NW + ' en ' + NB, deal: { titel: 'Voor ' + NW, claims: [] }, comments: [null] },
      { id: 2, partnerCode: 'ZAAK', text: 'Rood of wit?', poll: { vraag: 'Wat koos ' + NW + '?', opties: [{ tekst: 'Rood', stemmen: [W, B] }, { tekst: 'Wit', stemmen: [B + '1'] }] } },
      { id: 3, authorKey: B, text: 'Gegeten met ' + NW, comments: [{ key: C, noemt: [W, C] }], meldingen: [{ key: W, reden: 'x' }] }, { id: 4, authorKey: W, text: 'Van haar' }],
    campagnes: { ZAAK: [null, gepland('Dank, ' + NW), gepland('Dank, ' + NB), gepland('Actie', { soort: 'deal', titel: 'Taart van ' + NW }), { status: 'geplaatst', tekst: 'Dank, ' + NW }], ANDER: [gepland('Tot morgen, ' + NW)], stuk: null },
    salon: { bio: { [W]: 'Vlinders', [B]: 'x' }, volgtLid: { [W]: [B], [B]: [W, C] }, bewaard: { [W]: [1] }, verborgen: { [W]: [2] } } });
  wis();
  const [, post, poll, vanBram] = db.data.posts;
  assert.equal(db.data.posts.length, 4, 'haar eigen post is weg');
  assert.deepEqual([post.text, post.deal.titel], ['Dank aan ' + WEG + ' en ' + NB, 'Voor ' + WEG]);
  assert.equal(poll.poll.vraag, 'Wat koos ' + WEG + '?');
  assert.deepEqual(poll.poll.opties.map((o) => o.stemmen), [['gewist', B], [B + '1']], 'de uitslag klopt nog');
  assert.equal(vanBram.text, 'Gegeten met ' + NW, 'wat een ander lid schreef zijn zijn woorden');
  assert.deepEqual([vanBram.comments[0].noemt, vanBram.meldingen], [[C], [{ key: null, reden: 'x' }]]);

  const [, dank, bram, taart, geplaatst] = db.data.campagnes.ZAAK;
  for (const c of [dank, taart, db.data.campagnes.ANDER[0]]) assert.deepEqual([c.status, c.reden, legePlek(c)], ['tegengehouden', NAAM_WEG, true]);
  assert.deepEqual([bram.status, bram.tekst, 'reden' in bram], ['gepland', 'Dank, ' + NB, false]);
  assert.deepEqual([geplaatst.status, geplaatst.tekst], ['geplaatst', 'Dank, ' + WEG]);
  assert.deepEqual(db.data.salon, { bio: { [B]: 'x' }, volgtLid: { [B]: [C] }, bewaard: {}, verborgen: {} });
});

test('12. de managers van die zaak horen het meteen in de bel, een keer, en verder niemand', () => {
  const over = new Date(Date.now() + 9e6).toISOString(), bel = [], bewaard = [];
  const db = { data: { posts: [], supplierNotifications: {}, campagnes: { ZAAK: [{ soort: 'post', tekst: 'Dank, ' + NW, titel: null, publiceerOp: over, status: 'gepland' },
    { soort: 'post', tekst: 'Toen, ' + NW, titel: null, publiceerOp: over, status: 'geplaatst' }], ANDER: [{ soort: 'post', tekst: 'Dank, ' + NB, titel: null, publiceerOp: over, status: 'gepland' }] } } };
  const notifySupplier = require(path.join(S, 'opzet', 'leveranciersmeldingen'))({ meldingen: () => db.data.supplierNotifications, save: () => bewaard.push(1), crypto,
    rtgKlok: require(path.join(S, 'lib', 'klok')), sseToSupplier: (code, wat, n, wie) => bel.push([code, wat, n.body, wie]) });
  const vergeet = require(path.join(S, 'kern', 'salon', 'vergeten'))({ db, notifySupplier });
  vergeet(W, NW); vergeet(W, NW);
  assert.deepEqual(bel, [['ZAAK', 'notify', '"Dank, ' + WEG + '": er stond een naam in die er niet meer is; plan een nieuwe zonder die naam.', { staffId: null }]]);
  assert.deepEqual([db.data.supplierNotifications.ZAAK.length, db.data.supplierNotifications.ANDER], [1, undefined]);
  assert.deepEqual(bewaard, [], 'de wissing legt alles in een keer vast, ook deze regel');
});

test('13. een geclaimde aanbieding blijft een aantal; de code is daarna niet meer te gebruiken en niet te roteren', () => {
  const db = { data: { posts: [{ id: 5, partnerCode: 'ZAAK', deal: { titel: 'Een glas cava', geldigTot: dag(5), claims: [] } }] } };
  const salon = require(path.join(S, 'kern', 'salon-claimcode'))({ db, save() {}, crypto });
  const idem = (n) => 'een-hele-lange-sleutel-' + n, claim = (key, codename, n) => salon.uitgeven({ postId: 5, key, codename, idempotentieSleutel: idem(n) }).code;
  const kassa = (code, n) => salon.verzilver({ code, partnerCode: 'ZAAK', actor: 'kassa', idempotentieSleutel: idem(n) });
  const haar = claim(W, NW, 1), zijn = claim(B, NB, 2), gebruikt = claim('user-7x', 'Iemand 0001', 3);
  assert.equal(kassa(gebruikt, 4).ok, true);
  const vergeet = require(path.join(S, 'kern', 'salon', 'vergeten'))({ db });
  vergeet(W, NW); vergeet('user-7x', 'Iemand 0001');

  const [a, b, c] = db.data.posts[0].deal.claims;
  assert.equal(db.data.posts[0].deal.claims.length, 3, 'het aantal blijft');
  assert.deepEqual([a.key, a.codename, a.status, c.key, c.codename, c.status], [null, WEG, 'ingetrokken', null, WEG, 'verzilverd']);
  assert.equal(JSON.stringify(a).includes(salon.lidHash(W)), false, 'ook de afdruk van haar sleutel is weg');
  assert.equal(kassa(haar, 5).status, 404);
  assert.equal(salon.roteer({ postId: 5, key: W, idempotentieSleutel: idem(6) }).status, 404);
  assert.deepEqual([b.key, b.codename, kassa(zijn, 7).codename], [B, NB, NB]);
  assert.equal(salon.migreerAlles().gewijzigd > 0, false, 'en de opstart maakt er geen oude code van');
});

/* ---------- hele sleutels ---------- */
test('14. de techniek van het betalen: user-70 en "Amberen Vos 1A2B" houden hun regel', () => {
  const ring = { ['tik|' + W + '|1']: { ok: true }, ['tik|' + B + '|1']: { ok: true, naam: NB }, b2: { aan: NW }, b3: { aan: NB }, b4: null, b5: { melding: 'Betaald aan:\n' + NW } };
  const { db, wis } = laag({ betaalIdem: { ...ring, _keys: Object.keys(ring) },
    betaalWaarheid: { a: { actor: 'lid:' + W, bedrag: 5, context: { key: W, userId: 7, idem: 'pot|' + W + '|x', pot: 'p' } }, b: { actor: 'lid:' + B, context: { key: B, idem: 'pot|' + B + '|x' } }, c: { actor: 'zaak:ZAAK' }, d: null } });
  const bram = kopie(db.data.betaalWaarheid.b);
  wis();
  assert.deepEqual(db.data.betaalIdem, { ['tik|' + B + '|1']: { ok: true, naam: NB }, b3: { aan: NB }, b4: null, _keys: ['tik|' + B + '|1', 'b3', 'b4'] });
  assert.deepEqual(db.data.betaalWaarheid, { a: { actor: 'lid:vergeten', bedrag: 5, context: { pot: 'p' } }, b: bram, c: { actor: 'zaak:ZAAK' }, d: null });
});

test('15. op de marketingbalie houdt "Amberen Vos 1A2B" zijn naam als "Amberen Vos" weggaat', () => {
  const db = { data: {} }, save = () => {}, keten = require('../server/lib/keten');
  const balie = require(path.join(S, 'kern', 'marketing', 'balie'))({ db, save, journaal: require(path.join(S, 'kern', 'marketing', 'journaal'))({ db, keten }), dossier: { huidig: () => null }, meelezers: () => [] });
  const leg = (concept) => balie.voorstel('ZAAK', { soort: 'antwoord', uitgang: 'gastchat', agent: 'ticket-answering', concept }, 'ticket-answering',
    { gastlijn: 'keuken|' + C, gast: 'Cor 0002', afdeling: 'keuken', vraag: concept, spoed: [] }).voorstel.id;
  const id = leg('Zeg tegen ' + NB + ' dat ' + NW + ' belde.'), alleenBram = leg('De groeten van ' + NB + '.');
  require(path.join(S, 'kern', 'vergeten', 'zaken'))({ db, save }).wisBijZaken(W, NW);
  const staat = (x) => balie.lijst('ZAAK').voorstellen.find((v) => v.id === x);
  assert.equal(staat(id).concept, 'Zeg tegen ' + NB + ' dat ' + WEG + ' belde.');
  assert.equal(staat(alleenBram).concept, 'De groeten van ' + NB + '.');
});

/* ---------- waarmee zij binnenkwam ---------- */
test('16. wat op het nummer van haar account ligt gaat ook weg: haar passkeys, haar sleutelwoorden en de melding op haar telefoon', () => {
  const op = (wat) => ({ 7: wat, 70: wat }), adres = (naam) => ({ endpoint: 'https://push.example/' + naam });
  const { db, wis } = laag({ webauthn: op([{ id: 'c', naam: 'Telefoon van Wilma' }]), webauthnSpoor: op([{ at: 't' }]), sleutelwoorden: op({ woorden: [] }),
    herstel2fa: op({ hash: 'h', tot: 9, pogingen: 0 }),
    algPinHerstel: { a: { key: W, tot: 9 }, b: { key: B, tot: 9 }, c: null },
    pushSubsUser: { 7: [null, adres('haar'), adres('samen')], 70: [adres('samen'), adres('zijn')], 9: null },
    pushSubs: { rtg: [null, adres('haar'), adres('samen'), adres('zijn')], lifestyle: [adres('haar')], stuk: null } });
  wis();
  for (const tak of ['webauthn', 'webauthnSpoor', 'sleutelwoorden', 'herstel2fa']) assert.deepEqual(Object.keys(db.data[tak]), ['70'], tak);
  assert.deepEqual(db.data.algPinHerstel, { b: { key: B, tot: 9 }, c: null });
  assert.deepEqual(db.data.pushSubsUser, { 70: [adres('samen'), adres('zijn')], 9: null });
  assert.deepEqual(db.data.pushSubs, { rtg: [null, adres('samen'), adres('zijn')], lifestyle: [], stuk: null }, 'wie de telefoon met haar deelt, houdt zijn meldingen');
});

/* ---------- "al mijn gegevens" ---------- */
test('17. de uitvoer geeft haar eigen aantekeningen mee, zonder een ander erin en zonder iets aan te leggen', () => {
  const uitvoer = (data) => { const db = { data }; return [require(path.join(S, 'kern', 'identiteit', 'eigenuitvoer'))({ opslag: () => db.data }), db]; };
  const op = (wat) => ({ [W]: wat, [B]: { van: 'Bram' } }), rij = (tekst) => [null, { key: W, tekst }, { key: B, tekst: 'Van Bram' }];
  const [eigen, db] = uitvoer({ medicatie: op({ schema: ['Metformine'] }), gemoed: op({ dagen: ['zwaar'] }), noodkaarten: op({ watNodig: 'Epilepsie' }), zorgProfielen: op({ allergie: 'noten' }),
    voeding: op({ dagen: ['Soep'] }), training: op({ lijst: ['Knie'] }), dagmetingen: op({ slaap: [5] }), mallLijsten: op([{ naam: 'Feest' }]), woningOnderhoud: op({ klussen: ['Lek'] }),
    gedachten: rij('Ik mis haar'), doelen: rij('Stoppen met roken'), gewoonten: rij('Wandelen'),
    leren: { schrijfsels: { [W]: [{ tekst: 'Mijn opa' }], [B]: [{ tekst: 'Van Bram' }] }, lijsten: { a: { id: 'a', van: W, naam: 'Frans' }, b: { id: 'b', van: B, naam: 'Van Bram' }, c: null } },
    bijles: { ['lid:' + W]: { beurten: [null, { rol: 'user', tekst: 'Hoe werken breuken?' }], at: 't' }, ['lid:' + B]: { beurten: [{ tekst: 'Van Bram' }] } },
    klok: { ['lid:' + W]: { wekkers: [{ tijd: '07:00', label: 'Insuline' }], timers: [] }, ['lid:' + B]: { wekkers: [{ label: 'Van Bram' }] } },
    connect: { horizon: { [W]: { schuif: 80, onderwerpen: { sterrenkunde: 2 }, tikken: [{ k: 'herhaalsleutel' }] } }, dossier: op([{ onderwerp: 'Broodbakken', trede: 'geoefend' }]) },
    notities: { ['lid:' + W]: [null, { id: 1, tekst: 'De kluiscode', gedeeldMet: [B, C], agendaId: 4 }], ['lid:' + B]: [{ id: 2, tekst: 'Van Bram', gedeeldMet: [W] }] },
    agendas: { ['lid:' + W]: [{ id: 3, titel: 'Chemo', deelnemers: [{ key: 'lid:' + B }] }, { id: 5, titel: 'Eten', vanKey: 'lid:' + B, bronId: 9 }] } });
  const voor = kopie(db.data), uit = eigen(W), tekst = JSON.stringify(uit);
  for (const woord of ['Metformine', 'zwaar', 'Epilepsie', 'noten', 'Soep', 'Knie', 'slaap', 'Feest', 'Lek', 'Ik mis haar', 'Stoppen met roken', 'Wandelen', 'Mijn opa', 'Frans', 'Hoe werken breuken?', 'Insuline', 'sterrenkunde', 'Broodbakken', 'De kluiscode', 'Chemo'])
    assert.ok(tekst.includes(woord), woord + ' zit in de uitvoer');
  assert.equal(/Bram|user-|herhaalsleutel/.test(tekst), false, 'geen ander lid, en geen sleutel: ' + tekst);
  assert.deepEqual([uit.notities[0].gedeeldMet, uit.agenda[0].genodigden, uit.agenda.map((i) => i.doorEenAnderGestuurd)], [2, 1, [false, true]]);
  assert.deepEqual(db.data, voor, 'opvragen verandert niets');

  const [leeg, niets] = uitvoer({});
  for (const [soort, wat] of Object.entries(leeg(W))) assert.ok(wat === null || (Array.isArray(wat) && !wat.length), soort);
  assert.deepEqual(niets.data, {}, 'wie niets bijhield krijgt er geen lade voor');
});

/* ---------- de toets die zelf zoekt ---------- */
/* WAT OP DE SLEUTEL VAN EEN LID LIGT EN NIET GEWIST WORDT, met de reden. Alles hier is bekeken;
   wat een oordeel vraagt is gemeld en wacht op een besluit. Wordt een regel wel gewist, haal hem
   dan weg: de toets zegt het. */
const MET_REDEN = {
  'het domein wist het, onder een andere naam (ledengids, sessieregister, ontmoetVergeetLid)': ['memberDir', 'sessiecontext', 'ontmoetVoorstellen'],
  'de sleutel is hier van een film, een medewerker of het kantoor': ['drmSleutels', 'balieZetels', 'boardroomToegang', 'kantoorHuis', 'kantoorKoppelwegen',
    'kantoorUitnodigingen', 'theaterKijkplicht', 'werkbeleid', 'werkplekMensen', 'werkplekTaken', 'werkplekToegang'],
  'van twee zaken samen (kern/aankoop/oprekening.js): geen lidsleutel; op een open vraag staat een personeelsplek, hoogstens veertien dagen': ['opRekening'],
  'hoort bij wat een zaak van hem heeft (vergeten/zaakboeken.js)': ['retailApart', 'stylingVoorstellen', 'vakRitmes'],
  'een boeking bij een zaak houdt haar klantsleutel; dat punt staat open in vergeten/positie.js': ['reisAanvragen'],
  'geld, belasting en overheid: administratie, en hoe lang die blijft is hier niet vastgelegd': ['assetGebruik', 'assetTerugkoop', 'assetTickets', 'betaalVerzoeken', 'directBetalingen', 'directOntvangsten', 'labFonds', 'reisGeldrijen', 'reisTeruggaven',
    'reisUitkeringen', 'rijkAanslagen', 'rijkBerichten', 'rijkBezwaren', 'rijkKvk', 'rijkRijbewijzen', 'rijkSubsidies', 'rijkToeslagen', 'rijkUitkeringen', 'rijkVoertuigen', 'waterAanslagen', 'waterMeldingen'],
  'een keten van bewijs, waar een regel niet uit kan': ['experiencePlatform', 'livingWorld'],
  'verloopt vanzelf, en is daarna weg': ['arrivalToegang', 'mediaKamers', 'meetKamers', 'samenKamers', 'samenRtfKamers'],
  'van een groep of van twee: wat er zonder hem mee moet gebeuren vraagt een besluit': ['beraad', 'genootschap', 'ondernemingen', 'reisDeelbeleid', 'reisGezelschap', 'reisTijdlijn',
    'reisUitnodigingen', 'rtmailTeams', 'rugdekkingen', 'verbonden', 'vertegenwoordigingen', 'wbwGroepen'],
  'de gedeelde wereld van Magnaat, waar een ander in verder speelt': ['magnaatOordelen', 'magnaatSteden', 'magnaatTrainingslobbies', 'magnaatWereld']
};

test('18. komt er in de broncode een lade op de sleutel van een lid bij, dan wist iemand hem of staat er waarom niet', () => {
  const bronnen = leesBronnen(S), redenen = Object.values(MET_REDEN).flat();
  // gewist is wat de code van de vergeetlaag bij naam noemt (de lijst van de doorgang wist niets); een bewaartermijn telt ook
  const deLaag = Object.entries(bronnen).filter(([p]) => /kern[\\/]vergeten(\.js|[\\/](?!doorgang))/.test(p)).map(([, t]) => zonderCommentaar(t)).join('\n');
  const termijn = new Set(require(path.join(S, 'bewaartermijnen')).BELEID.map((rij) => rij.tak));
  const bekend = (naam) => termijn.has(naam) || new RegExp('\\b' + naam + '\\b').test(deLaag);
  const open = (bron) => [...ledenladen(bron).keys()].filter((naam) => !bekend(naam) && !redenen.includes(naam)).sort();

  const gevonden = ledenladen(bronnen);
  assert.ok(gevonden.size > 120, 'de regel ziet de laden nog: ' + gevonden.size);
  for (const naam of ['medicatie', 'gemoed', 'noodkaarten', 'gedachten', 'doelen', 'gewoonten', 'mallLijsten', 'woningOnderhoud']) assert.ok(gevonden.has(naam), naam);
  assert.deepEqual(open(bronnen), [], 'wis deze laden (server/kern/vergeten/eigen.js of eigenladen.js), of zet ze met de reden op de lijst hierboven');

  // een nieuwe functie die iets onder de sleutel van een lid bewaart, valt op: in elk van de vormen
  const nieuw = {
    kaart: "const eigen = maak({ db, bezit: { dagboek: 'kaart' } });\nfunction schrijf(key, tekst) { eigen.bak('dagboek')[key] = tekst; }",
    lijst: "const e = maak({ bezit: { dagboek: 'lijst' } });\nconst mijn = (mij) => e.kijk('dagboek').filter((r) => r.van === mij);",
    los: "app.post('/x', auth, (req, res) => { db.data.dagboek[req.session.key] = 1; });",
    rij: "const mijn = (wie) => 0;\nfunction van(key) { return (db.data.dagboek || []).filter((r) => r && r.van === key); }",
    rijVanSessie: "app.post('/x', auth, (req, res) => { res.json(db.data.dagboek.find((x) => x.id === 1 && x.key === req.session.key)); });"
  };
  for (const [vorm, bron] of Object.entries(nieuw)) assert.deepEqual(open({ ...bronnen, [path.join(S, 'kern', 'dagboek.js')]: bron }), ['dagboek'], vorm);
  assert.deepEqual(open({ x: "/* db.data.dagboek[key] */ // bezit: { dagboek: 'kaart' }\nfunction f(key) {}" }), [], 'commentaar telt niet');

  // en de lijst blijft eerlijk: wat er niet meer is of nu gewist wordt, hoort er niet op
  assert.deepEqual(redenen.filter((naam) => !gevonden.has(naam) || bekend(naam)), [], 'haal deze regels weg');
  assert.equal(new Set(redenen).size, redenen.length, 'elke lade staat er een keer');
});

/* WERK OS. Haar lidmaatschap droeg haar sleutel, haar codenaam en haar echte naam naast elkaar,
   ook in een werkruimte waar zij alleen op de wachtlijst stond. */
test('18b. in een werkruimte gaat haar account eraf en de deur dicht; haar werk en de anderen blijven staan', () => {
  const lid = (id, key, naam, extra) => ({ id, naam: id === 'b' ? 'Bram' : 'Wilma Bakker', status: 'actief', rollen: [{ id: 'projectleider' }], rtgKey: key, rtgCodenaam: naam, gekoppeldAt: 't', toegelatenAt: 't', ...extra });
  const start = {
    W1: { code: 'W1', taken: { t1: { wie: 'Wilma Bakker' } }, journaal: [],
      leden: { a: lid('a', W, NW, { sessies: [{ hash: 'x' }], sessieEpoch: 2 }), b: lid('b', B, NB, { sessies: [{ hash: 'y' }] }), stuk: null } },
    W2: { code: 'W2', leden: { a: lid('a', W, NW, { status: 'wacht', rollen: [], toegelatenAt: undefined }), c: lid('c', W, NW, { status: 'afgewezen', rollen: [], toegelatenAt: undefined }) } },
    W3: { code: 'W3', leden: { a: lid('a', W, NW, { status: 'uit dienst', uitReden: 'Andere baan', uitAt: '2026-01-02', laatsteDag: '2026-01-31' }) } },
    stuk: null, leeg: {} };
  const { db, wis } = laag({ werkruimtes: kopie(start) });
  wis();
  const { W1, W2, W3 } = db.data.werkruimtes, a = W1.leden.a;
  assert.deepEqual([a.rtgKey, a.rtgCodenaam, a.gekoppeldAt, a.sessies, a.sessieEpoch, a.status], [null, null, null, [], 3, 'uit dienst'], 'geen account, geen open sessie, geen toegang');
  assert.ok(a.uitReden && a.uitAt && a.laatsteDag, 'en er staat waarom en wanneer');
  assert.equal(a.naam, 'Wilma Bakker', 'het dossier van de organisatie blijft leesbaar');
  assert.deepEqual(W1.taken, start.W1.taken);
  assert.deepEqual(W1.leden.b, kopie(start.W1.leden.b), 'user-70 merkt er niets van');
  assert.deepEqual(W1.journaal.map((r) => [r.wie, r.wat, r.waarover]), [['RTG', 'lid-account-weg', 'a']]);
  assert.deepEqual(W2.leden, {}, 'wie nooit is toegelaten, laat er niets achter');
  assert.deepEqual([W3.leden.a.uitReden, W3.leden.a.uitAt, W3.leden.a.laatsteDag, W3.leden.a.rtgKey, W3.leden.a.rtgCodenaam], ['Andere baan', '2026-01-02', '2026-01-31', null, null], 'wie al weg was houdt zijn eigen reden');
  assert.equal(new RegExp(W + '(?!\\d)|' + NW + '(?! 1A2B)').test(JSON.stringify(db.data.werkruimtes)), false);

  const na = kopie(db.data.werkruimtes);
  wis();
  assert.deepEqual(db.data.werkruimtes, na, 'een tweede keer vindt niets meer, en er komt geen tweede regel in het journaal');
});

/* Een naam die niet op de lijst staat gooit de hele wissing om (500, niets weg), en dat zie je
   pas als een lid erom vraagt. Hier staat het er al voor iemand het merkt. */
test('19. de doorgang kent precies de collecties die een vergeetfunctie bij naam vraagt', () => {
  const gevraagd = new Set();
  for (const [p, bron] of Object.entries(leesBronnen(S))) {
    const t = zonderCommentaar(bron);
    if (!/require\('[^']*\/doorgang'\)/.test(t)) continue;
    // `tak('x')`, `doorgang(db)('x')`, een functie van dat bestand die de naam doorgeeft, en een lijst die hij afloopt
    const namen = ['tak', 'doorgang\\(db\\)', ...[...t.matchAll(/const (\w+) = \((\w+)\) =>[^;]*\btak\((\w+)\)/g)].filter((m) => m[2] === m[3]).map((m) => m[1])];
    const keer = [...t.matchAll(new RegExp('\\b(?:' + namen.join('|') + ")\\('(\\w+)'\\)", 'g'))].map((m) => m[1]);
    for (const [, , lijst] of t.matchAll(/for \(const (\w+) of ([A-Z_]+)\) [^;]*\btak\(\1\)/g)) {
      keer.push(...[...new RegExp('const ' + lijst + ' = \\[([^\\]]*)\\]').exec(t)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]));
    }
    assert.ok(keer.length, p + ' vraagt de doorgang nergens iets');
    keer.forEach((naam) => gevraagd.add(naam));
  }
  assert.deepEqual([...require(path.join(S, 'kern', 'vergeten', 'doorgang')).COLLECTIES].sort(), [...gevraagd].sort());
});
