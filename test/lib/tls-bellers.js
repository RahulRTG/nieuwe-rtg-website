'use strict';
/* Elke plek waar de server zelf TLS spreekt, als een functie die ECHT belt, elk
   met een eigen hostnaam: zo is te zien wie er wat meldt. EXTERN belt een derde
   partij, INTERN een machine van onszelf. Draait in het kindproces van ./tls-kind.js.
   Of hier niemand ontbreekt, controleert ../tls-inventaris.test.js. */
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const S = '../../server/';
// drie bellers kiezen hun host niet zelf: een vast adres, of alleen het eigen netwerk
const HOST = { handelsbron: 'www.kvk.nl', kvk: 'api.kvk.nl', spraak: 'spraak.local', opname: 'opname.local' };
const naam = kort => HOST[kort] || kort + '.bel.example';
/* De SSO-ophaler weigert een naam die naar binnen wijst. De doos staat op deze machine, dus noemt
   deze opstelling die twee hosts, net als een instelling met een provider op haar eigen netwerk. */
process.env.RTG_SSO_INTERN_HOSTS = [naam('idp'), naam('idptoken')].join(',');
const web = (kort, p) => 'https://' + naam(kort) + ':' + p.web + '/';

/* Voor wie alleen een uitslag teruggeeft: een mislukking is hier een fout. */
const lukt = async (belofte, goed) => { const r = await belofte; if (!goed(r)) throw new Error(JSON.stringify(r)); };
const kern = extra => ({ db: { data: {} }, save() {}, LANDEN: {}, peiljaar: 2026, ...extra });
const spraak = (kort, p) => ({ env: { LOCAL_AI_URL: 'https://' + naam(kort) + ':' + p.web, LOCAL_AI_LAN_TOESTAAN: '1', LOCAL_AI_MODEL_SPRAAK: 'klein' } });

