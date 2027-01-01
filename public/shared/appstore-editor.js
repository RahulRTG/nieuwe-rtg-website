/* De eigen bron bewerken en importeren. Code wordt hier nooit uitgevoerd;
   proefkeuring en publicatie gebruiken de bestaande App Store-poort. */
(function () {
  'use strict';
  function bind({ vak, lees, laad, meld, budget, voorbeeldSamen }) {
    if (!vak) return;
    vak.innerHTML = '<details><summary>In de browser bouwen of een eigen project importeren</summary>' +
      '<p>Begin met een werkende basis, pas je bestanden aan en bewaar je project. De proefkeuring controleert je werk. Alleen een beoordeelde versie kan door anderen worden uitgevoerd.</p>' +
      '<button class="knop stil" type="button" data-basis>Nieuw eigen project</button>' +
      (voorbeeldSamen ? '<button class="knop stil" type="button" data-samen-basis>Samenwerkingsapp bouwen</button>' : '') +
      '<label>Eigen project terughalen<input class="veld" type="file" accept=".json" data-import></label>' +
      '<label>Tekstbestand<select class="veld" data-bestand><option value="">Kies eerst een project of map</option></select></label>' +
      '<label>Eigen bron<textarea class="veld vol-tekst" rows="16" spellcheck="false" data-bron></textarea></label>' +
      '<p data-editor-stand role="status">Wijzigingen blijven in dit venster tot je Project bewaren kiest.</p></details>';
    const kies = vak.querySelector('[data-bestand]'), bron = vak.querySelector('[data-bron]');
    const tekst = f => f.codering === 'base64'
      ? new TextDecoder().decode(Uint8Array.from(atob(f.inhoud), c => c.charCodeAt(0))) : f.inhoud;
    function toon() {
      const w = lees(), huidig = kies.value;
      kies.replaceChildren();
      for (const f of w.bestanden.filter(f => /\.(html|js|css|json|svg|txt)$/i.test(f.pad))) {
        const o = document.createElement('option'); o.value = f.pad; o.textContent = f.pad; kies.append(o);
      }
      if ([...kies.options].some(o => o.value === huidig)) kies.value = huidig;
      const f = w.bestanden.find(f => f.pad === kies.value);
      bron.value = f ? tekst(f) : ''; bron.disabled = !f;
    }
    kies.addEventListener('change', toon);
    bron.addEventListener('input', () => {
      const f = lees().bestanden.find(f => f.pad === kies.value);
      if (f) { f.inhoud = bron.value; f.codering = 'tekst'; }
      vak.querySelector('[data-editor-stand]').textContent = 'Gewijzigd in dit venster. Kies Project bewaren om dit vast te leggen.';
    });
    vak.querySelector('[data-basis]').addEventListener('click', async e => {
      const knop = e.currentTarget;
      if (knop.disabled) return;
      if (lees().bestanden.length && !confirm('Het huidige werk in dit venster vervangen? Bewaar of exporteer het eerst als je het wilt houden.')) return;
      const vooraf = JSON.stringify(lees());
      knop.disabled = true;
      try {
        // De projectbron is data, geen script dat in deze werkplek wordt geladen.
        const antwoord = await fetch('/shared/appstore-basisproject.json');
        if (!antwoord.ok) throw new Error('Het basisproject kon niet worden opgehaald. Je huidige werk blijft staan.');
        const werk = await antwoord.json();
        if (!vak.isConnected || JSON.stringify(lees()) !== vooraf) {
          meld('Je werk is intussen gewijzigd. Het basisproject is niet geopend.'); return;
        }
        werk.manifest.sleutel += '-' + crypto.randomUUID().slice(0, 8);
        laad(werk); toon(); meld('Je eigen privéproject staat klaar. Geef het jouw naam en pas de bron aan.');
      } catch (e) { meld('Het basisproject kon niet worden opgehaald. Je huidige werk blijft staan.'); }
      finally { knop.disabled = false; }
    });
    vak.querySelector('[data-samen-basis]')?.addEventListener('click', () => {
      if (lees().bestanden.length && !confirm('Het huidige werk vervangen door het samenwerkingsvoorbeeld? Bewaar het eerst als je het wilt houden.')) return;
      const werk = JSON.parse(JSON.stringify(voorbeeldSamen)); werk.manifest.sleutel += '-' + crypto.randomUUID().slice(0, 8); laad(werk); toon();
      meld('Je eigen samenwerkingsapp staat klaar. Proefkeur en bewaar hem voor publicatie.');
    });
    vak.querySelector('[data-import]').addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        if (f.size > budget.totaal * 2 + 65536) throw new Error('Dit projectbestand is te groot.');
        const w = JSON.parse(await f.text());
        if (w.formaat !== 'rtg-project-1' || !w.manifest || !Array.isArray(w.bestanden)) throw new Error('Kies een export van je eigen RTG-project.');
        if (lees().bestanden.length && !confirm('De inhoud in dit venster vervangen door de gekozen export?')) return;
        laad({ ...w, revisie: 0 }); toon(); meld('Geïmporteerd in dit venster. Bewaren en proefkeuren controleren opnieuw wat is toegestaan.');
      } catch (fout) { meld(fout.message); }
    });
    toon();
    return { toon };
  }
  window.RTGAppstoreEditor = { bind };
})();
