/* DE MODERATIEWACHTRIJ, DE KANT VAN CLIPS, THEATER, PODIUM EN VONK. Hoort bij
   ./moderatie.js; daar staan de regels, hier alleen wat anders is.

   Deze vier hadden een meldknop en een lijst voor het kantoor, en geen scherm dat hem
   toonde. Weghalen was er wissen: er viel daarna niets meer terug te zetten, dus ook geen
   bezwaar te maken. Nu bewaart de melding wat er weg is (`dossier.weg`) tot de termijn van
   ./moderatie-bezwaar.js om is. Wat is weggehaald staat in geen enkele lijst meer; dit is
   het enige exemplaar.

   Een melding draagt de codenaam van de melder en geen sleutel. Die wordt pas opgezocht op
   het moment van berichten, en komt niet in het antwoord. */
'use strict';
const maakBronnen = require('./moderatie-bronnen');
const { verlopen, bezwaarLink } = require('./moderatie-bezwaar');

module.exports = ({ db, save, bericht, keyVanCodenaam, nu, kort }) => {
  const bronnen = maakBronnen(db);
  const isOpen = m => m && !m.besluit;
  const bron = soort => bronnen.get(soort) || null;

  function open() {
    const uit = [];
    for (const [soort, b] of bronnen) {
      const per = new Map();
      for (const m of b.rijen()) if (isOpen(m)) { const i = String(b.idVan(m)); per.set(i, (per.get(i) || []).concat(m)); }
      for (const [id, ms] of per) {
        const it = b.item(id);
        uit.push({ soort, naam: b.naam + (it && it.zone ? ' \u00b7 ' + it.zone : ''), id, persoon: !!b.persoon, weg: !it,
          codenaam: it ? it.codenaam : null, tekst: kort(it ? it.tekst : 'Bestaat niet meer.'), melders: new Set(ms.map(m => m.van)).size,
          redenen: ms.map(m => m.reden).filter(Boolean).slice(0, 5), verborgen: !!(it && it.verborgen),
          sinds: ms.map(m => m.at).sort()[0], eerderBesluit: null });
      }
    }
    return uit;
  }

  // wat van de maker is weggehaald, met de weg terug (./moderatie-bezwaar.js)
  function dossiers() {
    const uit = [];
    for (const [soort, b] of bronnen) for (const m of b.rijen()) {
      const d = m && m.dossier;
      if (d) uit.push({ soort, naam: b.naam, id: d.id, key: d.key, codenaam: d.codenaam, tekst: d.tekst, d, scherm: b.scherm,
        terug: () => { const ok = !!d.weg && b.zet(d.weg); if (ok) delete d.weg; return ok; },
        definitief: () => { if (d.weg) b.wis(d.weg); delete d.weg; } });
    }
    return uit;
  }

  async function beslis({ soort, id, besluit, reden, door, gedaan }) {
    const b = bron(soort);
    const mag = b.persoon ? ['afgehandeld'] : ['terugzetten', 'weghalen'];
    if (!mag.includes(besluit)) return { status: 400, error: 'Kies een geldig besluit.' };
    const ms = b.rijen().filter(m => isOpen(m) && String(b.idVan(m)) === String(id));
    if (!ms.length) return { status: 409, error: 'Hierover staat geen open melding.' };
    const it = b.item(id), weg = besluit === 'weghalen';
    if (weg && !it) return { status: 404, error: 'Dit bestaat niet meer.' };
    for (const m of ms) m.besluit = besluit;
    ms[0].dossier = { id: String(id), key: (weg && it.key) || null, codenaam: it ? it.codenaam : null, tekst: weg ? kort(it.tekst) : '',
      besluit, door, at: nu(), reden, gedeeld: true };
    if (weg) ms[0].dossier.weg = b.haal(id);
    if (b.klaar) ms.forEach(b.klaar);
    for (const x of dossiers()) if (x.d.weg && !x.d.bezwaar && verlopen(x.d, nu())) x.definitief();
    save();
    if (weg && it.key) bericht(it.key, { title: b.naam, body: 'Een medewerker van RTG heeft "' + kort(it.tekst).slice(0, 60) +
      '" na een melding weggehaald. Lees waarom. Bent u het er niet mee eens, dan kijkt een andere medewerker opnieuw.',
      link: bezwaarLink(b.scherm, soort, id) });
    for (const van of new Set(ms.map(m => m.van))) {
      let k = null;
      if (b.melderKey) k = { key: b.melderKey({ van }) }; // deze bron kent haar melders op sleutel
      else try { k = keyVanCodenaam ? await keyVanCodenaam(van) : null; } catch (e) { /* onbekend, dan is er niemand om te berichten */ }
      if (k && k.key) bericht(k.key, { title: 'Uw melding is bekeken', link: b.scherm, body: 'Een medewerker van RTG heeft uw melding in ' + b.naam + ' bekeken. ' +
        (b.persoon ? (gedaan ? 'Wij hebben er iets aan gedaan. Wat precies, hoort alleen het lid zelf.' : 'Zij is afgehandeld.') : weg ? 'Het is weggehaald.' : 'Het blijft staan.') });
    }
    return { status: 200, ok: true, soort, id: String(id), besluit, zichtbaar: !weg };
  }

  // over wie dit gaat, voor een maatregel (./moderatie-maatregel.js)
  async function lidVan(soort, id) {
    const it = bron(soort).item(id);
    if (!it || it.key) return it ? { key: it.key, codenaam: it.codenaam } : null;
    try { const k = keyVanCodenaam && await keyVanCodenaam(it.codenaam); return k && k.key ? { key: k.key, codenaam: it.codenaam } : null; } catch (e) { return null; }
  }

  return { kent: soort => bronnen.has(soort), lidVan, open, dossiers, beslis };
};
