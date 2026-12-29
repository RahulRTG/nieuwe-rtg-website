/* De veegronde van de betaalwaarheid (MONEY-012, de inkomende kant).

   Een inkomende betaling kan blijven hangen zonder dat iemand het ziet: het
   antwoord van de provider raakte kwijt (RTG kent geen providerreferentie, maar
   de kaart kan al belast zijn), of de provider meldde "in behandeling" en de
   webhook kwam nooit. Vóór deze ronde bleef zo'n betaling eeuwig staan -- of,
   in het oude kaartWachtend, werd hij boven de 20.000 rijen stil gewist.

   Deze ronde vraagt het opnieuw aan de provider, met DEZELFDE sleutel en
   DEZELFDE aanbieder als de eerste keer (`r.start`, vastgelegd vóór de externe
   aanroep). Dat voorkomt een tweede opdracht UITSLUITEND zolang de provider
   die sleutel bewaart. Stripe recurring zonder bekende PI/CS stopt daarom na
   23 uur vanaf de eerste PROVIDER_START (./herstartgrens.js); een latere
   retry verschuift die grens niet. Een bekende provider-id blijft via GET
   opvraagbaar. Onbekend buiten de horizon vraagt zichtbare reconciliatie.

   Twee dingen doet hij met opzet NIET:
     - een betaling starten die nooit is aangeboden (geen PROVIDER_START). Dan
       is er geen geld bewogen, en een machine die zelf een betaling begint
       namens iemand die afhaakte, beslist iets wat niet van haar is;
     - een betaling wissen of opgeven. Na MAX pogingen zonder uitsluitsel krijgt
       hij een ESCALATIE: zichtbaar in het overzicht, voor een mens. De stand
       blijft wat hij was, want "wij weten het niet" is geen "niet betaald". */
'use strict';

const WACHT_MS = Object.freeze([10 * 60 * 1000, 30 * 60 * 1000, 2 * 3600 * 1000, 6 * 3600 * 1000, 12 * 3600 * 1000, 24 * 3600 * 1000]);
const MAX = WACHT_MS.length;

module.exports = function maakHervat(ctx) {
  const { doos, save, nuIso, gebeurtenis, STATUS, definitiefBetaald, log } = ctx;
  const anker = require('./actueel')(doos);
  const beurt = require('./beurt')(log);
  const tijdVan = w => { const n = typeof w === 'number' ? w : Date.parse(String(w || '')); return Number.isFinite(n) ? n : 0; };
  const gestart = r => !!(r.providerId || (r.gebeurtenissen || []).some(g => g.soort === 'PROVIDER_START'));
  const onbekend = r => !r.providerId && gestart(r) && !definitiefBetaald(r.status);
  const WACHTEND = new Set([STATUS.AANGEMAAKT, STATUS.WACHT_OP_KLANT, STATUS.IN_BEHANDELING]);

  function magHervatten(r, grens) {
    if (!r || !WACHTEND.has(r.status) || r.escalatie || !gestart(r)) return false;
    const volgende = r.hervatVolgendeAt ? tijdVan(r.hervatVolgendeAt) : tijdVan(r.bijgewerktAt) + WACHT_MS[0];
    return volgende <= grens;
  }

  async function hervat({ begin, tot, limiet } = {}) {
    const grens = Number.isFinite(tot) ? tot : tijdVan(tot || nuIso());
    const lijst = Object.values(doos()).filter(r => magHervatten(r, grens))
      .slice(0, Math.min(100, Math.max(1, Number(limiet) || 25)));
    const uit = { bekeken: lijst.length, afgerond: 0, wachtNog: 0, geescaleerd: 0 };
    for (const { id } of lijst) {
      const soort = await beurt(id, () => hervatEen(id, begin, grens));
      if (soort) uit[soort]++;
      if (soort === 'geescaleerd' && log && log.warn)
        log.warn('betaalwaarheid: escalatie, een mens moet dit afstemmen', { id, status: doos()[id]?.status });
    }
    return uit;
  }

  async function hervatEen(id, begin, grens) {
    const actueel = anker(doos()[id]);
    let r = actueel();
    let fout = null;
    try { await begin(r.id, Object.assign({}, r.start || {}, { hervat: true })); }
    catch (e) { fout = e; }
    r = actueel();
    if (!WACHTEND.has(r.status)) return 'afgerond';
    const n = (Number(r.hervatPogingen) || 0) + 1;
    r.hervatPogingen = n;
    if (n >= MAX) {
      r.escalatie = { at: nuIso(), status: r.status, onbekend: onbekend(r),
        reden: 'geen uitsluitsel van de provider na ' + n + ' hervattingen' +
          (fout ? ' (laatste fout: ' + String(fout.message || fout).slice(0, 120) + ')' : '') };
      gebeurtenis(r, 'ESCALATIE', { reden: r.escalatie.reden });
    } else r.hervatVolgendeAt = new Date(grens + WACHT_MS[n]).toISOString();
    save();
    return n >= MAX ? 'geescaleerd' : 'wachtNog';
  }

  /* Wat er nog niet rond is, voor de reconciliatie. Per stand, plus de twee
     die ertoe doen: onbekend (misschien belast, geen referentie) en escalatie. */
  function openstaand() {
    const uit = { aantal: 0, centen: 0, perStatus: {}, onbekend: 0, onbekendeCenten: 0,
      escalatie: 0, controleNodig: 0, oudsteAt: null };
    for (const r of Object.values(doos())) {
      if (!r) continue;
      if (r.status === STATUS.CONTROLE_NODIG) uit.controleNodig++;
      if (!WACHTEND.has(r.status) || !gestart(r)) continue;
      uit.aantal++; uit.centen += r.centen;
      uit.perStatus[r.status] = (uit.perStatus[r.status] || 0) + 1;
      if (onbekend(r)) { uit.onbekend++; uit.onbekendeCenten += r.centen; }
      if (r.escalatie) uit.escalatie++;
      if (!uit.oudsteAt || r.aangemaaktAt < uit.oudsteAt) uit.oudsteAt = r.aangemaaktAt;
    }
    return uit;
  }

  // Leg de expliciet bevestigde opdracht binnen de duurzame requestcommit vast,
  // vóór netwerkverkeer. De veegronde kan hem na een processtop hervatten.
  function bereidVoor(id, opties = {}) {
    const r = doos()[id];
    if (!r) throw new Error('Betaling niet gevonden.');
    if (r.providerId || r.start) return;
    r.start = module.exports.startVan(opties);
    gebeurtenis(r, 'PROVIDER_START', { bron: r.start.aanbieder || 'automatisch', hervat: false });
    save();
  }

  return { hervat, openstaand, onbekend, bereidVoor };
};

module.exports.WACHT_MS = WACHT_MS;

/* De startopties die een hervatting nodig heeft om DEZELFDE betaling op te
   zoeken. Alleen velden die ertoe doen, en zonder lege waarden: undefined gaat
   niet naar de provider. */
module.exports.startVan = function startVan(o) {
  const uit = {};
  for (const k of ['aanbieder', 'methode', 'omschrijving', 'returnUrl', 'webhookUrl', 'bestemming'])
    if (o && o[k]) uit[k] = o[k];
  if (o && o.terugkerend !== undefined)
    uit.terugkerend = require('../../betaal/terugkerend').normaliseer(o.terugkerend);
  return uit;
};
