/* EEN FETCH DIE HET TLS-BELEID KENT.

   De ingebouwde fetch neemt geen TLS-opties aan: hij belt met de standaard van
   Node en zegt niet wat er is afgesproken. Deze drie nemen dezelfde argumenten en
   geven dezelfde Response terug, maar bellen met een profiel uit ./tls-beleid.js:

     intern     beide kanten zijn van RTG. Kan de overkant geen hybride groep, dan
                komt er geen verbinding (code RTG_TLS_GEEN_HYBRIDE). Over http alleen
                naar deze machine zelf, tenzij de beheerder dat zelf heeft gezegd
                (`plat: true`, voor RTG_ANKERPOST_ONVEILIG).
     eigenNet   als intern, voor wat naast ons staat (de motor in compose, een
                buurdoos): over http mag, maar nooit naar een openbaar adres.
     extern     een derde partij: hybride voorop, klassiek mag en wordt gemeld.

   Over http valt er geen TLS af te spreken; dat blijft de ingebouwde fetch.

   WAT ANDERS IS DAN BIJ FETCH, met opzet. `intern` volgt geen omleiding: onze
   eigen kant stuurt niet door, en een sleutelkop hoort niet bij wie dat wel doet.
   `extern` volgt er hoogstens vijf, alleen voor GET en HEAD, nooit van https naar
   http, en naar een ander adres gaan de koppen van de aanroeper niet mee.

   ./http.js blijft de client voor de providers: die herhaalt en buffert. Deze
   herhaalt niets en laat het antwoord stromen. */
'use strict';
const https = require('https');
const zlib = require('zlib');
const { Readable, pipeline, addAbortSignal } = require('stream');
const beleid = require('./tls-beleid');
const { isLoopback } = require('./luisteradres');
const { adresSoort } = require('../config/adressoort');

/* Een stille verbinding gaat hier na vier tellen weg: eerder dan een server hem
   sluit (Node doet dat na vijf). Anders botst een schrijvend verzoek op een lijn
   die net dichtging, en dat verzoek mogen wij niet zelf herhalen. */
const agent = new https.Agent({ keepAlive: true, timeout: 4000 });
const GEDULD_MS = 300000;      // zonder eigen signaal: net zo lang als fetch wacht
const MAX_OMLEIDINGEN = 5;
const OMLEIDING = [301, 302, 303, 307, 308];
const ZONDER_LIJF = [204, 205, 304];
const UITPAKKEN = { br: zlib.createBrotliDecompress, gzip: zlib.createGunzip, deflate: zlib.createInflate };
const ALGEMENE_KOPPEN = ['accept', 'accept-encoding', 'accept-language', 'user-agent'];

const naamVan = u => u.hostname.replace(/^\[|\]$/g, '');
/* Mag een eigen lijn in platte tekst? Naar deze machine zelf; met `eigenNet` ook naar
   wat naast ons staat. De startkeuring (config/tls.js) leest dezelfde regel. */
const magPlat = (host, eigenNet) => isLoopback(host) || (!!eigenNet && adresSoort(host) !== 'openbaar');
const fout = (code, tekst, cause) => Object.assign(new Error(tekst, cause && { cause }), { code });

function bel(profiel, u, method, koppen, lijf, signal) {
  const naam = naamVan(u);
  const tls = profiel === 'intern' ? beleid.intern(naam) : beleid.extern();
  return new Promise((klaar, mis) => {
    const req = https.request(u, { ...tls, agent, method, headers: Object.fromEntries(koppen), signal }, res => {
      res.on('error', () => {});     // wie het lijf leest, krijgt de fout daar
      beleid.meldKlassiek(naam, res.socket);
      klaar(res);
    });
    req.on('error', e => {
      if (signal.aborted) return mis(signal.reason);
      if (profiel === 'intern' && beleid.weigertHybride(e)) return mis(fout('RTG_TLS_GEEN_HYBRIDE', u.host +
        ' spreekt geen TLS 1.3 met een hybride groep, en een eigen lijn mag niet stil terugvallen (zie RTG_TLS_INTERN_VOORKEUR).', e));
      mis(e.message ? e : fout(e.code, 'geen verbinding met ' + u.host + ' (' + e.code + ')', e));
    });
    req.end(lijf);
  });
}

