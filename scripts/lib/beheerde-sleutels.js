'use strict';
/* Startup-adapter voor bestaande RTG-sleutels. Transit bewaart de omsluitende
   sleutels afzonderlijk; de app bewaart alleen de envelop en krijgt decryptrecht.
   Geen sleutels genereren, geen plaintext terugval, geen tweede sleutelring. */
const fs = require('node:fs');
const https = require('node:https');
const tlsBeleid = require('../../server/lib/tls-beleid');
const VELDEN = Object.freeze({ RTG_VAULT_KEY: 'rtg-identiteit', RTG_VAULT_RING: 'rtg-identiteit',
  RTG_ENC_KEY: 'rtg-opslag', RTG_ENC_RING: 'rtg-opslag', RTG_SECRET_KEY: 'rtg-sessies',
  RTG_FOUNDATION_KEY: 'rtg-foundation', RTG_LIFESTYLE_KEY: 'rtg-lifestyle', RTG_CARE_INTAKE_KEY: 'rtg-care-intake' });
const fout = () => Object.assign(new Error('De beheerde sleutelvoorziening is niet veilig beschikbaar.'), { code: 'RTG_SLEUTELVOORZIENING' });

function leesBesloten(pad) {
  let fd;
  try {
    fd = fs.openSync(pad, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    const st = fs.fstatSync(fd);
    if (!st.isFile() || (st.mode & 0o077) || st.size > 65536) throw fout();
    return fs.readFileSync(fd, 'utf8');
  } catch (_) { throw fout(); }
  finally { if (fd !== undefined) fs.closeSync(fd); }
}
function inrichting(env) {
  let u;
  try { u = new URL(env.RTG_OPENBAO_URL); } catch (_) { throw fout(); }
  if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || u.pathname !== '/') throw fout();
  const omgeving = env.RTG_KEY_CONTEXT;
  if (typeof omgeving !== 'string' || !/^[a-z0-9][a-z0-9-]{2,63}$/.test(omgeving)) throw fout();
  const token = leesBesloten(env.RTG_OPENBAO_TOKEN_FILE).trim();
  if (!token || /\s/.test(token)) throw fout();
  const ca = env.RTG_OPENBAO_CA_FILE ? fs.readFileSync(env.RTG_OPENBAO_CA_FILE) : undefined;
  return { u, omgeving, token, ca, tls: tlsBeleid.intern(u.hostname, env) };
}
function verzoek(cfg, pad, invoer) {
  return new Promise((resolve, reject) => {
    const body = Buffer.from(JSON.stringify(invoer));
    const q = https.request(new URL(pad, cfg.u), { method: 'POST', ca: cfg.ca,
      ...cfg.tls, agent: false,
      headers: { 'X-Vault-Token': cfg.token, 'content-type': 'application/json', 'content-length': body.length } }, r => {
      let omvang = 0; const delen = [];
      r.on('data', d => { omvang += d.length; if (omvang > 65536) q.destroy(fout()); else delen.push(d); });
      r.on('error', () => reject(fout()));
      r.on('end', () => {
        if (r.statusCode !== 200) return reject(fout());
        try { resolve(JSON.parse(Buffer.concat(delen).toString('utf8')).data); }
        catch (_) { reject(fout()); }
      });
    });
    q.setTimeout(10000, () => q.destroy(fout()));
    q.on('error', () => reject(fout()));
    q.end(body);
  });
}
function waardeGeldig(naam, waarde) {
  if (typeof waarde !== 'string' || waarde.length > 16384 || /[\r\n\0]/.test(waarde)) return false;
  if (['RTG_FOUNDATION_KEY', 'RTG_LIFESTYLE_KEY', 'RTG_CARE_INTAKE_KEY'].includes(naam)) return /^[a-fA-F0-9]{64}$/.test(waarde);
  if (naam.endsWith('_RING')) return !waarde || waarde.split(',').every(v =>
    naam === 'RTG_VAULT_RING' ? /^[a-fA-F0-9]{64}$/.test(v) : v.length >= 32 && v.length <= 512);
  return waarde.length >= 32 && waarde.length <= 512;
}
const context = (omgeving, naam) => Buffer.from('rtg-sleutels-v1|' + omgeving + '|' + naam).toString('base64');

async function laad(env = process.env) {
  if (!env.RTG_KEY_PROVIDER) return false;
  if (env.RTG_KEY_PROVIDER !== 'openbao') throw fout();
  // Een vooraf ingevulde plaintext sleutel zou de remote voorziening omzeilen.
  if (Object.keys(VELDEN).some(n => env[n])) throw fout();
  const cfg = inrichting(env);
  let envelop;
  try { envelop = JSON.parse(leesBesloten(env.RTG_KEY_ENVELOPE_FILE)); } catch (_) { throw fout(); }
  if (envelop.version !== 2 || envelop.omgeving !== cfg.omgeving || !envelop.velden ||
      Object.keys(envelop.velden).sort().join() !== Object.keys(VELDEN).sort().join()) throw fout();
  const waarden = {};
  for (const [naam, sleutel] of Object.entries(VELDEN)) {
    const ciphertext = envelop.velden[naam];
    if (typeof ciphertext !== 'string' || !/^vault:v[1-9][0-9]*:[A-Za-z0-9+/=]+$/.test(ciphertext) || ciphertext.length > 32768) throw fout();
    const data = await verzoek(cfg, '/v1/transit/decrypt/' + sleutel,
      { ciphertext, context: context(cfg.omgeving, naam) });
    if (!data || typeof data.plaintext !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(data.plaintext)) throw fout();
    const bytes = Buffer.from(data.plaintext, 'base64');
    try {
      let pakket;
      try { pakket = JSON.parse(bytes.toString('utf8')); } catch (_) { throw fout(); }
      if (!pakket || pakket.version !== 1 || Object.keys(pakket).sort().join() !== 'version,waarde') throw fout();
      const waarde = pakket.waarde;
      if (!waardeGeldig(naam, waarde)) throw fout();
      waarden[naam] = waarde;
    } finally { bytes.fill(0); }
  }
  // Alles of niets: een storing halverwege mag geen gedeeltelijke start opleveren.
  Object.assign(env, waarden);
  return true;
}
module.exports = { laad, VELDEN, context, leesBesloten };
