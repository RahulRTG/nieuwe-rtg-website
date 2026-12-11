/* Vooruitblik op uitdiensttreding binnen de rechten van de lezer.
   Open werk, afhankelijkheden en onzekere naamkoppelingen blijven expliciet. */
'use strict';
module.exports = ({ eigenVeld, leeg, open, bijHem }) => {
  /* ---------- iemand gaat uit dienst ---------- */
  function lidWeg(w, rechten, lidId) {
    const l = eigenVeld(w.leden || {}, lidId);
    if (!l) return { error: 'Dat lid kennen we niet.', status: 404 };
    const mag = (r) => rechten === true || rechten.includes(r);
    const raakt = [];
    const blijftOpen = [];

    if (mag('mens')) {
      raakt.push({ soort: 'lid', aantal: 1, wat: l.naam + ' verliest zijn sleutel en zijn rollen (' +
        ((l.rollen || []).map(r => r.id).join(', ') || 'geen') + ')' });
    }

    if (mag('project')) {
      const vanHem = leeg(w.taken).filter(t => open(t) && bijHem(t, l, 'wie'));
      raakt.push({ soort: 'taak', aantal: vanHem.length, wat: 'staan op zijn naam en zijn niet af' });
      if (vanHem.length) blijftOpen.push({ soort: 'taak', aantal: vanHem.length,
        wat: 'zonder eigenaar', voorbeelden: vanHem.slice(0, 5).map(t => t.titel) });

      /* De echte pijn zit een stap verder: taken van ANDEREN die wachten op een
         taak van hem. Die staan stil zonder dat iemand ziet waarom. */
      const zijnIds = new Set(vanHem.map(t => t.id));
      const wachtend = leeg(w.taken).filter(t => open(t) && (t.wachtOp || []).some(x => zijnIds.has(x)));
      if (wachtend.length) blijftOpen.push({ soort: 'taak', aantal: wachtend.length,
        wat: 'van anderen, wachtend op werk dat nu geen eigenaar heeft',
        voorbeelden: wachtend.slice(0, 5).map(t => t.titel) });
    }

    if (mag('service')) {
      /* De behandelaar is `wie`, niet `door` -- `door` is wie de melding
         AANMAAKTE, en dat is meestal de servicebalie en niet de eigenaar. Een
         ticket heet `onderwerp` en niet `titel`. */
      const tickets = leeg(w.tickets).filter(t => t.status !== 'gesloten' && bijHem(t, l, 'wie'));
      if (tickets.length) blijftOpen.push({ soort: 'ticket', aantal: tickets.length,
        wat: 'open, en hij was de behandelaar', voorbeelden: tickets.slice(0, 5).map(t => t.onderwerp) });
    }

    if (mag('kennis')) {
      /* Een kennisartikel draagt alleen een eigenaarsNAAM en geen id (kennis.js
         gebruikt zetWie() niet). Dit is dus de naamgok uit wieis.js, en dat
         staat met `opNaam` in het antwoord in plaats van dat het verzwegen
         wordt: twee mensen die Pia heten leveren hier elkaars artikelen op. */
      const artikelen = leeg(w.kennis).filter(a => a.eigenaar === l.naam && !a.vervallen);
      if (artikelen.length) blijftOpen.push({ soort: 'kennisartikel', aantal: artikelen.length,
        wat: 'hebben hem als eigenaar; zonder eigenaar veroudert een artikel ongemerkt',
        opNaam: true, voorbeelden: artikelen.slice(0, 5).map(a => a.titel) });
    }

    if (mag('besluit')) {
      const stemmend = leeg(w.besluiten).filter(b => b.status === 'stemmen' &&
        !(b.stemmen || []).some(s => s.wieId === l.id || s.door === l.naam));
      if (stemmend.length) blijftOpen.push({ soort: 'besluit', aantal: stemmend.length,
        wat: 'in stemming waar hij nog niet heeft gestemd', voorbeelden: stemmend.slice(0, 5).map(b => b.titel) });
    }

    return { ok: true, wijziging: 'lid.uit-dienst', over: { soort: 'lid', id: l.id, naam: l.naam }, raakt, blijftOpen };
  }

  return { lidWeg };
};