/* Een echte Response, uitgepakt zoals fetch dat doet: wie hem leest, hoeft niet
   te weten hoe hij is verstuurd. De kop gaat dan mee weg. */
function antwoord(res, method, signal) {
  const headers = new Headers();
  for (let i = 0; i < res.rawHeaders.length; i += 2) headers.append(res.rawHeaders[i], res.rawHeaders[i + 1]);
  const kop = { status: res.statusCode, headers };
  if (method === 'HEAD' || ZONDER_LIJF.includes(res.statusCode)) { res.resume(); return new Response(null, kop); }
  const uitpakken = UITPAKKEN[String(headers.get('content-encoding')).toLowerCase()];
  let stroom = res;
  if (uitpakken && headers.get('content-length') !== '0') {
    stroom = pipeline(res, uitpakken(), () => {});
    headers.delete('content-encoding'); headers.delete('content-length');
  }
  return new Response(Readable.toWeb(addAbortSignal(signal, stroom)), kop);
}

async function haal(profiel, adres, opties = {}) {
  let u = new URL(adres);
  const redirect = profiel === 'intern' ? 'manual' : opties.redirect || 'follow';
  if (u.protocol === 'http:') {
    if (profiel === 'intern' && opties.plat !== true && !magPlat(u.hostname))
      throw fout('RTG_TLS_ONVERSLEUTELD', u.host + ' staat als http ingesteld; een eigen lijn over een netwerk gaat alleen over https.');
    return fetch(adres, { ...opties, redirect });
  }
  if (u.protocol !== 'https:') throw fout('RTG_TLS_ONVERSLEUTELD', 'alleen http en https, niet ' + u.protocol);

  const method = String(opties.method || 'GET').toUpperCase();
  const signal = opties.signal || AbortSignal.timeout(GEDULD_MS);
  let koppen = new Headers(opties.headers), lijf;
  if (opties.body != null) {           // tekst, bytes of een formulier: de regels van fetch
    const b = new Response(opties.body), soort = b.headers.get('content-type');
    if (soort && !koppen.has('content-type')) koppen.set('content-type', soort);
    lijf = Buffer.from(await b.arrayBuffer());
    koppen.set('content-length', String(lijf.length));
  }
  for (const [k, v] of [['accept', '*/*'], ['user-agent', 'node']]) if (!koppen.has(k)) koppen.set(k, v);
  // wij pakken uit, dus wij zeggen wat wij kunnen uitpakken; een deel van een bestand komt kaal
  koppen.set('accept-encoding', koppen.has('range') ? 'identity' : Object.keys(UITPAKKEN).join(', '));

  for (let stap = 0; ; stap++) {
    const res = await bel(profiel, u, method, koppen, lijf, signal);
    const naar = redirect !== 'manual' && OMLEIDING.includes(res.statusCode) && res.headers.location;
    if (!naar || (redirect === 'follow' && !['GET', 'HEAD'].includes(method))) return antwoord(res, method, signal);
    res.resume();
    const doel = new URL(naar, u);
    if (redirect === 'error') throw fout('RTG_OMLEIDING', u.host + ' stuurt door, en dat is hier niet toegestaan.');
    if (doel.protocol !== 'https:') throw fout('RTG_OMLEIDING', u.host + ' stuurt door naar een onversleuteld adres.');
    if (stap >= MAX_OMLEIDINGEN) throw fout('RTG_OMLEIDING', u.host + ' blijft doorsturen.');
    if (doel.origin !== u.origin) koppen = new Headers([...koppen].filter(([k]) => ALGEMENE_KOPPEN.includes(k)));
    u = doel;
  }
}

module.exports = {
  intern: (adres, opties) => haal('intern', adres, opties),
  eigenNet: (adres, opties) => haal('intern', adres, { ...opties, plat: magPlat(new URL(adres).hostname, true) }),
  extern: (adres, opties) => haal('extern', adres, opties),
  magPlat
};
