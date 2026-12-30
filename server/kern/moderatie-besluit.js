/* HET BESLUIT OVER EEN MELDING, MET WAT ER MET HET LID GEBEURT ERBIJ. Hoort bij ./moderatie.js:
   `oordeel` daar beslist over de melding, ./moderatie-maatregel.js over het lid.

   De volgorde is de beveiliging tegen een dubbele tik: eerst of de maatregel mag, dan het besluit
   over de melding (dat kan maar een keer), en pas dan de maatregel zelf. */
'use strict';
module.exports = ({ oordeel, thuis, maatregel, media, bezwaar, persoon, salonPosts, pulsePosts }) => {
  // over wie het gaat; bij Clips, Theater, Podium en Vonk een belofte
  function lidVan(soort, id) {
    if (media.kent(soort)) return media.lidVan(soort, id);
    const m = soort === 'persoon' && persoon(id);
    if (m) return { key: m.doel, codenaam: m.codenaamDoel };
    const p = (soort === 'salon' ? salonPosts() : soort === 'pulse' ? pulsePosts() : []).find(x => String(x.id) === String(id));
    return p ? { key: p.authorKey || p.key, codenaam: p.author || p.codenaam } : null;
  }

  return function beslis(b = {}) {
    const door = String(b.door || '').trim(), reden = String(b.reden || '').trim().slice(0, 300);
    if (!door || reden.length < 10) return oordeel({ ...b, maatregel: null }); // die weigert, met de juiste tekst
    if (b.soort === 'maatregel' && maatregel) {
      const r = maatregel.tweede({ id: b.id, besluit: b.besluit, door, reden });
      if (r) return r;
    }
    if (b.soort === 'gezin' && ['bericht', 'geenbericht'].includes(b.besluit)) return thuis.taak({ id: b.id, besluit: b.besluit, door, reden });
    if (b.soort === 'persoon' && ['gegrond', 'weghalen'].includes(b.besluit) && !b.maatregel) {
      const m = persoon(b.id), weghalen = b.besluit === 'weghalen';
      if (!m) return { status: 409, error: 'Deze melding staat niet meer open.' };
      if (!thuis.isGezin(m)) return { status: 400, error: 'Kies een geldig besluit.' };
      if (weghalen && !thuis.verhaalVan(m)) return { status: 409, error: 'Het verhaal is er niet meer. Kies "Gegrond".' };
      const r = oordeel({ ...b, besluit: 'afgehandeld', gedaan: true });
      return r.ok ? { ...r, besluit: b.besluit, ouder: thuis.gegrond(m, { door, reden, weghalen, betrokken: b.betrokken }) } : r;
    }
    if (!b.maatregel) return oordeel(b);
    if (!maatregel) return { status: 400, error: 'Een maatregel kan hier niet.' };
    if (bezwaar.bezig(b.soort, b.id)) return { status: 409, error: 'Hierover loopt bezwaar. Beslis eerst daarover, zonder nieuwe maatregel.' };
    return Promise.resolve(lidVan(b.soort, b.id)).then(lid => {
      if (!lid) return { status: 409, error: 'Deze melding staat niet meer open, of het lid is er niet meer.' };
      const p = maatregel.plan({ wens: b.maatregel, besluit: b.besluit, door, reden, lid });
      if (p.error) return p;
      return Promise.resolve(oordeel({ ...b, gedaan: true })).then(r => {
        if (!r.ok) return r;
        p.leg(b.soort);
        return { ...r, maatregel: b.maatregel.soort };
      });
    });
  };
};
