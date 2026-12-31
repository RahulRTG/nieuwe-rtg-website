/* RTG Theater, deelbestand "zaal": WAT DE KIJKER ZIET EN DOET.

   De zaal is chronologisch en gecureerd: abonnementen bovenaan, daarna wat er
   het laatst bij kwam. Geen algoritmische aanbevelingen, geen autoplay, geen
   oneindige feed -- dat is een keuze en geen gebrek.

   Wat hier ook staat: abonneren, reageren en melden. Bij die laatste twee zit
   de deur van de INTERNE bibliotheek (./zaak.js) erin: een interne video
   bestaat niet voor wie er niet werkt, ook niet om op te reageren of over te
   klagen. Zo staat die grens overal waar een video wordt aangeraakt, en niet
   alleen in de lijst.

   Krijgt de gedeelde ctx van kern/theater/index.js. */
'use strict';
const { eigenVeld } = require('../util');

module.exports = (ctx) => {
  const { save, schoon, id, nu, lijsten, kanaalVan, kanaalMet, videoMet, videoBeeld,
    eigenBeeld, codenaamVan, sseToOffice, notify, tussen, zaak, GENRES, REACTIES_MAX, MAX_VIDEO_MB } = ctx;
  const T = ctx.opslag; // ./opslag.js

  function zaal(key) {
    lijsten();
    /* De openbare zaal, en INTERNE kanalen horen daar niet in. Die grens staat
       hier, op de plek waar de lijst wordt gemaakt -- niet in de app, want dan
       zou elke volgende lezer hem opnieuw moeten onthouden. */
    const rijen = T.bak('theaterVideos').filter(v => {
      const k = kanaalMet(v.kanaalId);
      return v.klaar && k && k.status === 'goedgekeurd' && !k.zaakCode && !tussen(key, v.key);
    }).map(videoBeeld).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const mijnAbb = new Set(T.bak('theaterKanalen').filter(k => (k.volgers || []).includes(key)).map(k => k.id));
    const eigen = kanaalVan(key);
    return { status: 200, kwaliteit: 'Origineel beeld, tot 4K: wij hercomprimeren niets.',
      abonnementen: rijen.filter(v => mijnAbb.has(v.kanaalId)),
      nieuw: rijen.filter(v => !mijnAbb.has(v.kanaalId)).slice(0, 40),
      mijn: eigen ? eigenBeeld(eigen) : null, genres: GENRES, maxMb: MAX_VIDEO_MB };
  }
  function abonneer(key, kid, aan) {
    const k = kanaalMet(kid); if (!k || k.status !== 'goedgekeurd' || (aan !== false && tussen(key, k.key))) return { status: 404, error: 'Kanaal niet gevonden.' };
    k.volgers = (k.volgers || []).filter(x => x !== key);
    if (aan !== false) k.volgers.push(key);
    save();
    return { status: 200, ok: true, volg: aan !== false };
  }

  /* ---- reacties en melden (op codenaam, begrensd) ---- */
  /* `idem` (19 oktober 2026): een dubbele tik of een herhaling na een
     afgebroken verbinding zette de reactie er twee keer (voltooiproef
     Theater). Dezelfde sleutel van dezelfde codenaam bij deze video is
     dezelfde reactie; de sleutel gaat niet mee naar de lezer. */
  function reactie(key, vid, tekst, idem) {
    const v = videoMet(vid); if (!v || !v.klaar) return { status: 404, error: 'Video niet gevonden.' };
    // een interne video bestaat niet voor wie er niet werkt -- ook niet om op te reageren
    if (!zaak.zaakMagVideo(key, v) || tussen(key, v.key)) return { status: 404, error: 'Video niet gevonden.' };
    tekst = schoon(tekst, 300); if (!tekst) return { status: 400, error: 'Lege reactie.' };
    const R = T.bak('theaterReacties'); const rij = R[vid] = R[vid] || [];
    const sleutel = typeof idem === 'string' && idem.trim() ? idem.trim().slice(0, 80) : null;
    const al = sleutel && rij.find(x => x.codenaam === codenaamVan(key) && x.idem === sleutel);
    if (al) return { status: 200, ok: true, reactie: { codenaam: al.codenaam, tekst: al.tekst, at: al.at } };
    const r = { codenaam: codenaamVan(key), tekst, at: nu(), ...(sleutel ? { idem: sleutel } : {}) };
    rij.push(r); if (rij.length > REACTIES_MAX) R[vid] = rij.slice(-REACTIES_MAX);
    save();
    // de maker hoort dat er iets staat, niet wat; bij zijn eigen reactie niet
    if (v.key !== key) notify(v.key, { title: 'RTG Theater', body: 'Nieuwe reactie bij "' + v.titel + '".', scope: 'theater' });
    return { status: 200, ok: true, reactie: { codenaam: r.codenaam, tekst: r.tekst, at: r.at } };
  }
  const reacties = vid => ({ status: 200, reacties: (eigenVeld(T.kijk('theaterReacties'), vid) || []).slice(-40)
    .map(x => ({ codenaam: x.codenaam, tekst: x.tekst, at: x.at })) });
  function meld(key, vid, reden) {
    const v = videoMet(vid); if (!v) return { status: 404, error: 'Video niet gevonden.' };
    if (!zaak.zaakMagVideo(key, v)) return { status: 404, error: 'Video niet gevonden.' };
    lijsten();
    T.bak('theaterMeldingen').push({ id: id(), videoId: v.id, titel: v.titel, van: codenaamVan(key),
      reden: schoon(reden, 300) || 'Geen reden opgegeven', at: nu() });
    // een melding die een weggehaalde video bewaart blijft staan: haar bestand staat nog op schijf
    T.zet('theaterMeldingen', T.bak('theaterMeldingen').filter((m, i, r) => i >= r.length - 200 || !!(m.dossier && m.dossier.weg)));
    save(); sseToOffice('sync', { scope: 'theater' });
    return { status: 200, ok: true };
  }

  return { zaal, abonneer, reactie, reacties, meld };
};
