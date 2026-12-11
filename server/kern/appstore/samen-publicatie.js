/* De publicatiestap bindt een onveranderlijk voorstel aan actuele toegang.
   Deze module bezit geen tweede opslag: voorstellen en bijdragen blijven bij de app. */
'use strict';
function maakPublicatie({ kern, mag, staat, binding, auteur, toon, nee, fout, nieuwId, hash, GRENS }) {
  const { app, versie, nu, save, distributie, boek } = kern;
  function voorstel(key, sleutel, args = {}) {
    const weigering = mag(key, sleutel); if (weigering) return weigering;
    const tekst = typeof args.tekst === 'string' ? args.tekst.trim() : '';
    if (!tekst || Buffer.byteLength(tekst) > GRENS.tekstBytes) return fout('Deel 1 tot ' + GRENS.tekstBytes + ' bytes tekst.');
    if (typeof args.verzoekId !== 'string' || !/^[a-zA-Z0-9_-]{8,80}$/.test(args.verzoekId)) return fout('Geef een vaste verzoeksleutel van 8 tot 80 letters, cijfers of streepjes.');
    const a = app(sleutel), s = staat(a), v = versie(a.live);
    const bijlagen = kern.appMedia ? kern.appMedia.bijlagen(key, sleutel, args.mediaIds) : { media: [] };
    if (bijlagen.error) return bijlagen;
    const mediaIds = bijlagen.media.map(m => m.id), digest = hash(mediaIds.length ? [tekst, mediaIds] : tekst);
    const bestaand = s.bijdragen.find(b => b.key === key && b.verzoekId === args.verzoekId);
    if (bestaand) return bestaand.digest === digest ? { status: 200, bijdrage: toon(bestaand, key), geplaatst: bestaand.stand !== 'gewist' } : fout('Deze verzoeksleutel hoort bij andere inhoud.', 409);
    const oud = s.voorstellen.find(b => b.key === key && b.verzoekId === args.verzoekId);
    if (oud && oud.digest !== digest) return fout('Deze verzoeksleutel hoort bij andere inhoud.', 409);
    if (oud && Date.parse(oud.tot) > Date.parse(nu()) && oud.versie === v.id && oud.binding === binding(key, sleutel) && oud.toegang === distributie.bewijs(key, sleutel)) return { status: 200, voorstel: projecteer(oud) };
    if (s.bijdragen.length >= GRENS.bijdragen || s.bijdragen.filter(b => b.key === key).length >= GRENS.perLid) return fout('De ruimte voor bijdragen is bereikt. Vraag RTG om beheer van de app.', 409);
    s.voorstellen = s.voorstellen.filter(p => p !== oud && Date.parse(p.tot) > Date.parse(nu()));
    if (s.voorstellen.length >= GRENS.voorstellen || s.voorstellen.filter(p => p.key === key).length >= GRENS.voorstellenPerLid) return fout('Er wachten te veel voorstellen. Probeer het later opnieuw.', 429);
    const p = { id: nieuwId(), key, tekst, digest, mediaIds, app: sleutel, verzoekId: args.verzoekId, versie: v.id,
      publicatie: distributie.stand(a), binding: binding(key, sleutel), toegang: distributie.bewijs(key, sleutel), tot: new Date(Date.parse(nu()) + 600000).toISOString() };
    s.voorstellen.push(p); save(); return { status: 200, voorstel: projecteer(p) };
  }
  function projecteer(p) { return { id: p.id, tekst: p.tekst, media: kern.appMedia?.beschrijf(p.app, p.mediaIds) || [], publicatie: p.publicatie, tot: p.tot,
    publiek: p.publicatie === 'prive' ? 'Huidige en toekomstige toegelaten gebruikers van deze private app en haar moderator.' : 'Gebruikers van deze app en haar moderator.',
    let: 'Alleen de bevestiging in RTG deelt deze inhoud. Ontvangers kunnen een eigen kopie maken.' }; }
  function publiceer(key, sleutel, id) {
    const weigering = mag(key, sleutel); if (weigering) return weigering;
    const a = app(sleutel), s = staat(a), eerder = s.bijdragen.find(b => b.voorstelId === id && b.key === key);
    if (eerder) return { status: 200, bijdrage: toon(eerder, key), geplaatst: eerder.stand !== 'gewist' };
    const p = s.voorstellen.find(p => p.id === id && p.key === key);
    if (!p) return nee();
    if (Date.parse(p.tot) <= Date.parse(nu()) || p.versie !== a.live || p.binding !== binding(key, sleutel) || p.publicatie !== distributie.stand(a) || p.toegang !== distributie.bewijs(key, sleutel)) return fout('Het voorstel of de toegang is veranderd. Maak een nieuw voorstel en bekijk het opnieuw.', 409);
    if (s.bijdragen.length >= GRENS.bijdragen || s.bijdragen.filter(b => b.key === key).length >= GRENS.perLid) return fout('De ruimte voor bijdragen is bereikt.', 409);
    const mediaControle = kern.appMedia?.bijlagen(key, sleutel, p.mediaIds);
    if (mediaControle?.error) return mediaControle;
    const b = { id: nieuwId(), key, app: sleutel, mediaIds: p.mediaIds || [], auteur: auteur(s, key), tekst: p.tekst, digest: p.digest,
      verzoekId: p.verzoekId, voorstelId: p.id, publicatie: p.publicatie, bronVersie: p.versie,
      revisie: 1, stand: 'gedeeld', op: nu(), nummer: ++s.volgnummer };
    s.bijdragen.push(b); s.voorstellen = s.voorstellen.filter(x => x !== p);
    boek('app-inhoud-gedeeld', sleutel, null, { bijdrage: b.id }); save();
    return { status: 200, geplaatst: true, bijdrage: toon(b, key) };
  }
  function annuleer(key, sleutel, id) {
    const a = app(sleutel); if (!key || !a) return nee();
    const s = staat(a), p = s.voorstellen.find(p => p.id === id);
    if (p && p.key !== key) return nee();
    if (p) { s.voorstellen = s.voorstellen.filter(x => x !== p); save(); }
    return { status: 200, ok: true };
  }
  return { voorstel, publiceer, annuleer };
}
module.exports = { maakPublicatie };
