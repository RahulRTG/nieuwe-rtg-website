/* Accounts, deel "ringbestand": de keyring van de identiteitskluis lezen en
   duurzaam wegschrijven.

   De ring draagt de extra sleutels die bij een rotatie zijn bijgezet, nieuwste
   eerst. De oorspronkelijke VAULT-sleutel komt er altijd achter -- die blijft
   nodig om blobs van voor de rotatie te lezen, en hij is bovendien de gepinde
   sleutel van de zoek-hashes (zie ./state).

   Zonder rotatie bestaat het ringbestand niet en is de ring simpelweg [VAULT]:
   dan verandert er niets ten opzichte van een installatie zonder rotatie. Bij
   meerdere instances moet de ring, net als VAULT zelf, op elke instance gelijk
   zijn; vandaar ook hier eerst de omgeving (RTG_VAULT_RING, komma-gescheiden hex,
   nieuwste eerst) en pas dan het bestand.

   WAT ER STAAT EN GEEN SLEUTEL IS, STOPT DE START. Een beschadigde regel of een
   bestand dat niet te lezen was, werd hier overgeslagen. Dan is VAULT weer de
   actieve sleutel: elke naam van na de rotatie toont als inlognaam, nieuwe namen
   gaan weer onder de sleutel die juist vervangen was, en niemand ziet waarom. Een
   bestand dat er niet is, blijft gewoon: dan is er nooit geroteerd. */
const fs = require('fs');
const path = require('path');

const HERSTEL = 'Zet de ring terug uit een kopie; zonder deze sleutel zijn de namen van na de laatste rotatie onleesbaar.';

// `stukken` is de ring in tekst; een fout noemt de plek en nooit de inhoud.
function ontleed(stukken, bron, plek) {
  const uit = [];
  stukken.forEach((stuk, i) => {
    const t = stuk.trim();
    if (!t) return;
    if (!/^[0-9a-fA-F]{64}$/.test(t))
      throw new Error(bron + ': ' + plek + ' ' + (i + 1) + ' is geen sleutel van 64 hextekens. ' + HERSTEL);
    uit.push(Buffer.from(t, 'hex'));
  });
  if (!uit.length) throw new Error(bron + ' bevat geen enkele sleutel. ' + HERSTEL);
  return uit;
}

function leesBestand(bestand) {
  let tekst;
  try { tekst = fs.readFileSync(bestand, 'utf8'); }
  catch (e) {
    if (e.code === 'ENOENT') return [];
    throw new Error(path.basename(bestand) + ' is niet te lezen (' + (e.code || e.message) + '). ' + HERSTEL);
  }
  return ontleed(tekst.split('\n'), path.basename(bestand), 'regel');
}

function lees(bestand, vault) {
  if (process.env.RTG_KEY_PROVIDER && fs.existsSync(bestand))
    throw new Error('Lokale sleutelring aanwezig; migratie naar de beheerde voorziening is niet afgerond.');
  const env = process.env.RTG_VAULT_RING || '';
  const uit = env.trim() ? ontleed(env.split(','), 'RTG_VAULT_RING', 'plek') : process.env.RTG_KEY_PROVIDER ? [] : leesBestand(bestand);
  // de oorspronkelijke sleutel sluit de rij; nooit dubbel
  if (!uit.some(k => k.equals(vault))) uit.push(vault);
  return uit;
}

/* De regelnummers uit het bestand waarvan de sleutel niet in `ring` zit. Dat kan alleen als
   RTG_VAULT_RING voor het bestand gaat en achterloopt. */
function mist(bestand, ring) {
  return leesBestand(bestand).flatMap((k, i) => (ring.some(r => k.equals(r)) ? [] : [i + 1]));
}

/* Nieuwste sleutel eerst, hex per regel, rechten 600. Eerst een temp-bestand met
   fsync en dan een rename, zodat de ring nooit half op schijf staat -- de rotatie
   leunt erop dat dit KLAAR is voordat er ook maar een rij is hersleuteld (zie
   ./onderhoud roteer).

   Een sleutel die al in het bestand staat, valt er NOOIT uit: er kunnen gegevens onder
   liggen, en dit is dan de enige plek waar hij nog is. Hij komt achteraan. Is het bestand
   niet te lezen, dan gaat er niets overheen. */
function schrijf(bestand, ring) {
  if (process.env.RTG_KEY_PROVIDER) throw new Error('Beheerde sleutelring: voer rotatie uit via de externe sleutelvoorziening.');
  const alles = ring.concat(leesBestand(bestand).filter(k => !ring.some(r => k.equals(Buffer.from(r)))));
  const tekst = alles.map(k => Buffer.from(k).toString('hex')).join('\n') + '\n';
  const tmp = bestand + '.tmp';
  const fd = fs.openSync(tmp, 'w', 0o600);
  try { fs.writeFileSync(fd, tekst); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, bestand);
  try { fs.chmodSync(bestand, 0o600); } catch (e) {}
}

module.exports = { lees, schrijf, mist };
