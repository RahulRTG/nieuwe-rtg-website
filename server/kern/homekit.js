/* De RTG Home Kit: alle elektronica van het lid op EEN plek, per kamer,
   plus scenes die je met een tik start. De modelroute kan een scene uit een
   wens bouwen; zonder model zijn alleen vaste, controleerbare sjablonen
   beschikbaar.

   Veiligheidsregels, bewust hard in de code:
   - de AI stelt voor, het lid beslist: een AI-voorstel wordt pas een scene
     als het lid hem bewaart, en doet pas iets als het lid hem start
   - SLOTEN gaan nooit mee in een scene en nooit via de AI: een deur van
     het slot halen is altijd een eigen, losse tik van het lid zelf
   Elke woning start met een nette demo-inrichting; alles per lid bewaard. */

const { KAMERS, BASIS, DEMO_SCENES } = require('./homekit-data');
const { isAiVrij, werkkaart } = require('../lib/ai-vrij');
module.exports = ({ db, save, crypto, schoon, anthropic }) => {
  const eigen = require('./eigencollectie')({ db, domein: 'kern/homekit', bezit: { homekit: 'kaart' } });
  const H = () => eigen.bak('homekit');
  // lezen zonder scheppen -- zie kijk() in kern/eigencollectie.js
  const woningLees = (key) => eigen.kijk('homekit')[key] || null;
  const woningVan = (key) => {
    const h = H();
    if (!h[key]) { h[key] = { apparaten: JSON.parse(JSON.stringify(BASIS)), scenes: [] }; save(); }
    return h[key];
  };

  function overzicht(key, opties = {}) {
    if (opties.overzicht === true) {
      const w = eigen.kijk('homekit')[key];
      if (w !== undefined && (!w || !Array.isArray(w.scenes))) throw new Error('homekit: ongeldige leesvorm');
      return { scenes: (w ? w.scenes : []).slice(0, 4).map(s => ({ naam: s.naam })),
        uitleg: 'Uw opgeslagen scenes. Dit overzicht bevestigt geen verbinding met fysieke apparaten.' };
    }
    const w = woningVan(key);
    return { kamers: KAMERS.map(k => ({ kamer: k, apparaten: w.apparaten.filter(a => a.kamer === k) })).filter(k => k.apparaten.length),
      scenes: w.scenes.map(s => ({ id: s.id, naam: s.naam, uitleg: s.uitleg, aantal: Object.keys(s.standen).length })) };
  }

  // een apparaat bedienen; standen worden per soort begrensd
  function zet(key, id, stand) {
    const w = woningVan(key);
    const a = w.apparaten.find(x => x.id === String(id || ''));
    if (!a) return { status: 404, error: 'Dit apparaat staat niet in uw woning.' };
    const s = stand || {};
    if (a.soort === 'slot') { if (typeof s.opSlot === 'boolean') a.stand.opSlot = s.opSlot; }
    else {
      if (typeof s.aan === 'boolean') a.stand.aan = s.aan;
      if (typeof s.open === 'boolean' && 'open' in a.stand) a.stand.open = s.open;
      if (s.dim != null && 'dim' in a.stand) a.stand.dim = Math.max(1, Math.min(100, Number(s.dim) || 0));
      if (s.volume != null && 'volume' in a.stand) a.stand.volume = Math.max(0, Math.min(100, Number(s.volume) || 0));
      if (s.temp != null && 'temp' in a.stand) a.stand.temp = Math.max(5, Math.min(30, Number(s.temp) || 0));
    }
    save();
    return { status: 200, ok: true, apparaat: a };
  }

  // alles uit met een tik; sloten en de laadpaal blijven met rust
  function allesUit(key) {
    const w = woningVan(key);
    let n = 0;
    for (const a of w.apparaten) {
      if (a.soort === 'slot' || a.id === 'laadpaal') continue;
      if ('aan' in a.stand && a.stand.aan) { a.stand.aan = false; n++; }
    }
    save();
    return { status: 200, ok: true, uitgezet: n };
  }

  // standen schonen voor een scene: sloten er hard uit, waarden begrensd
  function schoonStanden(w, standen) {
    const uit = {};
    for (const [id, s] of Object.entries(standen || {})) {
      const a = w.apparaten.find(x => x.id === id);
      if (!a || a.soort === 'slot' || !s || typeof s !== 'object') continue;
      const z = {};
      if (typeof s.aan === 'boolean') z.aan = s.aan;
      if (typeof s.open === 'boolean' && 'open' in a.stand) z.open = s.open;
      if (s.dim != null && 'dim' in a.stand) z.dim = Math.max(1, Math.min(100, Number(s.dim) || 0));
      if (s.volume != null && 'volume' in a.stand) z.volume = Math.max(0, Math.min(100, Number(s.volume) || 0));
      if (s.temp != null && 'temp' in a.stand) z.temp = Math.max(5, Math.min(30, Number(s.temp) || 0));
      if (Object.keys(z).length) uit[id] = z;
    }
    return uit;
  }

  /* de AI-scenemaker: een wens wordt een VOORSTEL (naam, uitleg, standen);
     het lid bekijkt het, bewaart en start het zelf. */
  async function sceneVoorstel(key, wens) {
    if (wens && typeof wens === 'object') {
      const d = DEMO_SCENES.find(x => x.id === wens.sceneId);
      if (Array.isArray(wens) || wens.opdracht !== 'vaste-scene' || !d ||
          Object.keys(wens).some(k => !['opdracht', 'sceneId'].includes(k))) {
        return { status: 422, error: 'Kies uitsluitend een van de zes vaste scènes; vrije invoer hoort niet bij deze opdracht.' };
      }
      const w = woningLees(key) || { apparaten: BASIS };
      const standen = schoonStanden(w, d.standen);
      if (!Object.keys(standen).length) return { status: 422, error: 'Geen passende geregistreerde apparaten voor deze scène.' };
      return {
        status: 200, ai: false, handmatig: false, modus: 'afgebakend-automatisch',
        bron: 'homekit-vaste-scenes-v1', sceneId: d.id, werkkaart: null,
        simulatie: true, grens: 'Alleen geregistreerde demoapparaatstanden. Geen bevestiging van fysieke aansturing. Bewaren en starten blijven apart; sloten zijn uitgesloten.',
        voorstel: { naam: d.naam, uitleg: 'Vaste demoapparaatstanden voor ' + d.naam + '. Geen fysieke uitvoering bevestigd.', standen }
      };
    }
    const q = schoon(String(wens || ''), 200);
    if (!q || q.length < 3) return { status: 400, error: 'Vertel eerst wat voor moment het moet worden (bijv. filmavond).' };
    const w = woningVan(key);
    if (anthropic && !isAiVrij()) {
      try {
        const lijst = w.apparaten.filter(a => a.soort !== 'slot')
          .map(a => a.id + ' (' + a.naam + ', ' + a.kamer + ', velden: ' + Object.keys(a.stand).join('/') + ')').join('\n');
        const r = await anthropic.messages.create({ model: 'claude-haiku-4-5', max_tokens: 700,
          system: 'Je bent de scenemaker van een smart home. Antwoord UITSLUITEND met geldige JSON: {"naam":"korte naam","uitleg":"een zin","standen":{"apparaat-id":{...}}}. ' +
            'Gebruik alleen de opgegeven apparaat-ids en velden (aan:boolean, open:boolean, dim:1-100, volume:0-100, temp:5-30). Sloten bestaan voor jou niet.',
          messages: [{ role: 'user', content: 'De wens: ' + q + '\n\nDe apparaten:\n' + lijst }] });
        const uit = (r.content || []).map(b => b.text || '').join('');
        const j = JSON.parse(uit.slice(uit.indexOf('{'), uit.lastIndexOf('}') + 1));
        const standen = schoonStanden(w, j.standen);
        if (j.naam && Object.keys(standen).length) return {
          status: 200, ai: true, modus: 'model', bron: 'model', handmatig: false, werkkaart: null,
          voorstel: { naam: schoon(j.naam, 60), uitleg: schoon(j.uitleg || '', 240), standen }
        };
      } catch (e) { /* val terug op een vast sjabloon of de handmatige route */ }
    }
    const d = DEMO_SCENES.find(x => x.als.test(q));
    const basis = {
      status: 200, ai: false, modus: d ? 'vast-sjabloon' : 'handmatig', bron: d ? 'vaste-scenes' : 'handmatige-scene-stappen', handmatig: true,
      werkkaart: werkkaart({
        capability: 'homekit.scene.opstellen', titel: d ? 'Vast scène-sjabloon controleren' : 'Scène zelf opstellen',
        beperking: d ? 'Dit is een vaste scène, geen persoonlijk modelvoorstel.' : 'Er is geen passende vaste scène; kies de standen zelf.',
        velden: [{ id: 'standen', label: 'Apparaatstanden', verplicht: true,
          uitleg: 'Controleer elke lamp, temperatuur en gordijnstand voordat u bewaart; sloten blijven altijd apart.' }],
        volgende: [{ type: 'editor', label: 'Bedien apparaten of kies een vaste scène', route: '/apps/home.html' }],
        tekst: d ? 'Controleer het vaste sjabloon en bewaar het alleen als de standen passen.' : 'Kies zelf apparaatstanden en maak daarna een scène met een eigen naam.'
      })
    };
    if (!d) return basis;
    return Object.assign(basis, { voorstel: { naam: d.naam, uitleg: d.uitleg, standen: schoonStanden(w, d.standen) } });
  }

  function sceneBewaar(key, { naam, uitleg, standen } = {}) {
    const n = schoon(String(naam || ''), 60).trim();
    if (!n) return { status: 400, error: 'Geef de scene eerst een naam.' };
    const w = woningVan(key);
    const s = schoonStanden(w, standen);
    if (!Object.keys(s).length) return { status: 400, error: 'Een scene heeft minstens een apparaatstand nodig.' };
    if (w.scenes.length >= 30) return { status: 400, error: 'Het maximum van dertig scenes is bereikt; ruim eerst op.' };
    const id = 'sc-' + crypto.randomInt(100000, 999999);
    w.scenes.push({ id, naam: n, uitleg: schoon(String(uitleg || ''), 240), standen: s });
    save();
    return { status: 200, ok: true, id };
  }

  function sceneStart(key, id) {
    const w = woningLees(key);
    const s = w && w.scenes.find(x => x.id === String(id || ''));
    if (!s) return { status: 404, error: 'Deze scene bestaat niet (meer).' };
    let n = 0;
    for (const [aid, stand] of Object.entries(s.standen)) { const r = zet(key, aid, stand); if (r.ok) n++; }
    return { status: 200, ok: true, naam: s.naam, gezet: n };
  }

  function sceneWeg(key, id) {
    const w = woningLees(key);
    const ix = w ? w.scenes.findIndex(x => x.id === String(id || '')) : -1;
    if (ix < 0) return { status: 404, error: 'Deze scene bestaat niet (meer).' };
    w.scenes.splice(ix, 1); save();
    return { status: 200, ok: true };
  }

  return { homekit: { overzicht, zet, allesUit, sceneVoorstel, sceneBewaar, sceneStart, sceneWeg } };
};
