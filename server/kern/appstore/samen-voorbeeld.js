'use strict';

/* Hetzelfde werkende voorbeeld voor het uitgeversbureau en rtg new --samen. */
function voorbeeld(sleutel = 'samen-bouwen') {
  return { revisie: 0, manifest: { sleutel, naam: 'Samen bouwen', versie: '0.1.0', categorie: 'leven', publicatie: 'prive',
    uitleg: 'Deel een idee met gebruikers van deze app, lees reacties en houd zelf controle over je inhoud.',
    machtigingen: [{ id: 'samen.deelnemen', doel: 'samen-bouwen' }, { id: 'media.eigen', doel: 'media-maken' }] },
  bestanden: [
    { pad: 'index.html', inhoud: '<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Samen bouwen</title></head><body><main><h1>Samen bouwen</h1><p>Een eigen ruimte voor ideeën. RTG vraagt bevestiging voordat je iets deelt.</p><section id="deel"><label>Jouw bijdrage<textarea id="tekst" maxlength="4096" required></textarea></label><button disabled type="button">Voorstel bekijken</button></section><section><button disabled type="button" id="foto">Foto kiezen via RTG</button><button disabled type="button" id="zonder-foto" hidden>Foto losmaken</button><p id="fotostand"></p></section><p id="status" role="status"></p><button disabled id="live" type="button">Live volgen</button><button disabled id="ververs" type="button">Bijdragen verversen</button><button disabled id="mijn" type="button">Mijn inhoud en meldingen</button><div id="bijdragen"></div><button disabled id="volgende" type="button" hidden>Oudere bijdragen</button></main><script src="app.js"></script></body></html>' },
    { pad: 'app.js', inhoud: `'use strict';
const vak = document.getElementById('bijdragen'), status = document.getElementById('status');
let verzoekId = null, verzoekTekst = null, volgende = null, mediaId = null, live = 0, cursor = null;
const meld = e => { status.textContent = e.message || String(e); };
const knop = (el, tekst, doe) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = tekst; b.addEventListener('click', () => Promise.resolve().then(doe).catch(meld)); el.append(b); };
async function laad(voor) {
  const d = await RTG.roep('samen.lijst', voor ? { voor } : {}); toon(d);
}
function toon(d) {
  const redenen = new Map(Array.from(vak.querySelectorAll('textarea[data-bijdrage]'), el => [el.dataset.bijdrage, el.value]));
  vak.replaceChildren(); cursor = d.cursor;
  volgende = d.volgende; document.getElementById('volgende').hidden = !volgende;
  for (const b of d.bijdragen) {
    const el = document.createElement('section'), p = document.createElement('p'); p.textContent = b.tekst; el.append(p);
    for (const m of b.media || []) {
      if (m.stand !== 'klaar') { const weg = document.createElement('p'); weg.textContent = 'Foto gewist of in verwerking'; el.append(weg); continue; }
      knop(el, 'Foto bekijken: ' + m.alt, async () => { const r = await RTG.roep('media.lees', { id: m.id }); const img = document.createElement('img'); img.src = r.dataUrl; img.alt = r.media.alt; img.width = Math.min(480, r.media.width); el.append(img); });
    }
    if (b.vanMij) { const details = document.createElement('details'), kop = document.createElement('summary'); kop.textContent = 'Mijn bijdrage wissen'; details.append(kop);
      knop(details, 'Definitief wissen', async () => { await RTG.roep('samen.wis', { id: b.id }); await laad(); }); el.append(details); }
    else {
      const label = document.createElement('label'), reden = document.createElement('textarea'); label.textContent = 'Reden van melding'; reden.maxLength = 1000; reden.dataset.bijdrage = b.id; reden.value = redenen.get(b.id) || ''; label.append(reden); el.append(label);
      knop(el, 'Melden', async () => { await RTG.roep('samen.meld', { id: b.id, reden: reden.value }); meld('Gemeld. Volg het antwoord bij Mijn inhoud en meldingen.'); });
      knop(el, 'Deze auteur blokkeren', async () => { await RTG.roep('samen.blokkeer', { auteur: b.auteur, aan: true }); await laad(); });
    }
    vak.append(el);
  }
  if (!d.bijdragen.length) vak.textContent = 'Er zijn nog geen zichtbare bijdragen.';
}
document.querySelector('#deel button').addEventListener('click', async e => {
  const b = e.currentTarget; b.disabled = true;
  const tekst = document.getElementById('tekst').value;
  const inhoud = JSON.stringify([tekst, mediaId]);
  if (verzoekTekst !== inhoud || !verzoekId) { verzoekId = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join(''); verzoekTekst = inhoud; }
  try { const r = await RTG.roep('samen.voorstel', { tekst, verzoekId, mediaIds: mediaId ? [mediaId] : [] });
    if (r.geplaatst) { document.getElementById('tekst').value = ''; verzoekId = null; mediaId = null; document.getElementById('fotostand').textContent = ''; document.getElementById('zonder-foto').hidden = true; meld('Gedeeld na jouw bevestiging.'); await laad(); }
    else meld('Niet gedeeld. Je tekst staat nog in het invoerveld.');
  } catch (f) { meld(f); } finally { b.disabled = false; }
});
document.getElementById('ververs').addEventListener('click', () => laad().catch(meld));
document.getElementById('volgende').addEventListener('click', () => { stopLive(); laad(volgende).catch(meld); });
document.getElementById('mijn').addEventListener('click', async () => {
  stopLive();
  try { const r = await RTG.roep('samen.mijn'); vak.replaceChildren(); document.getElementById('volgende').hidden = true;
    for (const m of r.meldingen) { const p = document.createElement('p'); p.textContent = m.stand + ': ' + (m.antwoord || 'Wacht op beoordeling'); vak.append(p); }
    for (const auteur of r.blokkades) knop(vak, 'Blokkade opheffen', async () => { await RTG.roep('samen.blokkeer', { auteur, aan: false }); await laad(); });
    for (const b of r.bijdragen) { const p = document.createElement('p'); p.textContent = (b.tekst || 'Inhoud gewist') + ' · ' + b.stand + (b.reden ? ' · ' + b.reden : ''); vak.append(p); }
    meld('Je kunt ook via de App Store eigen inhoud exporteren, wissen of bezwaar maken.');
  } catch (e) { meld(e); }
});
function stopLive() { live++; document.getElementById('live').textContent = 'Live volgen'; }
document.getElementById('foto').addEventListener('click', async () => {
  try { const r = await RTG.roep('media.kies'); mediaId = r.media.id; document.getElementById('fotostand').textContent = r.media.alt + ' · ' + r.media.stand; document.getElementById('zonder-foto').hidden = false; }
  catch (e) { meld(e); }
});
document.getElementById('zonder-foto').addEventListener('click', () => { mediaId = null; document.getElementById('fotostand').textContent = 'Losgemaakt. De foto blijft van jou; wissen kan via Mijn gedeelde inhoud in de App Store.'; document.getElementById('zonder-foto').hidden = true; });
document.getElementById('live').addEventListener('click', async () => {
  const knop = document.getElementById('live');
  if (knop.textContent === 'Live stoppen') { stopLive(); return; }
  const ronde = ++live; knop.textContent = 'Live stoppen';
  try { await laad(); while (ronde === live) { const r = await RTG.roep('samen.wacht', { na: cursor }); if (ronde !== live) return; if (r.gewijzigd) toon(r); } }
  catch (e) { if (ronde === live) { vak.replaceChildren(); stopLive(); meld(e); } }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) stopLive(); });
document.querySelectorAll('button').forEach(b => { b.disabled = false; });
laad().catch(meld);
` }
  ] };
}
module.exports = { voorbeeld };
