/* ============================================================================
   EEN PROEFLID MET EEN GEBONDEN TOESTEL -- een echte client, geen uitzondering.

   WAAROM DIT BESTAAT. Sinds A-P1-04 staat het bezitsbewijs standaard op
   `verplicht` (server/kern/identiteit/bezitsstand.js): een zware handeling --
   geld, bank, privacy-export, een passkey -- vraagt een sessie met een eigen
   account die aan een toestelsleutel vastzit, en bij elk verzoek een handtekening
   van die sleutel. De proeven deden die routes met de DEMO-pas uit /api/login:
   geen account, dus geen binding, dus 403 "Deze handeling vraagt een eigen
   RTG-account met een bevestigd toestel". De idempotentieronde van 7 oktober 2026
   zette daardoor 155 bankroutes terug van `beschermd` naar `ongemeten`: de wereld
   kreeg geen rekening meer, en alles erachter mat niets.

   BESLUIT VAN DE EIGENAAR: de poort blijft exact zoals in productie. Geen
   proefstand, geen schaduw, geen vrijstelling -- alleen de proefCLIENT wordt een
   echte client. Dat is de regel uit MAGNAATLAB.md in het klein: een
   proefvoorziening vervangt wat er AAN de poort komt, nooit de poort.

   DEZELFDE WEG ALS DE BROWSER, stap voor stap:
     1. registreren langs /api/auth/register (een eigen account, RTG Pass);
     2. een uitdaging halen (/api/mijn/toestel/uitdaging) en die ondertekenen met
        een ECDSA P-256-sleutel die met `extractable: false` is gemaakt -- zoals
        public/shared/toestelsleutel.js `sleutel()` en `bewijs()` doen;
     3. binden langs /api/mijn/toestel/bind, en eisen dat de binding IN DEZE
        SESSIE staat (`inSessie: true`): anders is er geen sleutelbinding en
        weigert de poort alsnog;
     4. bij elk ZWAAR verzoek de kop `RTG-Bezitsbewijs` meesturen, opgebouwd als
        `bewijsVoor()` in de browser: base64url(JSON {jti, tijd, methode, pad})
        + '.' + base64url(handtekening over die kop).

   WELKE PADEN ZWAAR ZIJN BESLIST DE SERVER, niet dit bestand: `zwaarPad` komt
   uit server/kern/identiteit/bezitsbewijs.js zelf. De browser draagt een kopie
   (en daar staat een toets op); een proef die een eigen kopie maakt, is een
   derde lijst die stil uit de pas loopt.

   WAT HIER NIET STAAT: een weg om de poort om te zetten. Lukt een stap niet, dan
   geeft de bouwer `{ klaar: null, reden }` en meet de proef zoals hij deed --
   eerlijk ongemeten, met de reden erbij.
   ========================================================================== */
'use strict';

const { webcrypto, randomBytes } = require('crypto');
const { zwaarPad } = require('../../server/kern/identiteit/bezitsbewijs');

const KOP = 'RTG-Bezitsbewijs';
const WACHTWOORD = 'geheim12345';   // van elk proeflid hieronder, in een wegwerpdatabase
const b64 = (buf) => Buffer.from(buf).toString('base64url');
const tok = (r) => (r && r.data && r.data.token) || null;

/* Een kop ondertekenen zoals bewijsVoor() in public/shared/toestelsleutel.js:
   achttien willekeurige bytes als jti, de tijd van NU (de server gunt 90 s
   speling), de methode in hoofdletters en het pad zonder zoekdeel. */
async function bewijsVoor(privateKey, methode, pad) {
  const lading = { jti: b64(randomBytes(18)), tijd: Date.now(),
    methode: String(methode || 'POST').toUpperCase(), pad: String(pad || '').split('?')[0] };
  const kop = b64(JSON.stringify(lading));
  const sig = await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, Buffer.from(kop, 'utf8'));
  return kop + '.' + b64(sig);
}

/* EEN BESTAANDE ACCOUNTSESSIE aan een nieuw toestel binden. Geeft het toestel
   terug, of `{ klaar: null, reden }`. De private sleutel verlaat deze functie
   nooit: wat eruit komt kan alleen TEKENEN. */
async function bindToestel({ post, token, naam }) {
  if (!token) return { klaar: null, reden: 'geen sessie om te binden' };
  const paar = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  const volledig = await webcrypto.subtle.exportKey('jwk', paar.publicKey);
  const jwk = { kty: volledig.kty, crv: volledig.crv, x: volledig.x, y: volledig.y };
  const u = await post('/api/mijn/toestel/uitdaging', {}, token);
  const nonce = u && u.data && u.data.nonce;
  if (!nonce) return { klaar: null, reden: 'geen uitdaging (' + (u && u.status) + ': ' + ((u && u.data && u.data.error) || '') + ')' };
  const handtekening = b64(await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, paar.privateKey, Buffer.from(String(nonce), 'utf8')));
  const b = await post('/api/mijn/toestel/bind', { jwk, handtekening, naam: naam || 'Proeftoestel' }, token);
  if (!b || b.status !== 200) return { klaar: null, reden: 'binden lukte niet (' + (b && b.status) + ': ' + ((b && b.data && b.data.error) || '') + ')' };
  /* Een toestel dat wel bekend is maar niet aan DEZE sessie vastzit, levert
     geen sleutelbinding op -- en dan weigert de poort elke zware handeling. */
  if (!b.data || b.data.inSessie !== true) return { klaar: null, reden: 'het toestel is bevestigd maar niet aan deze sessie gebonden' };
  const teken = (methode, pad) => bewijsVoor(paar.privateKey, methode, pad);
  return { klaar: { token, toestelId: b.data.toestelId, teken }, reden: null };
}

