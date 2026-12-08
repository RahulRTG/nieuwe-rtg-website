/* De Ideeenkamer: de gedeelde werkbank van de RTG-bureaus (Atelier,
   Ontwerpstudio, Hardwarelab, Architectenbureau en de Redactie). Hier bedenken de ateliers
   samen ideeen: een idee krijgt tags voor de betrokken bureaus, iedereen kan
   reageren, de AI werkt het idee uit tot een korte brief per bureau, en met
   een klik gaat het als concept naar het gekozen bureau (spin-off).

   Volgt het vaste kern-patroon maakIdeeen(state). De bureaus worden als
   referenties meegegeven zodat een spin-off echt een concept aanmaakt. */

const { isAiVrij, werkkaart } = require('../lib/ai-vrij');

const BUREAUS = {
  atelier:   { label: 'RTG Atelier', icon: 'mode', wat: 'mode en alles wat je draagt' },
  studio:    { label: 'RTG Ontwerpstudio', icon: 'ontwerp', wat: 'voertuigen en vaartuigen' },
  hardware:  { label: 'RTG Hardwarelab', icon: 'gear', wat: 'apparaten en wearables' },
  architect: { label: 'RTG Architectenbureau', icon: 'gebouw', wat: 'gebouwen en huizen' },
  redactie:  { label: 'RTG Redactie', icon: 'krant', wat: 'verhalen, de krant en het magazine' }
};
const BUREAU_IDS = Object.keys(BUREAUS);
const STATUS = ['nieuw', 'in-uitwerking', 'uitgewerkt', 'geparkeerd'];

