'use strict';
const V = require('./praktijk-vorm');
const B = require('./overdracht-bron');
const { werkVeld, werkFeit } = require('./gebeurtenis');
/* Een ja telt alleen als eigen veld van de invoer: een akkoord, capaciteit of getest die als gewoon veld of
   als getter ERBIJ hangt aan Object.prototype, is geen bevestiging (getoetst bij voorstellen en bij aannemen). */
const zegtJa = (b, k) => Object.hasOwn(b, k) && b[k] === true;
module.exports = ({ rid, nu, dag }) => {
  function bevoegd(g, b) {
    const t = V.pak(g.w.taken, b.taakId);
    if (!t) return V.fout('Taak niet gevonden.', 404);
    if (['voorstellen', 'koppelen'].includes(b.handeling)) return B.beheer(g) && g.rechten.includes('kennis') ? null :
      { ...V.fout('Persoonlijke personeels-, project- en kennisrechten zijn nodig.', 403), recht: 'mens+project+kennis' };
    const o = t.overdracht?.id === b.overdrachtId ? t.overdracht : (t.overdrachtHistorie || []).find(h => h.overdrachtId === b.overdrachtId);
    if (!o) return V.fout('Overdracht niet gevonden.', 404);
    const zelf = o.naarId === g.l.id;
    if ((['aannemen', 'herbevestigen'].includes(b.handeling) && !zelf) || (!zelf && !B.beheer(g)))
      return { ...V.fout('Alleen de aangewezen vervanger mag accepteren. Beheer kan intrekken of teruggeven.', 403), recht: 'project' };
    if (['aannemen', 'herbevestigen'].includes(b.handeling)) {
      const a = V.pak(g.w.kennis, o.artikelId);
      if (!a || !B.kennisMag(g, a) || !B.vereist(g.w, t, a).every(r => g.rechten.includes(r)))
        return { ...V.fout('Uw huidige rechten geven geen toegang tot taak en werkinstructie.', 403), recht: 'kennis' };
    }
    return null;
  }
  function wijzig(g, b) {
    const geweigerd = bevoegd(g, b); if (geweigerd) return geweigerd;
    const w = g.w, t = V.pak(w.taken, b.taakId), vandaag = dag(), reden = V.tekst(b.toelichting, 500);
    if (!reden || !zegtJa(b, 'akkoord')) return V.fout('Noteer de werkafspraak of proef en bevestig uw handeling.');
    if (b.versie !== (t.overdrachtVersie || 0) || b.bron !== B.bron(w, t)) return V.fout('Het werk is gewijzigd. Vernieuw eerst.', 409);
    if ((t.overdrachtHistorie || []).length >= 100) return V.fout('De bewaarlimiet voor overdrachten van deze taak is bereikt.', 429);
    let o = t.overdracht, afsluiten = false;
    const ctx = { actor: g.l.id, reden, bron: 'werk/overdracht' };
    if (b.handeling === 'koppelen') {
      if (o || t.wieId || !B.open(t) || t.externeAfspraak) return V.fout('Alleen open interne taken zonder persoons-id kunnen hier worden gekoppeld.', 409);
      const l = V.pak(w.leden, b.vanId);
      const fouten = B.toegang(l, B.vereist(w, t), { van: vandaag, tot: vandaag }, vandaag);
      if (fouten.length) return V.fout(fouten.join(' '), 409);
      werkVeld(w, 'taak', t, { wie: l.naam, wieId: l.id }, ctx);
      t.overdrachtVersie = (t.overdrachtVersie || 0) + 1;
      return { ok: true, taakId: t.id, versie: t.overdrachtVersie };
    }
    if (b.handeling === 'voorstellen') {
      const v = B.venster(b); if (v.error) return v;
      if (v.tot < vandaag) return V.fout('De overdracht moet vandaag of later eindigen.');
      if (o) return V.fout('Er loopt al een overdracht. Handel die eerst af.', 409);
      if (!B.open(t) || t.externeAfspraak) return V.fout('Alleen open interne taken kunnen hier worden overgedragen.', 409);
      if (!t.wieId || !V.pak(w.leden, t.wieId)) return V.fout('De uitvoerder is niet met een persoons-id verbonden. Controleer eerst de planning.', 409);
      if (t.wieId === b.naarId) return V.fout('Kies een andere vervanger.');
      const a = V.pak(w.kennis, b.artikelId);
      if (!B.kennisMag(g, a)) return { ...V.fout('Kies een kennisartikel waarvoor u toegang heeft.', 403), recht: 'kennis' };
      o = { id: rid(10), stand: 'voorgesteld', vanId: t.wieId, vanNaam: t.wie, naarId: b.naarId,
        naarNaam: V.pak(w.leden, b.naarId)?.naam || '', ...v, artikelId: a.id, artikelVersie: a.versie,
        instructie: reden, bron: B.bron(w, t, a), door: g.l.id, at: nu() };
      const fouten = B.controle(w, t, o, vandaag); if (fouten.length) return V.fout(fouten.join(' '), 409);
      t.overdracht = o;
    } else {
      if (!o || o.id !== b.overdrachtId) return V.fout('Deze overdracht is niet meer actueel.', 409);
      if (!Object.hasOwn(b, 'confirmationDigest') || typeof b.confirmationDigest !== 'string' ||
          !/^[a-f0-9]{64}$/.test(b.confirmationDigest))
        return { ...V.fout('Bekijk en bevestig eerst de actuele overdracht.', 428), code: 'HANDOFF_CONFIRMATION_REQUIRED' };
      if (b.confirmationDigest !== B.bevestiging(w, t, b.handeling))
        return { ...V.fout('De getoonde overdracht is gewijzigd. Bekijk en bevestig haar opnieuw.', 409), code: 'HANDOFF_CONFIRMATION_CHANGED' };
      if (['aannemen', 'herbevestigen'].includes(b.handeling)) {
        if (o.stand !== (b.handeling === 'aannemen' ? 'voorgesteld' : 'actief')) return V.fout('Deze stap past niet bij de overdracht.', 409);
        const fouten = B.controle(w, t, o, vandaag).filter(s => b.handeling !== 'herbevestigen' || !s.startsWith('De bron is na acceptatie'));
        if (fouten.length) return V.fout(fouten.join(' '), 409);
        if (!zegtJa(b, 'capaciteit') || !zegtJa(b, 'getest')) return V.fout('Bevestig uw beschikbare inzet en de uitgevoerde proef met de werkinstructie.');
        werkVeld(w, 'taak', t, { wie: g.l.naam, wieId: g.l.id }, ctx);
        o.stand = 'actief'; o.aanvaard = { door: g.l.id, at: nu(), proef: reden, capaciteit: true, getest: true };
        o.aanvaardBron = B.bron(w, t, V.pak(w.kennis, o.artikelId));
      } else if (b.handeling === 'intrekken' && o.stand === 'voorgesteld') {
        o.stand = 'ingetrokken'; afsluiten = true;
      } else if (b.handeling === 'teruggeven' && o.stand === 'actief') {
        if (t.wieId !== o.naarId) return V.fout('De uitvoerder is elders gewijzigd. Overschrijf die keuze niet.', 409);
        const l = V.pak(w.leden, o.vanId), a = V.pak(w.kennis, o.artikelId);
        const fouten = B.toegang(l, B.vereist(w, t, a), { van: vandaag, tot: vandaag }, vandaag);
        if (fouten.length) return V.fout('Teruggave kan nog niet: ' + fouten.join(' '), 409);
        werkVeld(w, 'taak', t, { wie: l.naam, wieId: l.id }, ctx);
        o.stand = 'teruggegeven'; afsluiten = true;
      } else if (b.handeling === 'afronden' && o.stand === 'actief' && !B.open(t)) {
        o.stand = 'afgerond'; afsluiten = true;
      } else return V.fout('Kies een geldige stap bij deze overdracht.', 409);
    }
    t.overdrachtVersie = (t.overdrachtVersie || 0) + 1;
    // Elke historische gebeurtenis heeft een eigen rij-id. De opslag ordent
    // arrays op id; hetzelfde overdracht-id zou oudere stappen verdringen.
    (t.overdrachtHistorie || (t.overdrachtHistorie = [])).push(JSON.parse(JSON.stringify({ ...o, id: rid(10), overdrachtId: o.id, handeling: b.handeling,
      toelichting: reden, door: g.l.id, at: nu(), versie: t.overdrachtVersie })));
    werkFeit(w, 'taak', t.id, 'overdracht-' + b.handeling, ctx, { overdrachtId: o.id, vanId: o.vanId, naarId: o.naarId, versie: t.overdrachtVersie });
    const overdrachtId = o.id;
    if (afsluiten) t.overdracht = null;
    return { ok: true, taakId: t.id, overdrachtId, versie: t.overdrachtVersie };
  }
  return { bevoegd, wijzig };
};
