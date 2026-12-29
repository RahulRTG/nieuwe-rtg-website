'use strict';

/* Alleen de uitvoering van deze ledgerstart: schema, beperkte topup en daarna
   de eigen veegronde. Gereed bewijst geen historische volledigheid. Een load
   vervangt de generatie; oud async werk mag de nieuwe bron nooit vrijgeven. */
module.exports = ({ namen, herstel, veeg, veegMs, wachtOpSchrijvers, beoordeelBron }) => {
  let generatie = 0, fase = 'niet-gestart', bron = null;
  let initTaak = null, herstelTaak = null, timer = null, eerste = null;
  const fout = (code, tekst) => Object.assign(new Error(tekst), { code });
  function controleer(g) {
    if (g !== generatie) throw fout('TX_START_ACHTERHAALD', 'Ledgerstart hoort bij een achterhaalde laadgeneratie.');
  }
  function bind(veeg = false) {
    const g = generatie, kant = bron;
    const controleerBron = () => {
      controleer(g);
      if (!kant || bron !== kant || (veeg && fase !== 'gereed'))
        throw fout('TX_BRON_NIET_GEREED', 'De gebonden ledgerbron is niet meer beschikbaar voor dit werk.');
    };
    controleerBron();
    return { bron: kant, controleer: controleerBron };
  }
  function stopTimers() {
    if (timer) clearInterval(timer);
    if (eerste) clearTimeout(eerste);
    timer = eerste = null;
  }
  function reset() {
    stopTimers(); generatie++; fase = 'niet-gestart'; bron = null;
    initTaak = herstelTaak = null;
  }
  function init(maak, log) {
    if (initTaak) return initTaak;
    if (bron) return Promise.resolve();
    const g = generatie;
    fase = 'schema';
    const taak = Promise.resolve().then(async () => {
      controleer(g); await wachtOpSchrijvers(); controleer(g); return maak();
    }).then(async nieuw => {
      controleer(g); await nieuw.schema(); controleer(g);
      bron = nieuw; fase = 'wacht-op-topup';
    }).catch(e => {
      if (g === generatie) fase = 'mislukt';
      if (log && log.warn) log.warn('[db] tx-grootboek init mislukt: ' + e.message);
      throw e;
    }).finally(() => { if (initTaak === taak) initTaak = null; });
    initTaak = taak;
    return taak;
  }
  function beoordeel(verslag) {
    for (const naam of namen) {
      const rij = verslag && verslag[naam];
      if (!rij || !Number.isInteger(rij.gelezen) || rij.gelezen < 0 ||
          !Number.isInteger(rij.teruggezet) || rij.teruggezet < 0 || rij.teruggezet > rij.gelezen ||
          (rij.afgebroken !== undefined && (rij.afgebroken !== 'collectie-gewist' || rij.teruggezet !== 0)))
        throw fout('TX_TOPUP_ONVOLTOOID', 'Ledger-topup niet voltooid voor ' + naam + ': ' + (rij?.afgebroken || 'geen geldig verslag'));
    }
  }
  function vul(log) {
    if (herstelTaak) return herstelTaak;
    if (!bron) return Promise.reject(fout('TX_START_ONTBREEKT', 'Ledger-schema is nog niet geïnitialiseerd.'));
    const g = generatie, kant = bron;
    const controleerStart = () => {
      controleer(g);
      if (bron !== kant) throw fout('TX_BRON_NIET_GEREED', 'Ledgerbron wisselde tijdens de start.');
    };
    stopTimers(); fase = 'topup';
    const taak = Promise.resolve().then(async () => {
      controleerStart(); await wachtOpSchrijvers(); controleerStart();
      const binding = beoordeelBron?.(kant, controleerStart);
      const bewaak = () => { controleerStart(); binding?.controleer(); };
      const verslag = await herstel(kant, bewaak, log);
      bewaak(); await wachtOpSchrijvers(); bewaak();
      return { verslag, binding };
    }).then(({ verslag, binding }) => {
      controleerStart(); beoordeel(verslag);
      binding?.bevestig(); controleerStart(); fase = 'gereed';
      const doe = () => Promise.resolve().then(() => { if (g === generatie && fase === 'gereed') return veeg(); }).catch(() => {});
      timer = setInterval(doe, veegMs);
      eerste = setTimeout(() => { eerste = null; doe(); }, 3000);
      timer.unref?.(); eerste.unref?.();
      return verslag;
    }).catch(e => {
      if (g === generatie) { fase = 'mislukt'; stopTimers(); }
      throw e;
    }).finally(() => { if (herstelTaak === taak) herstelTaak = null; });
    herstelTaak = taak;
    return taak;
  }
  return { init, vul, reset, controleer, bind, achter: () => bron,
    klaar: () => fase === 'gereed', generatie: () => generatie,
    stand: () => ({ generatie, fase }) };
};
