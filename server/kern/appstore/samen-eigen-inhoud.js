'use strict';

/* De eigen uitgang blijft open na verlies van installatie, uitnodiging of
   machtiging. Zij leest en wist uitsluitend de ingelogde auteursinhoud; de
   actuele publicatiepoort beslist alleen over delen en andermans inhoud. */
function maakEigenInhoud({ app, staat, toon, nee, save, boek, mediaVan }) {
  if (mediaVan === undefined) mediaVan = () => [];
  const eigen = (s, key, id) => s.bijdragen.find(b => b.key === key && b.id === id);
  function annuleer(key, sleutel, id) {
    const a = app(sleutel); if (!key || !a) return nee();
    const s = staat(a), p = s.voorstellen.find(p => p.id === id);
    if (p && p.key !== key) return nee();
    if (p) { s.voorstellen = s.voorstellen.filter(x => x !== p); save(); }
    return { status: 200, ok: true };
  }
  function mijn(key, sleutel) {
    const a = app(sleutel); if (!key || !a) return { status: 200, bijdragen: [], voorstellen: [], meldingen: [], blokkades: [], media: [] };
    const s = staat(a, true);
    return { status: 200, media: mediaVan(key, sleutel), bijdragen: s.bijdragen.filter(b => b.key === key).map(b => toon(b, key)),
      voorstellen: s.voorstellen.filter(p => p.key === key).map(({ id, tekst, tot, mediaIds }) => ({ id, tekst, tot, mediaIds: mediaIds || [] })),
      meldingen: s.meldingen.filter(m => m.key === key).map(({ id, bijdrage, reden, stand, antwoord }) => ({ id, bijdrage, reden, stand, antwoord })),
      blokkades: s.blokkades.filter(x => x.key === key).map(x => x.auteur) };
  }
  function wis(key, sleutel, id) {
    const a = app(sleutel); if (!key || !a) return nee();
    const s = staat(a), b = eigen(s, key, id); if (!b) return nee();
    if (b.stand !== 'gewist') { b.tekst = ''; b.stand = 'gewist'; b.reden = null; b.bezwaar = null; b.revisie++; s.volgnummer++;
      s.meldingen.filter(m => m.bijdrage === b.id).forEach(m => { m.stand = 'inhoud-gewist'; m.reden = ''; m.antwoord = 'De auteur heeft de inhoud gewist.'; });
      boek('app-inhoud-gewist', sleutel, null, { bijdrage: b.id }); save(); }
    return { status: 200, ok: true };
  }
  function wisGedeeldeLidgegevens(key, sleutel) {
    const a = app(sleutel); if (!key || !a) return;
    const s = staat(a); s.bijdragen.filter(b => b.key === key).forEach(b => wis(key, sleutel, b.id));
    s.voorstellen = s.voorstellen.filter(p => p.key !== key);
    s.meldingen = s.meldingen.filter(m => m.key !== key); s.blokkades = s.blokkades.filter(b => b.key !== key); s.volgnummer++; save();
  }
  return { annuleer, mijn: (key, sleutel) => JSON.parse(JSON.stringify(mijn(key, sleutel))), wis, wisLid: wisGedeeldeLidgegevens };
}
module.exports = { maakEigenInhoud };
