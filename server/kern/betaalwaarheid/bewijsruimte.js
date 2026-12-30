/* GEEN PLEK VOOR HET BEWIJS, DAN GEEN BETALING BEGINNEN.

   Elke bevestigde betaling laat bewijs achter in het bewijsvlak (../bewijsvlak), en dat heeft een vaste grens. Was
   die bereikt, dan schreef de bank af en kon RTG de ontvangst daarna niet vastleggen: betaald, en de bestelling
   bleef open. Hier wordt dat gevraagd VOOR de bank wordt gebeld.

   De laatste twee procent blijft vrij voor wat al loopt: een begonnen betaling, haar bevestiging en een
   terugbetaling mogen altijd nog landen. Ook als het bewijsvlak na een storing geen bewijs meer aanneemt, begint
   er niets nieuws. Meer ruimte maken kan dit bestand niet; dat is werk voor een mens (RUNBOOK.md). */
'use strict';

const CODE = 'BETAALBEWIJS_GEEN_RUIMTE';
const ZIN = 'Betalen kan op dit moment niet. Er is niets afgeschreven; probeer het later opnieuw.';
const VRIJ_DEEL = 0.02, WAARSCHUW_DEEL = 0.2;

const over = (vak, deel) => vak.limit - vak.used <= Math.ceil(vak.limit * deel);

/* 'ruim', 'bijna-vol' (tijd om ruimte te maken), 'vol' of 'dicht' (na een storing). Staat ook in /api/ready. */
function stand(plane) {
  const p = plane || require('../bewijsvlak/runtime').current();
  if (!p.v3.schrijfbaar()) return 'dicht';
  const vakken = [...Object.values(p.ledger.capacity()), ...Object.values(p.v3.store.capacity())];
  if (vakken.some(v => over(v, VRIJ_DEEL))) return 'vol';
  return vakken.some(v => over(v, WAARSCHUW_DEEL)) ? 'bijna-vol' : 'ruim';
}

/* Alleen voor een betaling die nog nooit aan de bank is aangeboden: een lopende moet juist af kunnen. */
function eisRuimte(betaling) {
  if ((betaling.gebeurtenissen || []).some(g => g.aangeroepen === true)) return;
  if (['vol', 'dicht'].includes(stand())) throw Object.assign(new Error(ZIN), { code: CODE, nietVerstuurd: true });
}

/* Het antwoord voor de klant, of null als dit een andere fout is. `nietGestart`: er hoeft niets op te blijven wachten. */
const weigering = (fout, betalingId) => fout && fout.code === CODE
  ? { status: 503, code: CODE, nietGestart: true, betalingId: betalingId || null, error: ZIN } : null;

module.exports = { CODE, ZIN, stand, eisRuimte, weigering };
