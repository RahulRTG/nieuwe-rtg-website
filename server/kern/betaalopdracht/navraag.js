/* De betaalopdracht, deel "navraag": VRAGEN wat de rail heeft gedaan, in plaats
   van nog eens versturen.

   De bank kan hebben betaald zonder dat haar antwoord of melding aankwam. Dan
   helpt opnieuw aanbieden niet: binnen de looptijd van de sleutel levert het
   hetzelfde op, erna een tweede betaling. Daarom vraagt de ronde zelf na, met
   oplopende tussenpozen:

     rail zegt uitgevoerd      bedrag en valuta vergelijken, dan pas AFGEWIKKELD
     rail zegt mislukt         MISLUKT en het geld komt een keer terug
     rail zegt onderweg        later nog eens
     rail kent hem niet        blijft staan. Niet kennen is geen bewijs dat er niets
                               ging; terugboeken doet hier alleen een uitspraak.
     rail kan het niet zeggen  blijft staan voor de webhook of het bankafschrift

   Elke einduitspraak gaat door stemAf (./afstemming.js), met de echtheid
   DIRECT_API: een weg naar de eindstand, met het bewijs op de rij. */
'use strict';
const TUSSENPOOS_MS = [60000, 300000, 1800000, 3600000, 21600000];

module.exports = (ctx, { railNavragen, stemAf }) => {
  const { save, nu, klacht, zet, STATUS, DEFINITIEF, MISLUKT_RAIL } = ctx;
  const kan = typeof railNavragen === 'function';
  // aangenomen, onbekend, of halverwege een inzending gestorven (geboekt, maar misschien aangekomen)
  const halverwege = o => o.status === STATUS.GEBOEKT && !(o.beurt && o.beurt.tot > nu()) && !!(o.beurt || o.misschienVerstuurd);
  const magVragen = o => o.status === STATUS.INGEDIEND || o.status === STATUS.ONBEKEND || halverwege(o);
  const aanDeBeurt = (o, grens) => kan && o.status !== STATUS.GEBOEKT && magVragen(o) && !(o.verschil && !o.verschil.opgelostAt) &&
    (o.navraagAt || (o.laatstePogingAt || o.at) + TUSSENPOOS_MS[0]) <= grens;

  async function verwerk(id, r) {
    const o = ctx.vind(id);
    if (!o || !magVragen(o)) return false;
    const status = String((r && r.status) || '').toLowerCase();
    const klaar = DEFINITIEF.has(status), mis = MISLUKT_RAIL.has(status);
    if (!klaar && !mis) {
      // onderweg en herkend: dan is hij aangenomen, ook als wij dat antwoord nooit kregen
      if (r && r.bekend === true && r.id && o.status !== STATUS.INGEDIEND) {
        zet(o, STATUS.INGEDIEND, { settlementRef: r.id, laatsteFout: null, volgendeAt: null }); delete o.beurt;
      }
      o.navragen = (o.navragen || 0) + 1;
      o.navraagAt = nu() + TUSSENPOOS_MS[Math.min(o.navragen, TUSSENPOOS_MS.length) - 1];
      save();
      return true;
    }
    delete o.beurt;
    if (o.status !== STATUS.ONBEKEND) zet(o, STATUS.ONBEKEND, { volgendeAt: null });
    await stemAf({ id, uitspraak: klaar ? 'uitgevoerd' : 'niet-uitgevoerd', providerRef: r.id || o.settlementRef,
      centen: r.centen, valuta: r.valuta, bron: 'navraag bij de rail', echtheid: 'DIRECT_API' });
    return true;
  }

  async function vraag(id, { stap = fn => fn() } = {}) {
    try {
      const o = ctx.vind(id);
      if (!kan || !o || !magVragen(o)) return false;
      const kopie = Object.assign({}, o);
      const r = await stap(async () => {
        try { return await railNavragen(kopie); }
        catch (e) { klacht('navraag bij de rail mislukt', { id, fout: String((e && e.message) || e) }); return null; }
      });
      return !!(await stap(() => verwerk(id, r)));
    } catch (e) {
      klacht('de uitkomst van een navraag is niet vastgelegd; de volgende ronde vraagt opnieuw', { id, fout: String((e && e.message) || e) });
      return false;
    }
  }
  return { vraag, aanDeBeurt };
};
