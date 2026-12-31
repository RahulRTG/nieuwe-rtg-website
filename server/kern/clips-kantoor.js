/* Kern-deel "clips-kantoor": melden vanuit de feed en wat het kantoor ermee
   doet (de lijst zien, een kaart weghalen). Het beeld zelf stond nooit bij
   RTG; weghalen is de kaart, de reacties en de meldingen erover. Krijgt de
   gedeelde stukken van ./clips.js. */
module.exports = ({ bronnen, save, schoon, codenaamVan, sseToOffice, eigen, lijsten, clipMet, id, nu, aanwezigheid }) => {
  function meld(key, cid, reden) {
    lijsten();
    const c = clipMet(cid); if (!c) return { status: 404, error: 'Clip niet gevonden.' };
    eigen.bak('clipsMeldingen').push({ id: id(), clipId: c.id, titel: c.titel, maker: codenaamVan(c.key),
      van: codenaamVan(key), reden: schoon(reden, 300) || 'Geen reden opgegeven', at: nu() });
    /* Geen kap hier: die draait in het onderhoud (kern/kappen.js, houd 200).
       Een kap in het verzoek houdt een weigering van de begroting in stand. */
    save(); sseToOffice('sync', { scope: 'clips' });
    return { status: 200, ok: true };
  }
  function clipMeldingenVoorKantoor() {
    lijsten();
    return { status: 200, meldingen: eigen.bak('clipsMeldingen').slice(-50).reverse().map(({ dossier, ...m }) => m),
      totaal: eigen.bak('clips').length };
  }
  // kantoor haalt de kaart weg; het beeld zelf stond nooit bij RTG
  function officeVerwijder(cid) {
    lijsten();
    const c = clipMet(cid); if (!c) return { status: 404, error: 'Clip niet gevonden.' };
    eigen.zetBak('clips', eigen.bak('clips').filter(x => x.id !== c.id));
    delete eigen.bak('clipsReacties')[c.id];
    eigen.zetBak('clipsMeldingen', eigen.bak('clipsMeldingen').filter(m => m.clipId !== c.id));
    aanwezigheid.delete(c.id);
    save();
    return { status: 200, ok: true };
  }

  /* Voor de wachtrij van de Ledenbalie (./moderatie-media.js). De kaart gaat met haar
     reacties uit de lijsten en in het dossier; terugzetten legt precies dat weer neer. */
  bronnen.set('clip', { naam: 'RTG Clips', scherm: '/apps/clips.html', rijen: () => eigen.kijk('clipsMeldingen'), idVan: m => m.clipId,
    item: cid => { const c = eigen.kijk('clips').find(x => x.id === cid); return c ? { key: c.key, codenaam: codenaamVan(c.key), tekst: c.titel } : null; },
    haal(cid) {
      const c = clipMet(cid), reacties = eigen.bak('clipsReacties')[cid] || null;
      eigen.zetBak('clips', eigen.bak('clips').filter(x => x.id !== cid));
      delete eigen.bak('clipsReacties')[cid]; aanwezigheid.delete(cid);
      return { clip: c, reacties };
    },
    zet({ clip, reacties }) {
      if (clipMet(clip.id)) return true;
      eigen.bak('clips').push(clip);
      if (reacties) eigen.bak('clipsReacties')[clip.id] = reacties;
      return true;
    },
    wis() { /* het beeld zelf stond nooit bij RTG */ } });

  return { meld, officeLijst: clipMeldingenVoorKantoor, officeVerwijder };
};
