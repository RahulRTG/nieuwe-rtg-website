/* Versleuteling-at-rest. Met RTG_ENC_KEY in de omgeving worden de opgeslagen
   data (chats, sessies, snaps, de hele db, en de KYC-documenten) versleuteld
   weggeschreven met AES-256-GCM (authenticated: geknoei valt op). Zonder sleutel
   verandert er niets: alles blijft leesbaar zoals altijd.

   Elke versleutelde waarde begint met een magische markering. Zo laadt bestaande
   plaintext-data ook na het aanzetten van de sleutel gewoon door (geleidelijke
   migratie: nieuwe schrijfacties zijn versleuteld). Staat er versleutelde data en
   ontbreekt de sleutel, dan stopt het ontsleutelen met een duidelijke fout in
   plaats van stil door te draaien.

   Zet de sleutel als 64 hex-tekens (32 bytes) of een lange wachtzin (wordt dan
   met sha-256 tot 32 bytes gemaakt). Bewaar hem BUITEN de datamap.

   DE SLEUTEL VERVANGEN. RTG_ENC_RING draagt de OUDE sleutels (komma-gescheiden,
   dezelfde vorm als RTG_ENC_KEY) en alleen om te LEZEN: zegelen gaat altijd met
   RTG_ENC_KEY. Openen probeert eerst de huidige sleutel en dan de ring op
   volgorde; de GCM-tag zegt zelf of een sleutel past, dus de opgeslagen vormen
   hebben geen sleutelnummer nodig. Zonder de ring stopte elke installatie na een
   nieuwe sleutel bij de start, op al haar eigen gegevens. Oude waarden overzetten
   doet `npm run opslagsleutel` (scripts/opslagsleutel.js); dat zegt ook wanneer de
   ring leeg mag. */
const crypto = require('crypto');
const { uitWaarde } = require('./lib/sleutelbestand');

const RUW = process.env.RTG_ENC_KEY || '';
const KEY = RUW ? uitWaarde(RUW) : null;
const AAN = !!KEY;
const RING = leesRing(process.env.RTG_ENC_RING || '');
const MAGIC = Buffer.from('RTGENC1');
const MAGIC_TXT = 'RTGENC1:';

/* Wat in de ring geen sleutel is, stopt de start. Overslaan zou pas blijken bij de
   eerste waarde die alleen met die sleutel opengaat, en dan weet niemand meer
   waarom. Een ring zonder RTG_ENC_KEY stopt om een andere reden: nieuwe gegevens
   zouden dan leesbaar op schijf komen, naast oude die dat niet zijn. */
function leesRing(ruw) {
  if (!ruw.trim()) return [];
  if (!KEY) throw new Error('RTG_ENC_RING is gezet en RTG_ENC_KEY niet. De ring is alleen om te lezen; zet de huidige sleutel in RTG_ENC_KEY.');
  const uit = [];
  ruw.split(',').forEach((deel, i) => {
    if (!deel.trim()) throw new Error('RTG_ENC_RING: plek ' + (i + 1) + ' is leeg. Haal de losse komma weg of zet de ontbrekende oude sleutel neer.');
    const k = uitWaarde(deel.trim());
    if (!k.equals(KEY) && !uit.some(x => x.equals(k))) uit.push(k);
  });
  return uit;
}

/* Open met de huidige sleutel, en pas als die niet past met de ring. `plek` is 0
   voor de huidige sleutel. Past er geen, dan noemt de fout de oorzaak die een
   beheerder kan verhelpen; de code maakt hem herkenbaar voor een lader die anders
   op een oudere kopie of op verse gegevens zou terugvallen. */
const SLEUTELFOUT = 'RTG_ENC_SLEUTEL';
const zonderSleutel = wat => Object.assign(new Error(wat + ' is versleuteld maar RTG_ENC_KEY ontbreekt.'), { code: SLEUTELFOUT });
function metSleutels(open) {
  let eerste;
  try { return { uit: open(KEY), plek: 0 }; } catch (e) { eerste = e; }
  for (let i = 0; i < RING.length; i++) {
    try { return { uit: open(RING[i]), plek: i + 1 }; } catch (e) { /* deze past ook niet */ }
  }
  throw Object.assign(new Error('Geen enkele sleutel opent deze waarde (RTG_ENC_KEY en ' + RING.length +
    ' uit RTG_ENC_RING geprobeerd: ' + eerste.message + '). Waarschijnlijk een ontbrekende oude sleutel in ' +
    'RTG_ENC_RING; anders is de waarde beschadigd of verplaatst.'), { code: SLEUTELFOUT });
}
function openGcm(sleutel, buf, p, aad) {
  const d = crypto.createDecipheriv('aes-256-gcm', sleutel, buf.subarray(p, p + 12));
  if (aad) d.setAAD(aad);
  d.setAuthTag(buf.subarray(p + 12, p + 28));
  return Buffer.concat([d.update(buf.subarray(p + 28)), d.final()]);
}
// Voor een laag met een eigen markering (db/geheugen-kluis.js): iv|tag|ciphertext vanaf p.
const openBlok = (buf, p) => metSleutels(k => openGcm(k, buf, p));
const begintMet = (buf, magic) => !!buf && buf.length >= magic.length && buf.subarray(0, magic.length).equals(magic);

