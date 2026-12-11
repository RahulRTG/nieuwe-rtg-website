/* Oproepen en selectie: de vraagzijde van een makerssamenwerking. */
'use strict';
module.exports = ({ db, save, findSupplier, notifySupplier, sseToSupplier, isCreator, creatorInfo, supplierInfo, store, scho, getal, id, nu, CONTENT_SOORTEN }) => {
  /* ---- oproepen: de leverancier roept creators op ---- */
  function oproepPubliek(op, mijnCode) {
    const s = findSupplier(op.supplierCode);
    return {
      id: op.id, titel: op.titel, omschrijving: op.omschrijving, soort: op.soort || null, budget: op.budget || 0,
      open: op.open, at: op.at, van: s ? supplierInfo(s) : { code: op.supplierCode, name: 'onbekend' },
      aantalReacties: (op.reacties || []).length,
      reacties: op.supplierCode === mijnCode ? (op.reacties || []).map(r => { const c = findSupplier(r.creatorCode); return { creatorCode: r.creatorCode, bericht: r.bericht, at: r.at, status: r.status, creator: c ? creatorInfo(c) : { code: r.creatorCode, name: 'onbekend' } }; }) : undefined,
      ikReageerde: (op.reacties || []).some(r => r.creatorCode === mijnCode)
    };
  }
  function plaatsOproep(s, data) {
    store();
    if (isCreator(s)) return { error: 'Een oproep voor creators plaats je als leverancier.' };
    const titel = scho(data.titel, 80);
    if (!titel) return { error: 'Geef de oproep een titel.' };
    const op = {
      id: id('op'), supplierCode: s.code, titel, omschrijving: scho(data.omschrijving, 600),
      soort: CONTENT_SOORTEN.includes(data.soort) ? data.soort : null, budget: Math.round(getal(data.budget, 1e7)),
      open: true, reacties: [], at: nu()
    };
    db.data.creatorOproepen.unshift(op);
    db.data.creatorOproepen = db.data.creatorOproepen.slice(0, 3000);
    save();
    // seed-brede melding naar creators zou hier kunnen; we houden het simpel en
    // laten creators de open oproepen zelf zien.
    return { ok: true, id: op.id };
  }
  function sluitOproep(s, oproepId) {
    store();
    const op = db.data.creatorOproepen.find(x => x.id === oproepId);
    if (!op || op.supplierCode !== s.code) return { error: 'Oproep niet gevonden.' };
    op.open = false; save(); return { ok: true };
  }
  // Open oproepen die een creator kan zien.
  function openOproepen(s, limit) {
    store();
    return db.data.creatorOproepen.filter(op => op.open).slice(0, limit || 100).map(op => oproepPubliek(op, s.code));
  }
  function mijnOproepen(s) {
    store();
    return db.data.creatorOproepen.filter(op => op.supplierCode === s.code).map(op => oproepPubliek(op, s.code));
  }
  // Een creator reageert op een oproep.
  function reageer(creatorS, oproepId, data) {
    store();
    if (!isCreator(creatorS)) return { error: 'Alleen content creators reageren op een oproep.' };
    const op = db.data.creatorOproepen.find(x => x.id === oproepId);
    if (!op || !op.open) return { error: 'Deze oproep staat niet (meer) open.' };
    if (op.reacties.some(r => r.creatorCode === creatorS.code)) return { error: 'U heeft al gereageerd.' };
    op.reacties.push({ creatorCode: creatorS.code, bericht: scho(data.bericht, 400), status: 'open', at: nu() });
    save();
    if (notifySupplier) notifySupplier(op.supplierCode, { icon: 'film', title: 'Reactie op je oproep', body: creatorS.name + ' reageerde op "' + op.titel + '".' });
    if (sseToSupplier) sseToSupplier(op.supplierCode, 'sync', { scope: 'samenwerking' });
    return { ok: true };
  }
  // De leverancier kiest een creator uit de reacties -> samenwerking.
  function kies(s, oproepId, creatorCode) {
    store();
    const op = db.data.creatorOproepen.find(x => x.id === oproepId);
    if (!op || op.supplierCode !== s.code) return { error: 'Oproep niet gevonden.' };
    const r = op.reacties.find(x => x.creatorCode === creatorCode);
    if (!r) return { error: 'Deze creator reageerde niet op de oproep.' };
    // Herhalen na een verloren antwoord verwijst naar dezelfde samenwerking.
    const bestaand = db.data.samenwerkingen.find(x => x.oproepId === op.id && x.naarCode === creatorCode);
    if (bestaand) return { ok: true, id: bestaand.id, herhaald: true };
    if (!op.open) return { error: 'Deze oproep is gesloten.' };
    if (r.status === 'gekozen') return { error: 'Deze oude keuze is al gemaakt; controleer de bestaande samenwerking.' };
    if (db.data.samenwerkingen.length >= 5000) return { error: 'Het samenwerkingsarchief is vol.' };
    r.status = 'gekozen';
    const sw = {
      id: id('sw'), vanCode: s.code, naarCode: creatorCode, initiatiefCreator: false,
      bericht: 'Gekozen voor "' + op.titel + '". ' + (r.bericht || ''), soort: op.soort, budget: op.budget,
      status: 'voorgesteld', at: nu(), uitOproep: true, oproepId: op.id
    };
    db.data.samenwerkingen.unshift(sw);
    save();
    if (notifySupplier) notifySupplier(creatorCode, { icon: 'ster', title: 'Je bent gekozen!', body: s.name + ' koos jou voor "' + op.titel + '".' });
    if (sseToSupplier) sseToSupplier(creatorCode, 'sync', { scope: 'samenwerking' });
    return { ok: true, id: sw.id };
  }

  return { plaatsOproep, sluitOproep, openOproepen, mijnOproepen, reageer, kies };
};
