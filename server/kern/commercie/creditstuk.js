/* EEN CREDITNOTA VOOR GELD DAT AL TERUG IS. Gedeeld door ./prijscredit.js (een deel van
   een regel) en ./verkoopcredit.js (alles wat er nog op de factuur staat).

   De btw-aangifte telt facturen en niet de verkopen zelf (../fiscaal/btwtelling.js).
   Gaat er geld terug zonder creditnota, dan draagt de zaak btw af over geld dat zij niet
   hield. De nummering, de btw en de grenzen zijn van de gewone factuurmotor
   (../facturatie/creditnota.js).

   EEN KEER. Het stuk draagt een `creditMerk` en dat wordt binnen de factuurcommit
   nagekeken: valt de server uit voordat de verkoop is bijgewerkt, dan vindt de volgende
   ronde het bestaande stuk. */
'use strict';
const { datumIn } = require('../tijdzone');
const { saldo } = require('../facturatie/afwikkeling');
const { creditruimte } = require('../facturatie/creditnota');

const vanVerkoop = (f, code, ref) => f.ref === ref && f.documentSoort !== 'creditnota' && f.totaal > 0 &&
  !!f.verkoper && f.verkoper.code === code;

/* `kies` krijgt de ruimte per factuurregel en geeft [{ bronRegel, bedragMinor }]. */
function boekCredit(facturatie, tijd, { code, ref, merk, actor, reden, terugReden, referentie, kies }) {
  return facturatie().metCollecties({}, {}, (w, motor) => {
    const al = w.facturen.find(f => f.creditMerk === merk);
    if (al) return { ok: true, nieuw: false, id: al.id, nummer: al.nummer };
    const f = w.facturen.find(x => vanVerkoop(x, code, ref)), keuze = f && kies(creditruimte(f));
    if (!keuze) return { error: 'De factuur of de regel daarop is niet gevonden.' };
    const creditregels = keuze.filter(r => r.bedragMinor > 0);
    if (!creditregels.length) return { ok: true, nieuw: false, id: null, nummer: null };
    const vandaag = datumIn(new Date(tijd()).toISOString());
    const vraag = { factuurId: f.id, verkoperCode: code, actor, terugbetaalDatum: vandaag, creditregels, reden };
    const voorbeeld = motor.creditnotaVoorbeeld(vraag);
    if (voorbeeld.error) return voorbeeld;
    const r = motor.crediteerInBundel({ ...vraag, akkoord: true, bronVersie: voorbeeld.bronVersie });
    if (r.error) return r;
    w.facturen.find(x => x.id === r.factuur.id).creditMerk = merk;
    /* Het geld ging al terug voordat dit stuk er was. */
    if (voorbeeld.terugTeBetalenMinor > 0) {
      const t = motor.afwikkelInBundel({ factuurId: f.id, verkoperCode: code, actor, soort: 'terugbetaling',
        versie: saldo(f).versie, bedragMinor: voorbeeld.terugTeBetalenMinor, datum: vandaag, reden: terugReden, referentie });
      if (t.error) return t;
    }
    return { ok: true, nieuw: true, id: r.factuur.id, nummer: r.factuur.nummer };
  });
}

/* Werkt een lijst af. Wat nog geen factuur heeft, wacht: die kan later komen. */
async function werkAf({ facturatie, facturen, open, sleutel, boek, klaar, save, maxPerRonde = 50 }) {
  if (typeof facturatie !== 'function' || !facturatie()) return { overgeslagen: 'geen facturatie' };
  const uit = { creditnotas: 0, wachten: 0, mislukt: 0 };
  if (!open.length) return uit;
  const heeft = new Set(facturen().filter(f => f.verkoper && f.documentSoort !== 'creditnota').map(f => f.verkoper.code + '|' + f.ref));
  const werk = open.filter(x => heeft.has(sleutel(x)));
  uit.wachten = open.length - werk.length;
  for (const x of werk.slice(0, maxPerRonde)) {
    let r;
    try { r = await boek(x); } catch (e) { r = { error: String((e && e.message) || e) }; }
    if (!r || r.error) { uit.mislukt++; continue; }
    klaar(x, { id: r.id, nummer: r.nummer });
    if (r.nieuw) uit.creditnotas++;
  }
  if (werk.length) save();
  return uit;
}

module.exports = { boekCredit, werkAf, vanVerkoop };