function maakIdeeen({ db, save, crypto, anthropic, schoon, bureaus }) {
  // een verwijdering is pas bevestigd als de opslag hem heeft: kern/kantoorwissen.js
  const wis = require('./kantoorwissen')({ save });
  const scho = schoon || ((v, n) => String(v == null ? '' : v).trim().slice(0, n || 200));
  const id = () => 'idee' + crypto.randomBytes(4).toString('hex');
  const nu = () => new Date().toISOString();
  const d = () => db.data;
  bureaus = bureaus || {};

  function store() {
    if (!d().ideeen || typeof d().ideeen !== 'object') d().ideeen = { lijst: [] };
    if (!Array.isArray(d().ideeen.lijst)) d().ideeen.lijst = [];
    if (!d().ideeen._seed) {
      d().ideeen._seed = true;
      const o = _maak({ titel: 'Reislijn Meridiaan', brief: 'Een samenhangende reislijn: dezelfde taal in kleding, de auto, de tas en het strandpaviljoen.', bureaus: ['atelier', 'studio', 'architect'], door: 'Boardroom' });
      o.reacties.push({ door: 'Atelier', tekst: 'Wij pakken de reisgarderobe: linnen, gedempt palet.', at: nu() });
      save();
    }
    return d().ideeen;
  }
  const alle = () => store().lijst;
  const vind = iid => alle().find(o => o.id === iid);

  function schoonBureaus(arr) {
    const set = [...new Set((Array.isArray(arr) ? arr : []).map(x => String(x)))].filter(b => BUREAU_IDS.includes(b));
    return set.length ? set : BUREAU_IDS.slice();
  }

  function publiek(o) {
    /* Oude, al bewaarde uitwerkingen kennen hun herkomst niet. Geef ze niet
       alsnog een AI- of regelstempel: de gebruiker moet dat kunnen zien. */
    const uitwerkingMeta = o.uitwerkingMeta || (o.uitwerking ? {
      ai: null, modus: 'onbekend', bron: 'herkomst-niet-vastgelegd', handmatig: true
    } : null);
    return {
      id: o.id, titel: o.titel, brief: o.brief, status: o.status,
      bureaus: o.bureaus.map(b => ({ id: b, label: BUREAUS[b].label, icon: BUREAUS[b].icon })),
      uitwerking: o.uitwerking || null, uitwerkingMeta,
      spinoffs: o.spinoffs || [],
      reacties: o.reacties || [],
      door: o.door || null, at: o.at, updatedAt: o.updatedAt || o.at
    };
  }

  function _maak(data) {
    const o = {
      id: id(), titel: scho(data.titel, 100) || 'Naamloos idee',
      brief: scho(data.brief, 800), bureaus: schoonBureaus(data.bureaus),
      status: 'nieuw', uitwerking: null, uitwerkingMeta: null, spinoffs: [], reacties: [],
      door: scho(data.door, 60) || null, at: nu(), updatedAt: nu()
    };
    alle().unshift(o);
    if (alle().length > 2000) alle().length = 2000;
    return o;
  }

  function overzicht() {
    return {
      ok: true,
      bureaus: BUREAU_IDS.map(b => ({ id: b, label: BUREAUS[b].label, icon: BUREAUS[b].icon, wat: BUREAUS[b].wat })),
      statussen: STATUS,
      ideeen: alle().map(publiek)
    };
  }

  function ideeMaak(data) {
    if (!scho(data && data.titel, 100)) return { status: 400, error: 'Geef het idee een titel.' };
    const o = _maak(data || {}); save();
    return { ok: true, idee: publiek(o) };
  }
  function ideeZet(iid, patch) {
    const o = vind(iid); if (!o) return { status: 404, error: 'Idee niet gevonden.' };
    patch = patch || {};
    if (patch.titel != null) o.titel = scho(patch.titel, 100) || o.titel;
    if (patch.brief != null) o.brief = scho(patch.brief, 800);
    if (patch.bureaus != null) o.bureaus = schoonBureaus(patch.bureaus);
    if (patch.status != null && STATUS.includes(patch.status)) o.status = patch.status;
    o.updatedAt = nu(); save();
    return { ok: true, idee: publiek(o) };
  }
  async function ideeVerwijder(iid) {
    return wis(() => { const s = store(); s.lijst = s.lijst.filter(o => o.id !== iid); });
  }
  function reactie(iid, data) {
    const o = vind(iid); if (!o) return { status: 404, error: 'Idee niet gevonden.' };
    const tekst = scho(data && data.tekst, 500); if (!tekst) return { status: 400, error: 'Schrijf een reactie.' };
    o.reacties.push({ door: scho(data.door, 60) || 'Bureau', tekst, at: nu() });
    if (o.reacties.length > 200) o.reacties = o.reacties.slice(-200);
    o.updatedAt = nu(); save();
    return { ok: true, idee: publiek(o) };
  }

  function _sjabloonBrief(o) {
    const uit = {};
    for (const b of o.bureaus) {
      uit[b] = 'Handmatige werkkaart voor ' + BUREAUS[b].label + ' (' + BUREAUS[b].wat + '): beschrijf voor "' + o.titel +
        '" doel, gebruiker, randvoorwaarden en de eerstvolgende beoordeling.';
    }
    return uit;
  }

  function handmatigeUitwerking(o) {
    return werkkaart({
      capability: 'ideeen.uitwerken', titel: 'Idee handmatig per bureau uitwerken',
      beperking: 'De regelkaart maakt geen ontwerpbrief namens een bureau. Vul de keuzes per bureau zelf aan.',
      velden: [
        { id: 'doel', label: 'Doel per bureau', verplicht: true, uitleg: 'Beschrijf welke concrete bijdrage het bureau onderzoekt.' },
        { id: 'randvoorwaarden', label: 'Randvoorwaarden', verplicht: true, uitleg: 'Noteer budget, veiligheid, privacy en open vragen.' }
      ],
      volgende: [{ type: 'editor', label: 'Vul de brief per bureau aan' }]
    });
  }

  /* Een model kan een korte brief per bureau voorstellen. Zonder model blijft
     een zichtbaar gelabelde regelkaart over; die wordt niet als AI-tekst
     opgeslagen of getoond. */
  async function aiUitwerken(iid) {
    const o = vind(iid); if (!o) return { status: 404, error: 'Idee niet gevonden.' };
    let uit = null;
    if (anthropic && !isAiVrij()) {
      try {
        const labels = o.bureaus.map(b => '"' + b + '" = ' + BUREAUS[b].label + ' (' + BUREAUS[b].wat + ')').join(', ');
        const sys = require('./rahul').RAHUL_LEAD + 'je leidt de gezamenlijke ideeenkamer van de RTG-ontwerpbureaus. Werk het idee uit tot een korte, concrete ontwerpbrief per bureau. ' +
          'Antwoord ALLEEN met JSON met precies deze sleutels: ' + o.bureaus.map(b => '"' + b + '"').join(', ') + '. Elke waarde is een korte brief (max 2 zinnen), in het Nederlands. Bureaus: ' + labels + '.';
        const r = await anthropic.messages.create({ model: 'claude-sonnet-5', max_tokens: 600, system: sys, messages: [{ role: 'user', content: 'Idee: ' + o.titel + '. ' + (o.brief || '') }] });
        const t = (r && r.content && r.content[0] && r.content[0].text || '');
        const jm = t.match(/\{[\s\S]*\}/);
        if (jm) { const p = JSON.parse(jm[0]); const acc = {};
          for (const b of o.bureaus) if (p[b]) acc[b] = scho(p[b], 400);
          if (Object.keys(acc).length) uit = acc;
        }
      } catch (e) { /* val terug op de zichtbare regelkaart */ }
    }
    o.uitwerking = uit || _sjabloonBrief(o);
    o.uitwerkingMeta = uit
      ? { ai: true, modus: 'model', bron: 'model', handmatig: false }
      : { ai: false, modus: 'regels', bron: 'ideeenkamer-regelkaart', handmatig: true };
    if (o.status === 'nieuw') o.status = 'in-uitwerking';
    o.updatedAt = nu(); save();
    return Object.assign({ ok: true, idee: publiek(o),
      werkkaart: o.uitwerkingMeta.handmatig ? handmatigeUitwerking(o) : null }, o.uitwerkingMeta);
  }

  /* Spin-off: het idee gaat als echt concept naar het gekozen bureau. Het
     bureau maakt er een ontwerp van, met de uitgewerkte brief als vertrekpunt. */
  function spinOff(iid, bureauId) {
    const o = vind(iid); if (!o) return { status: 404, error: 'Idee niet gevonden.' };
    const b = String(bureauId || '');
    if (!BUREAU_IDS.includes(b)) return { status: 400, error: 'Kies een geldig bureau.' };
    const mod = bureaus[b];
    if (!mod || typeof mod.ontwerpMaak !== 'function') return { status: 400, error: 'Dit bureau kan nu geen concept aanmaken.' };
    const brief = (o.uitwerking && o.uitwerking[b]) ? o.uitwerking[b] : (o.brief || o.titel);
    const r = mod.ontwerpMaak({ naam: o.titel, brief, huis: 'Ideeenkamer' });
    if (r.error) return { status: r.status || 400, error: r.error };
    const spin = { bureau: b, bureauLabel: BUREAUS[b].label, ontwerpId: r.ontwerp && r.ontwerp.id, naam: o.titel, at: nu() };
    o.spinoffs.push(spin);
    if (o.status !== 'uitgewerkt') o.status = 'uitgewerkt';
    o.updatedAt = nu(); save();
    return { ok: true, idee: publiek(o), spinoff: spin };
  }

  return { ideeen: { BUREAUS, STATUS, overzicht, ideeMaak, ideeZet, ideeVerwijder, reactie, aiUitwerken, spinOff } };
}

module.exports = { maakIdeeen, IDEE_STATUS: STATUS };