// Per vorm: hoe hij opengaat, of null als deze markering er niet op staat.
function tekstOpener(waarde) {
  if (typeof waarde !== 'string' || !waarde.startsWith(MAGIC_TXT)) return null;
  const buf = Buffer.from(waarde.slice(MAGIC_TXT.length), 'base64');
  return k => openGcm(k, buf, 0);
}
const bufOpener = buf => begintMet(buf, MAGIC) ? k => openGcm(k, buf, MAGIC.length) : null;
const bestandOpener = (buf, naam) => begintMet(buf, MAGIC2) ? k => openGcm(k, buf, MAGIC2.length, aadVan(naam)) : null;

// tekst -> "RTGENC1:<base64(iv|tag|ciphertext)>", of ongewijzigd zonder sleutel
function versleutel(tekst) {
  if (!KEY) return tekst;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  // Voeg de versleutelde delen direct aan het bestaande opslagformaat toe;
  // een tussentijdse samenvoeging kopieert de volledige collectie onnodig.
  const enc = c.update(String(tekst), 'utf8'), einde = c.final();
  return MAGIC_TXT + Buffer.concat([iv, c.getAuthTag(), enc, einde]).toString('base64');
}
function ontsleutel(waarde) {
  const open = tekstOpener(waarde);
  if (!open) return waarde; // plaintext of niet-versleuteld
  if (!KEY) throw zonderSleutel('Data');
  return metSleutels(open).uit.toString('utf8');
}

// binaire varianten voor bestanden (KYC-documenten): magic|iv|tag|ciphertext
function versleutelBuf(buf) {
  if (!KEY) return buf;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const enc = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), enc]);
}
function ontsleutelBuf(buf) {
  const open = bufOpener(buf);
  if (!open) return buf; // niet versleuteld
  if (!KEY) throw zonderSleutel('Bestand');
  return metSleutels(open).uit;
}

/* ---------- bestanden gebonden aan hun naam ----------

   versleutelBuf hierboven beschermt de INHOUD van een bestand, maar zegt niets
   over WELK bestand het is. Wie bij de opslag kan, kan een blob dus omwisselen:
   het identiteitsbewijs van de een op de plek van de ander. De AEAD merkt daar
   niets van -- het blob is ongeschonden -- en de backoffice ziet daarna het
   verkeerde document bij een goedkeuring. Voor KYC-bestanden is dat het ergste
   wat er met deze opslag kan gebeuren.

   Daarom gaat de bestandsnaam als additional authenticated data mee. Alle drie de
   opslagplaatsen (uploads, media, bestanden) verwijzen naar hun bestanden met de
   kale naam, en die naam is bij zowel schrijven als lezen bekend -- dus is het
   overal dezelfde conventie. Verwissel je twee blobs, dan klopt de naam niet meer
   en gaat er niets open.

   Bestaande bestanden blijven leesbaar: RTGENC1 (ongebonden) en onversleutelde
   bytes gaan door de oude weg. Nieuwe schrijfacties zijn gebonden (RTGENC2).
   Zonder RTG_ENC_KEY versleutelt deze laag niets, en dan valt er ook niets te
   binden -- dat is dezelfde afweging als hierboven. */
const MAGIC2 = Buffer.from('RTGENC2'); // zelfde lengte als MAGIC: offsets blijven gelijk
const aadVan = naam => Buffer.from('rtg-bestand-v2|' + String(naam || ''), 'utf8');

function versleutelBestand(buf, naam) {
  if (!KEY) return buf;
  if (!naam) throw new Error('versleutelBestand vraagt de bestandsnaam (de context).');
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  c.setAAD(aadVan(naam));
  const enc = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([MAGIC2, iv, c.getAuthTag(), enc]);
}

function ontsleutelBestand(buf, naam) {
  const open = bestandOpener(buf, naam);
  if (!open) return ontsleutelBuf(buf); // RTGENC1 of plat
  if (!KEY) throw zonderSleutel('Bestand');
  return metSleutels(open).uit; // gooit bij een verkeerde naam
}

/* Onder welke sleutel ligt een opgeslagen waarde: 'huidig', 'oud' (alleen met de
   ring), 'onleesbaar' of 'onversleuteld'. Er wordt echt geopend en niet naar de
   markering geraden, want op deze telling rust het besluit of de ring leeg mag.
   Een gebonden bestand gaat alleen met zijn naam open; die vergeten zou elk heel
   bestand als onleesbaar tellen, dus dat is een fout. */
function zegelstand(waarde, naam) {
  const tekst = typeof waarde === 'string';
  if (!tekst && begintMet(waarde, MAGIC2) && !naam)
    throw new Error('zegelstand vraagt de bestandsnaam bij een gebonden bestand.');
  const open = tekst ? tekstOpener(waarde) : bufOpener(waarde) || bestandOpener(waarde, naam);
  if (!open) return 'onversleuteld';
  if (!KEY) return 'onleesbaar';
  try { return metSleutels(open).plek ? 'oud' : 'huidig'; } catch (e) { return 'onleesbaar'; }
}

module.exports = {
  AAN, versleutel, ontsleutel, versleutelBuf, ontsleutelBuf,
  versleutelBestand, ontsleutelBestand,
  OUDE_SLEUTELS: RING.length, SLEUTELFOUT, openBlok, zegelstand
};
