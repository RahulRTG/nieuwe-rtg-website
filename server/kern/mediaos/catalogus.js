/* Media OS: een leesprojectie van muziek, video, clips en live (STAGE.md).
   Elke rij komt opnieuw uit de bron; hier staan geen bronkopieën. Id's zijn
   <vorm>:<domein-id>; uploads gebruiken track:bestand:<id>, Klankwerk behoudt
   track:<uitgave-id>. Geen populariteitsrangorde en geen oneindige lijst. */
'use strict';

const VORMEN = { __proto__: null, track: 'Muziek', video: 'Video', clip: 'Korte video', live: 'Live' };
const vanAudiobestand = require('./audiobestand');

/* Het id is één string zodat hij door een URL, een bibliotheekrij en een
   chatbericht kan reizen. Splitsen doen we op de EERSTE dubbele punt: een
   domein-id mag er zelf een bevatten zonder dat de vorm zoekraakt. */
const stukId = (vorm, id) => vorm + ':' + id;
function deelId(sid) {
  const s = String(sid || '');
  const i = s.indexOf(':');
  if (i < 1) return null;
  const vorm = s.slice(0, i), id = s.slice(i + 1);
  if (!VORMEN[vorm] || !id) return null;
  return { vorm, id };
}

function maakCatalogus({ bronnen }) {
  /* Elke bron mag WEIGEREN (Podium doet dat bij een niet-geverifieerd of niet
     18+-account) of stuk zijn. Dat verdwijnt hier niet stil (regel 5): de
     wereld draagt een lijst `buiten` met de vorm en de reden erbij, en het
     scherm zet die eronder. Een lege FLOW omdat er niets is, en een lege FLOW
     omdat u er niet bij mag, zijn twee verschillende dingen. */
  function haal(fn) {
    let r;
    try { r = fn(); } catch (e) { return { rijen: [], reden: 'Deze bron gaf een fout: ' + (e && e.message ? e.message : 'onbekend') }; }
    if (!r || r.error) return { rijen: [], reden: (r && r.error) || 'Deze bron gaf niets terug.' };
    return { rijen: r, reden: null };
  }

  const { vanTrack, vanVideo, vanClip, vanLive } = require('./stukbeelden')({ stukId, VORMEN });

  /* ---- alles ophalen en normaliseren ----
     `sess` gaat mee omdat het Klankwerk zijn zaal op een sessie opvraagt en de
     rest op een sleutel; dat verschil wordt hier opgevangen en gaat niet verder
     de Media OS in. */
  function alles(sess) {
    const key = sess.key;
    const buiten = [];
    const uit = [];

    const m = haal(() => bronnen.tracks(sess));
    if (m.reden) buiten.push({ vorm: 'track', vormNaam: VORMEN.track, reden: m.reden });
    else for (const u of (m.rijen.uitgaven || [])) uit.push(vanTrack(u, key));

    if (bronnen.audiobestanden) {
      const a = haal(() => bronnen.audiobestanden(sess));
      if (a.reden) buiten.push({ vorm: 'track', vormNaam: 'Audiobestanden', reden: a.reden });
      else for (const u of (a.rijen.nummers || [])) uit.push(vanAudiobestand(u));
    }

    const t = haal(() => bronnen.videos(key));
    if (t.reden) buiten.push({ vorm: 'video', vormNaam: VORMEN.video, reden: t.reden });
    else {
      /* DE VOLGORDE HIER IS GEDRAG. Een eigen video staat OOK in "nieuw" (op
         uw eigen kanaal bent u geen abonnee), en het ontdubbelen onderaan
         houdt de EERSTE kopie. Staat het eigen kanaal dus niet vooraan, dan
         wint de anonieme kopie en ziet een maker zijn eigen werk als dat van
         een vreemde. Toets 2b zakt daarop.

         En: een kaart waar de bytes nog niet op staan hoort niet in een wereld
         met een speelknop. Alleen het eigen kanaal toont zulke kaarten; dat
         filter kan pas bestaan sinds het Theater `klaar` meestuurt. */
      for (const v of ((t.rijen.mijn || {}).videos || [])) if (v.klaar) uit.push(vanVideo(v, key, false, true));
      for (const v of (t.rijen.abonnementen || [])) uit.push(vanVideo(v, key, true, false));
      for (const v of (t.rijen.nieuw || [])) uit.push(vanVideo(v, key, false, false));
    }

    const c = haal(() => bronnen.clips(key));
    if (c.reden) buiten.push({ vorm: 'clip', vormNaam: VORMEN.clip, reden: c.reden });
    else {
      for (const x of (c.rijen.clips || [])) uit.push(vanClip(x, key));
      for (const x of (c.rijen.mijn || [])) uit.push(vanClip(x, key));
    }

    const p = haal(() => bronnen.live(key));
    if (p.reden) buiten.push({ vorm: 'live', vormNaam: VORMEN.live, reden: p.reden });
    else for (const k of (p.rijen.kanalen || [])) uit.push(vanLive(k, key));

    // dubbelen eruit: een eigen video staat zowel in "nieuw" als in "mijn"
    const gezien = new Set();
    const rijen = uit.filter(s => (gezien.has(s.id) ? false : (gezien.add(s.id), true)));
    return { rijen, buiten };
  }

  return { alles, vanTrack, vanVideo, vanClip, vanLive, stukId, deelId, VORMEN };
}

module.exports = { maakCatalogus, stukId, deelId, VORMEN };