/* EEN VERS PROEFLID: registreren als iedereen, binden, en -- met `basis` --
   het paspoort laten keuren.

   DE KEURING HOORT BIJ "ECHTE CLIENT", en dat bleek pas in de volle ronde van
   11 oktober 2026. De bank werkte met het gebonden toestel, maar RTG Pay gaf
   op stuur, oplaad, tegoed/koop, tik en verzoek/betaal een 403: "RTG Pay vraagt
   eenmalig je paspoort" (kyc). De demo-pas had die vraag nooit gekregen; een
   eigen account krijgt hem terecht. De keuring loopt langs de echte weg --
   upload, selfie, en een kantoormens op naam die goedkeurt (`keurLidGoed` uit
   test/helper.js, dezelfde die ./gratisaccount.js gebruikt). Er wordt geen
   `verified`-veld in een database gezet.

   Mislukt de keuring, dan blijft het proeflid bruikbaar voor wat geen paspoort
   vraagt, en zegt `gekeurd: false` met de reden waarom de rest ongemeten blijft. */
async function maakProeflid({ post, naam, basis, betaaldeTestDatamap }) {
  const email = 'proeflid-toestel-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '@voorbeeld.test';
  /* Met een telefoonnummer, zoals het aanmeldscherm het vraagt: zonder geeft elke
     bestelling, rit en afspraak terecht 428 ("hiervoor heb ik nog je telefoonnummer nodig"). */
  const phone = '06' + String(10000000 + randomBytes(4).readUInt32BE(0) % 90000000);
  const reg = await post('/api/auth/register', { name: naam || 'Proeflid Toestel', email, phone,
    password: WACHTWOORD, geboortedatum: '1988-04-04', tier: 'rtg', pasApp: 'rtg' });
  const token = tok(reg);
  if (!token) return { klaar: null, reden: 'registreren lukte niet (' + (reg && reg.status) + ': ' + ((reg && reg.data && reg.data.error) || '') + ')' };
  // Alleen een expliciet aangewezen lokale wegwerpdatabase mag de betaalde
  // fixture krijgen. Aanvallers en gewone registraties blijven gratis.
  if (betaaldeTestDatamap) require('../../test/helper').maakBetaaldRtgTestaccount(betaaldeTestDatamap, email);
  const t = await bindToestel({ post, token, naam: 'Toestel ' + (naam || 'proeflid') });
  if (!t.klaar) return t;
  const user = reg.data.state && reg.data.state.user;
  t.klaar.codenaam = (user && user.codename) || null;
  t.klaar.email = email;
  t.klaar.gekeurd = false;
  if (basis) {
    try {
      await require('../../test/helper').keurLidGoed(basis, token, t.klaar.codenaam);
      t.klaar.gekeurd = true;
    } catch (e) { t.klaar.keurReden = 'paspoortkeuring lukte niet: ' + e.message; }
  } else t.klaar.keurReden = 'geen keuring gevraagd';
  return t;
}

/* DE POST VAN EEN PROEF, met de toestellen ervoor.

   Alleen op een ZWAAR pad gebeurt er iets, precies zoals haakAan() in de
   browser alleen daar tekent. Twee dingen, allebei gedeclareerd:

   - `voorLid`: de LEDENROL op een zwaar pad IS het proeflid. Wie daar met het
     token van `voorLid.van()` (de demo-pas) aanklopt, klopt aan als het proeflid
     -- want een demo-pas kan per definitie niet binden, en de vraag die de proef
     stelt ("doet een herhaling iets") gaat over de route en niet over welk lid.
     `van()` mag ook een LIJST tokens geven: De Beproeving heeft twee demo-passen
     (RTG en Business) in de ledenrol. Op elk ander pad blijft het token zoals
     het was: de meting van de rest van het huis verandert niet.
   - elk token dat bij een gebonden toestel hoort, krijgt een vers bewijs.

   Een token dat niemand kent gaat ongemoeid door: de SERVER beslist of dat mag,
   niet deze schil.

   `toestellen` mag ook een FUNCTIE zijn die de lijst per verzoek geeft. Dat is
   voor een proef waarvan de leden onderweg een vers token krijgen -- de
   IDOR-proef loopt langs /api/logout en /api/privacy/delete, en een nieuwe
   sessie moet dan opnieuw binden. Een lijst die bij het aanmaken wordt
   vastgezet, zou het verse token niet kennen en het zware pad stil ongetekend
   laten vertrekken. */
function metToestellen(post, { toestellen, voorLid } = {}) {
  const levend = typeof toestellen === 'function';
  const lijst = () => ((levend ? toestellen() : toestellen) || []).filter(Boolean);
  const bekendBijStart = levend ? null : lijst();
  if (!levend && !bekendBijStart.length && !(voorLid && voorLid.lid)) return post;
  return async (pad, lijf, token, koppen, methode = 'POST') => {
    if (!zwaarPad(pad)) return post(pad, lijf, token, koppen, methode);
    const bekend = levend ? lijst() : bekendBijStart;
    let t = token;
    if (voorLid && voorLid.lid && token) {
      const van = voorLid.van();
      if (Array.isArray(van) ? van.includes(token) : token === van) t = voorLid.lid.token;
    }
    const toestel = (voorLid && voorLid.lid && voorLid.lid.token === t) ? voorLid.lid : bekend.find(x => x.token === t);
    if (!toestel) return post(pad, lijf, t, koppen, methode);
    const bewijs = await toestel.teken(methode, pad);
    return post(pad, lijf, t, Object.assign({}, koppen || {}, { [KOP]: bewijs }), methode);
  };
}

module.exports = { bindToestel, maakProeflid, metToestellen, bewijsVoor, KOP, WACHTWOORD };