const EXTERN = {
  http: { bestand: 'server/lib/http.js', bel: p => require(S + 'lib/http').vraag({ url: web('http', p), maxRetries: 0 }) },
  zonderagent: { bestand: 'server/lib/http.js', bel: p => require(S + 'lib/http').vraag({ url: web('zonderagent', p), maxRetries: 0, agent: false }) },
  stroom: { bestand: 'server/lib/http-stroom.js', bel: p => require(S + 'lib/http-stroom').stroom({ url: web('stroom', p), json: {}, timeout: 4000 }, () => {}) },
  haal: { bestand: 'server/lib/haal.js', bel: p => require(S + 'lib/haal').extern(web('haal', p)) },
  idp: { bestand: 'server/sso/haal.js', bel: p => require(S + 'sso/haal').haalJson(web('idp', p)) },
  idptoken: { bestand: 'server/sso/haal.js', bel: p => require(S + 'sso/haal').postForm(web('idptoken', p), { a: 'b' }) },
  push: { bestand: 'server/webpush.js', bel: p => {
    const push = require(S + 'webpush'), k = push.generateVAPIDKeys();
    return push.sendNotification({ endpoint: web('push', p) }, null, { vapid: { subject: 'mailto:toets@bel.example', ...k } });
  } },
  s3: { bestand: 'server/media/s3.js', bel: p => require(S + 'media/s3').maakS3Backend({ endpoint: web('s3', p), bucket: 'b',
    region: 'eu', key: 'k', secret: 's', prefix: '' }).put('foto', Buffer.from('x')) },
  melder: { bestand: 'server/storingen/bezorg.js', bel: async p => {
    const r = await require(S + 'storingen/bezorg').bezorg({ url: web('melder', p), payload: Buffer.from('{}'), timeout: 4000, id: 'x' });
    if (!r.ok) throw new Error(r.reden);
  } },
  school: { bestand: 'server/school/webhook.js', bel: async p => {
    const { bezorg } = require(S + 'school/webhook')({ router: { post() {} }, crypto, nu: () => 1, poort() {}, save() {} });
    const r = await bezorg({ code: 'S' }, { id: 'w', url: web('school', p), geheim: 'g', status: 'aan' }, 'x');
    if (!r.ok) throw new Error(r.fout);
  } },
  redis: { bestand: 'server/redis.js', bel: async p => {
    const r = require(S + 'redis').createClient({ url: 'rediss://' + naam('redis') + ':' + p.redis });
    r.on('error', () => {});
    try { await r.connect(); } finally { r.quit().catch(() => {}); }
  } },
  turn: { bestand: 'server/kern/rtc/turnclient.js', bel: async p => {
    const k = await require(S + 'kern/rtc/turnclient').verbind({ transport: 'tls', host: naam('turn'), poort: p.redis, timeoutMs: 4000 });
    k.sluit();
  } },
  fiscaal: { bestand: 'server/kern/fiscaal/regelwacht.js', bel: p => {
    process.env.FISCAAL_BRON_URL = web('fiscaal', p);
    return lukt(require(S + 'kern/fiscaal/regelwacht')(kern()).regelwacht.check(), r => r.ok);
  } },
  spiegel: { bestand: 'server/kern/fiscaal/bronnen/index.js', bel: p => {
    process.env.FISCAAL_BRON_SPIEGEL = web('spiegel', p);
    return lukt(require(S + 'kern/fiscaal/bronnen').maakBronnen(kern()).bronnen.haal('spiegel'), r => r.ok);
  } },
  rechtsvorm: { bestand: 'server/kern/onderneming/rechtsvormwacht.js', bel: p => {
    process.env.RECHTSVORM_BRON_URL = web('rechtsvorm', p);
    return lukt(require(S + 'kern/onderneming/rechtsvormwacht')(kern()).rechtsvormwacht.check(), r => r.ok);
  } },
  handelsbron: { bestand: 'server/kern/handelsregelwacht.js', bel: () => lukt(require(S + 'kern/handelsregelwacht')(kern()).check('kvk'), r => r.ok) },
  loonbron: { bestand: 'server/kern/payroll/bijwerken.js', bel: p => require(S + 'kern/payroll/bijwerken').urlBron({ url: web('loonbron', p) }).haal() },
  kvk: { bestand: 'server/kern/kvkvoorcontrole.js', bel: () => lukt(require(S + 'kern/kvkvoorcontrole').voorcontrole({ apiKey: 'k', kvkNummer: '12345678', company: 'x' }), r => r.status === 'gevonden') },
  spraak: { bestand: 'server/kern/spraaktekst.js', bel: p => lukt(require(S + 'kern/spraaktekst').transcribeer(Buffer.from('geluid'), spraak('spraak', p)), r => r.ok) },
  opname: { bestand: 'server/kern/spraaktekst-opname.js', bel: p => lukt(require(S + 'kern/spraaktekst').transcribeerOpname(Buffer.from('geluid'), spraak('opname', p)), r => r.ok) },
  sonde: { bestand: 'server/kern/command/sonde.js', bel: p => lukt(require(S + 'kern/command/sonde').maakSonde({ save() {}, vak: () => (p.vak = p.vak || {}),
    reizen: [{ id: 'x', pad: '' }] }).draai({ basis: web('sonde', p) }), r => r.gelukt === 1) },
  smtps: { bestand: 'server/smtp.js', bel: p => mail('smtps://' + naam('smtps') + ':' + p.smtps) },
  starttls: { bestand: 'server/smtp.js', bel: p => mail('smtp://' + naam('starttls') + ':' + p.smtp) },
  mx: { bestand: 'server/smtp-direct-gesprek.js', bel: async p => {
    const r = await require(S + 'smtp-direct-gesprek').bijServer(naam('mx'), p.smtp, { van: 'a@bel.example', naar: 'b@bel.example', bericht: 'Subject: x\r\n\r\nx', naam: 'ik' });
    if (r.soort !== 'bezorgd') throw new Error(r.waarom);
    return r;
  } },
  // gereedschap: dit belt vanaf een werkplek of een runner, vaak met een sleutel in de kop
  evidence: { bestand: 'scripts/evidence-base.js', bel: p => require('../../scripts/evidence-base').vraag(web('evidence', p), 't') },
  wetwacht: { bestand: 'scripts/wetwacht.js', bel: p => lukt(require('../../scripts/wetwacht').meet([{ code: 'x', bron: web('wetwacht', p) }]), r => r.x.afdruk) },
  vrijgave: { bestand: 'scripts/vrijgave-stand.js', bel: p => { process.env.RTG_VRIJGAVE_URL = web('vrijgave', p); return require('../../scripts/vrijgave-stand').haal(); } },
  baseline: { bestand: 'scripts/lib/vrijgave-baseline.js', bel: p => require('../../scripts/lib/vrijgave-baseline').haalOverzicht({ url: web('baseline', p), token: 't' }) }
};
function mail(url) {
  return require(S + 'smtp').createTransport(url, { timeout: 4000 }).sendMail({ from: 'a@bel.example', to: 'b@bel.example', subject: 'x', text: 'x' });
}

