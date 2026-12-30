(function (w) {
  'use strict';
  /* Wat medewerkers op rekening van het bedrijf kopen buiten het vervoer: een kamer, een
     lunch (kern/aankoop). Het bedrijf beslist hier, ziet wat er besteld is, door wie en op
     welke kostenplaats, en welke factuur erbij hoort. Prive aankopen staan hier nooit; de
     server geeft ze niet mee.

     Wie geen manager is, ziet onderaan alleen zijn eigen aanvragen, met zijn eigen inlog. */
  w.RTGZakelijkAankopen = function (c) {
    const { $, vraag, eur, leeg, p, maak, rij, zeg } = c;
    const api = (pad, body) => vraag('/api/supplier/aankoop/' + pad, body);
    const knop = (tekst, soort, doe) => { const b = maak('button', 'ds-knop ds-knop--klein ' + (soort || 'ds-knop--stil'), tekst); b.type = 'button';
      b.addEventListener('click', async () => { b.disabled = true; try { await doe(); } finally { b.disabled = false; } }); return b; };
    const regel = (titel, sub, knoppen) => { const g = maak('span', 'ds-veldgroep'); g.append(...knoppen); return rij(titel, sub, g); };
    const waarover = r => [r.waar, r.wanneer, eur(r.centen), r.kostenplaats || 'zonder kostenplaats', r.reden].filter(Boolean).join(' · ');
    async function doe(pad, body, klaar) {
      const r = await api(pad, body);
      zeg(r.body.error || klaar);
      await haal();
    }
    const vraagTekst = (zin) => (w.prompt(zin) || '').trim();

    function factuurZin(f) {
      if (!f) return 'nog geen factuur';
      const s = f.stand || {}, uit = ['factuur ' + f.nummer];
      if (s.wat === 'open') uit.push('nog ' + eur(Math.round((s.bedrag || 0) * 100)) + ' te betalen' + (s.uiterlijk ? ' voor ' + s.uiterlijk : '') + (s.voldaanGemeld ? ', door u gemeld als betaald' : ''));
      if (s.wat === 'betaald') uit.push('betaald');
      if (s.wat === 'verrekend') uit.push('verrekend met een creditnota');
      if (s.wat === 'terug') uit.push('u krijgt nog ' + eur(Math.round((s.bedrag || 0) * 100)) + ' terug');
      for (const n of f.creditnotas) uit.push('creditnota ' + n.nummer + ' van ' + eur(n.centen));
      const b = f.bezwaar;
      if (b) uit.push(b.status === 'open' ? 'uw vraag ligt bij de verkoper' : 'antwoord van de verkoper: ' + b.antwoord);
      return uit.join(' · ');
    }

    function tekenWacht(lijst) {
      const waar = $('#kWacht'); leeg(waar);
      if (!lijst.length) { p(waar, 'Er wacht geen aankoop op akkoord.'); return; }
      for (const r of lijst) {
        const zelf = { soort: r.soort, id: r.id };
        waar.appendChild(regel(r.titel, r.door + ' · ' + waarover(r) + (r.uitleg ? ' · ' + r.uitleg : ''), r.eigen
          ? [maak('span', 'ds-meta', 'Uw eigen aankoop. Een andere manager beslist.')]
          : [knop('Akkoord', 'ds-knop--primair', () => doe('besluit', { ...zelf, akkoord: true }, 'Goedgekeurd. De bestelling is verstuurd.')),
            knop('Weiger', '', () => { const toelichting = vraagTekst('Waarom niet? Uw medewerker leest dit. Dit mag leeg blijven.');
              return doe('besluit', { ...zelf, akkoord: false, toelichting }, 'Niet goedgekeurd. Uw medewerker heeft bericht.'); })]));
      }
    }
    function tekenBesteld(lijst) {
      const waar = $('#kBesteld'); leeg(waar);
      if (!lijst.length) { p(waar, 'Er is deze maand niets zakelijk besteld.'); return; }
      for (const r of lijst) {
        const zelf = { soort: r.soort, id: r.id }, f = r.factuur, knoppen = [];
        if (r.intrekken) knoppen.push(knop('Trek in', '', () => { const reden = vraagTekst('Waarom trekt u dit in? Uw medewerker leest dit.');
          return reden ? doe('intrekken', { ...zelf, reden }, 'Ingetrokken. De verkoper en uw medewerker hebben bericht.') : null; }));
        if (f && (f.stand || {}).wat === 'open' && !f.stand.voldaanGemeld) knoppen.push(knop('Wij hebben betaald', '', () => doe('voldaan', zelf, 'Gemeld. De verkoper boekt de factuur af zodra het geld binnen is.')));
        if (f && !f.bezwaar) knoppen.push(knop('Factuur klopt niet', '', () => { const reden = vraagTekst('Wat klopt er niet? De verkoper leest dit.');
          return reden ? doe('bezwaar', { ...zelf, reden }, 'Verstuurd. De verkoper antwoordt hier.') : null; }));
        waar.appendChild(regel(r.titel, r.door + ' · ' + waarover(r) + ' · ' + r.statusTekst + (r.besluitDoor ? ' door ' + r.besluitDoor : '') + ' · ' + r.stand + ' · ' + factuurZin(f), knoppen));
      }
    }
    const groep = (sel, rijen) => { const waar = $(sel); leeg(waar);
      if (!rijen.length) p(waar, 'Niets in deze maand.');
      for (const g of rijen) waar.appendChild(rij(g.naam, g.aantal + (g.aantal === 1 ? ' aankoop' : ' aankopen'), maak('span', 'ds-lijst__tijd', eur(g.centen)))); };

    let bewerkt = false;
    document.querySelectorAll('#kRegels input, #kRegels select').forEach(el => el.addEventListener('input', () => { bewerkt = true; }));
    function tekenRegels(b) {
      if (bewerkt) return;
      $('#kGrens').value = b.akkoordVanaf == null ? '' : b.akkoordVanaf / 100;
      $('#kKp').value = b.kostenplaatsen.join(', ');
      $('#kKpVerplicht').value = b.kostenplaatsVerplicht ? '1' : '0';
      $('#kStand').textContent = b.akkoordVanaf == null ? 'U stelde nog geen bedrag in. Nu beslist een manager over elke aankoop van een medewerker.'
        : b.akkoordVanaf === 0 ? 'Er is geen akkoord nodig.' : 'Vanaf ' + eur(b.akkoordVanaf) + ' beslist een manager.';
    }
    $('#kBewaar').addEventListener('click', async () => {
      const grens = $('#kGrens').value.trim();
      const r = await api('beleid', { akkoordVanaf: grens === '' ? undefined : Math.round(Number(grens) * 100),
        kostenplaatsen: $('#kKp').value.split(',').map(x => x.trim()).filter(Boolean), kostenplaatsVerplicht: $('#kKpVerplicht').value === '1' });
      if (r.body.error) { zeg(r.body.error); return; }
      bewerkt = false; zeg('De regels zijn bewaard.'); await haal();
    });

    async function haal() {
      const r = await api('overzicht', { maand: $('#kMaand').value || undefined });
      if (r.status !== 200) return r;
      const b = r.body;
      $('#kMaand').value = b.maand;
      $('#kTotaal').textContent = b.totaal.aantal + (b.totaal.aantal === 1 ? ' aankoop · ' : ' aankopen · ') + eur(b.totaal.centen);
      tekenWacht(b.wacht); tekenBesteld(b.besteld); tekenRegels(b.beleid);
      groep('#kPersoon', b.perPersoon); groep('#kPlaats', b.perKostenplaats);
      return r;
    }
    $('#kHaal').addEventListener('click', haal);

    /* De medewerker: zijn eigen aankopen, met zijn eigen RTG-inlog. */
    async function haalMijn(lidToken) {
      const r = await vraag('/api/aankoop/mijn', {}, lidToken);
      if (r.status !== 200) return false;
      const waar = $('#mLijst'); leeg(waar);
      if (!r.body.aankopen.length) p(waar, 'U heeft nog niets op rekening van een bedrijf aangevraagd. Kies bij een hotel of een bestelling voor uw bedrijf in plaats van Prive.');
      for (const a of r.body.aankopen) waar.appendChild(rij(a.titel, [a.bedrijf, a.wanneer, a.statusTekst + (a.toelichting ? ': ' + a.toelichting : ''), a.stand, a.reden].filter(Boolean).join(' · '), maak('span', 'ds-lijst__tijd', eur(a.centen))));
      return true;
    }
    return { haal, haalMijn };
  };
})(window);
