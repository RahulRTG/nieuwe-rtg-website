/* Voorbereiding van legacy-intakes, geen opslagmutatie of productiebediening.
   Alleen de Care-eigenaar levert een expliciete snapshot en bestaande veldkluis.
   Rapporten bevatten aantallen, nooit medische tekst, personen of verwijzingen.
   Geconverteerde inhoud blijft geblokkeerd: opslagherstel is geen toestemming.
   Toepassen, locking, back-ups en bewaarbeleid vragen afzonderlijke kwalificatie. */
'use strict';
const MERK = 'cint1:';
const tekst = v => typeof v === 'string' && v.trim().length > 0;
const context = r => 'intake|' + r.id + '|' + r.key;
function soort(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r) ||
      !['id', 'key', 'aanbiederId'].every(k => tekst(r[k]))) return 'ongeldig';
  if (Object.hasOwn(r, 'vaultRef')) {
    return tekst(r.vaultRef) && !Object.hasOwn(r, 'medisch') ? 'kluis' : 'ongeldig';
  }
  if (!Object.hasOwn(r, 'medisch') || r.medisch === null || r.medisch === '') return 'leeg';
  if (typeof r.medisch !== 'string') return 'ongeldig';
  return r.medisch.startsWith(MERK) ? 'gemarkeerd' : 'legacy';
}
function inventariseer(rijen) {
  if (!Array.isArray(rijen)) return { ok: false, code: 'ONGELDIGE_LIJST' };
  const telling = { totaal: rijen.length, legacy: 0, gemarkeerd: 0, kluis: 0, leeg: 0, ongeldig: 0, dubbel: 0 };
  const ids = new Set();
  for (const r of rijen) {
    telling[soort(r)]++;
    if (r && tekst(r.id)) {
      if (ids.has(r.id)) telling.dubbel++;
      ids.add(r.id);
    }
  }
  return { ok: telling.ongeldig === 0 && telling.dubbel === 0, telling };
}
function voorbereiden(rijen, kluisje) {
  // Een detached snapshot voorkomt zowel bronmutatie als gedeelde geneste velden.
  let kandidaat;
  try { kandidaat = structuredClone(rijen); }
  catch (_) { return { ok: false, code: 'ONGELDIGE_SNAPSHOT' }; }
  const rapport = inventariseer(kandidaat);
  const weiger = code => ({ ok: false, code, rapport });
  if (!rapport.ok) return weiger('INVENTARISATIE_GEBLOKKEERD');
  if (!kluisje || kluisje.MERK !== MERK || typeof kluisje.sluit !== 'function' ||
      typeof kluisje.open !== 'function') return weiger('VELDKLUIS_ONTBREEKT');
  let omgezet = 0, geverifieerd = 0;
  try {
    for (const r of kandidaat) {
      const type = soort(r);
      if (type === 'gemarkeerd') {
        if (typeof kluisje.open(r.medisch, context(r)) !== 'string') return weiger('BESTAANDE_INHOUD_ONBEVESTIGD');
        geverifieerd++;
      } else if (type === 'legacy') {
        const bron = r.medisch;
        const dicht = kluisje.sluit(bron, context(r));
        if (typeof dicht !== 'string' || !dicht.startsWith(MERK) ||
            kluisje.open(dicht, context(r)) !== bron) return weiger('RECONCILIATIE_MISLUKT');
        r.medisch = dicht;
        r.migratieGeblokkeerd = true;
        omgezet++;
      }
    }
  } catch (_) { return weiger('VOORBEREIDING_MISLUKT'); }
  return { ok: true, rapport: { ...rapport, omgezet, geverifieerd,
    toepassing: 'Niet uitgevoerd; kandidaat vraagt afzonderlijke beoordeling.' }, kandidaat };
}
module.exports = { inventariseer, voorbereiden };
