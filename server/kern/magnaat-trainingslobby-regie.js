/* Commit-na-regie van een Magnaat-teamkamer: publiceer pas na een geslaagde
   opslagtransactie en houd alle publieke methoden op hetzelfde slotcontract. */
'use strict';
const { eigenVeld } = require('./util');

module.exports = H => {
  const { sseToCustomer, staat, tekst, publiek, metActueleStaat,
    maakBinnen, deelnemenBinnen, mijnBinnen, codeBinnen, acties } = H;
  function seinNaCommit(kamerId) {
    if (typeof sseToCustomer !== 'function') return;
    const kamer = eigenVeld(staat().kamers, tekst(kamerId, 100));
    if (!kamer) return;
    const data = { scope: 'magnaat-teamkamer', id: kamer.id, revisie: kamer.revisie,
      status: kamer.status, kamer: publiek(kamer, kamer.hostKey, true) };
    for (const d of kamer.deelnemers) {
      try { sseToCustomer(d.key, 'sync', data); } catch (e) {}
    }
  }
  function bevestigNaCommit(uitkomst) {
    const klaar = antwoord => {
      if (antwoord && antwoord.ok && !antwoord.herhaald && antwoord.kamer) seinNaCommit(antwoord.kamer.id);
      return antwoord;
    };
    return uitkomst && typeof uitkomst.then === 'function' ? uitkomst.then(klaar) : klaar(uitkomst);
  }
  const onderSlot = werk => bevestigNaCommit(metActueleStaat(werk));
  /* EEN HERHAALSLEUTEL OP DE KAMER (routes/magnaatwereld.js leest hem uit het
     lijf). Dezelfde sleutel is dezelfde kamer -- zonder de toegangscode, die
     staat uitsluitend in het eerste antwoord -- en dezelfde sleutel voor een
     ander bedrijf is 409. De sleutel staat op de kamer en overleeft een crash. */
  const maak = (key, invoer, idem) => onderSlot(() => {
    const sleutel = String(idem || '').slice(0, 80), code = String((invoer || {}).code || '');
    const eerder = sleutel && Object.values(staat().kamers).find(k => k.hostKey === tekst(key, 150) && k.idem === sleutel);
    if (eerder && eerder.idemCode !== code) return { status: 409, error: 'Deze herhaalsleutel hoort bij een andere teamkamer; er is niets aangemaakt.' };
    if (eerder) return { ok: true, herhaald: true, kamer: publiek(eerder, key) };
    const r = maakBinnen(key, invoer);
    const kamer = r && r.ok && sleutel && staat().kamers[r.kamer.id];
    if (kamer) { kamer.idem = sleutel; kamer.idemCode = code; }
    return r;
  });
  const deelnemen = (key, code) => onderSlot(() => deelnemenBinnen(key, code));
  const roteerCode = (key, kamerId) => onderSlot(() => codeBinnen(key, kamerId, false));
  const intrekCode = (key, kamerId) => onderSlot(() => codeBinnen(key, kamerId, true));
  const kiesRol = (...args) => onderSlot(() => acties.kiesRol(...args));
  const start = (...args) => onderSlot(() => acties.start(...args));
  const actie = (...args) => onderSlot(() => acties.actie(...args));
  const bedien = (...args) => onderSlot(() => acties.bedien(...args));
  /* Het detail leest onder het slot omdat een SSE eerder kan aankomen dan de
     lokale LISTEN/NOTIFY-cache. De overzichtslijst blijft goedkoop; de SSE
     draagt daarvoor al een veilige samenvatting. */
  const mijn = (key, kamerId) => kamerId
    ? metActueleStaat(() => mijnBinnen(key, kamerId))
    : mijnBinnen(key, null);
  return { maak, deelnemen, roteerCode, intrekCode, kiesRol, start, actie, bedien, mijn };
};