const motor = (kort, p) => Object.assign(process.env, { RTG_MOTOR_REKEN_URL: web(kort, p), RTG_MOTOR_SHADOW: web(kort, p), RTG_MAGNAAT_RUST: 'motor' });
const INTERN = {
  anker: { bestand: 'server/lib/ankerpost.js', bel: p => lukt(require(S + 'lib/ankerpost').maakAnkerpost({ ankerdienst: { blok: () => ({ zegel: 'z' }) },
    omgeving: { RTG_ANKERPOST_URL: web('anker', p) } }).post(), r => r.ok) },
  sink: { bestand: 'server/kern/auditboek/ankersink.js', bel: p => require(S + 'kern/auditboek/ankersink').httpSink(web('sink', p), { token: 't' }).append({ ankerNr: 1 }) },
  schaduw: { bestand: 'server/kern/pay/schaduw.js', bel: p => { motor('schaduw', p); return lukt(require(S + 'kern/pay/schaduw')().stand(0), r => !r.fout); } },
  geldmotor: { bestand: 'server/kern/motorzekering.js', bel: p => lukt(require(S + 'kern/motorzekering')({ url: web('geldmotor', p),
    koppen: () => ({}), timeoutMs: 4000 }).verstuur('x', {}), r => r.http === 200) },
  rekenmotor: { bestand: 'server/kern/magnaat-motorklant.js', bel: p => { motor('rekenmotor', p); return require(S + 'kern/magnaat-motorklant')().markt({}); } },
  doos: { bestand: 'server/kern/zaakdoos/cloudlijn.js', bel: async p => {
    const doos = maakDoos({ RTG_DOOS_CLOUD: web('doos', p) });
    await doos.tik();
    const s = doos.status();
    if (s.modus !== 'cloud') throw new Error(s.lijnGeweigerd || 'lokaal zonder reden');
  } }
};
/* Een echte doos op een eigen datamap; hij leest zijn instellingen bij het maken.
   Alleen zijn eigen klok staat stil: de toets geeft de tikken. */
let mappen = null;
function maakDoos(env) {
  if (!mappen) { mappen = []; process.on('exit', () => mappen.forEach(m => { try { fs.rmSync(m, { recursive: true, force: true }); } catch (e) {} })); }
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-doos-'));
  mappen.push(dataDir);
  Object.assign(process.env, env);
  const { setTimeout, setInterval } = globalThis;
  globalThis.setTimeout = globalThis.setInterval = () => ({ unref() {} });
  try { return require(S + 'kern/zaakdoos')({ db: { data: {} }, save() {}, dataDir }).doos; }
  finally { Object.assign(globalThis, { setTimeout, setInterval }); }
}

async function belAlle(poorten, lijst = EXTERN) {
  const echt = net.Socket.prototype.connect;       // een vast adres staat op poort 443
  net.Socket.prototype.connect = function (o, ...rest) {
    const doel = Array.isArray(o) ? o[0] : o;
    if (doel && Number(doel.port) === 443) doel.port = poorten.web;
    return echt.call(this, o, ...rest);
  };
  const uit = {};
  await Promise.all(Object.entries(lijst).map(async ([k, b]) => {
    try { const r = await b.bel(poorten); uit[k] = { ok: true, tls: r && r.tls }; }
    catch (e) { uit[k] = { ok: false, code: e.code || '', tekst: String(e.message) }; }
  }));
  return uit;
}

module.exports = { EXTERN, INTERN, naam, belAlle, maakDoos };
