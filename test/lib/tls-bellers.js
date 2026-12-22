'use strict';
/* Elke plek waar de server zelf TLS naar buiten spreekt, als een functie die ECHT
   belt, elk met een eigen hostnaam: zo is te zien wie er wat meldt. Draait in het
   kindproces van ./tls-kind.js. */
const crypto = require('node:crypto');
const S = '../../server/';
const naam = kort => kort + '.bel.example';
const web = (kort, p) => 'https://' + naam(kort) + ':' + p.web + '/';

const EXTERN = {
  http: { bestand: 'server/lib/http.js', bel: p => require(S + 'lib/http').vraag({ url: web('http', p), maxRetries: 0 }) },
  zonderagent: { bestand: 'server/lib/http.js', bel: p => require(S + 'lib/http').vraag({ url: web('zonderagent', p), maxRetries: 0, agent: false }) },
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
  smtps: { bestand: 'server/smtp.js', bel: p => mail('smtps://' + naam('smtps') + ':' + p.smtps) },
  starttls: { bestand: 'server/smtp.js', bel: p => mail('smtp://' + naam('starttls') + ':' + p.smtp) },
  mx: { bestand: 'server/smtp-direct-gesprek.js', bel: async p => {
    const r = await require(S + 'smtp-direct-gesprek').bijServer(naam('mx'), p.smtp, { van: 'a@bel.example', naar: 'b@bel.example', bericht: 'Subject: x\r\n\r\nx', naam: 'ik' });
    if (r.soort !== 'bezorgd') throw new Error(r.waarom);
    return r;
  } }
};
function mail(url) {
  return require(S + 'smtp').createTransport(url, { timeout: 4000 }).sendMail({ from: 'a@bel.example', to: 'b@bel.example', subject: 'x', text: 'x' });
}

async function belAlle(poorten) {
  const uit = {};
  await Promise.all(Object.entries(EXTERN).map(async ([k, b]) => {
    try { const r = await b.bel(poorten); uit[k] = { ok: true, tls: r && r.tls }; }
    catch (e) { uit[k] = { ok: false, code: e.code || '', tekst: String(e.message) }; }
  }));
  return uit;
}

module.exports = { EXTERN, naam, belAlle };
