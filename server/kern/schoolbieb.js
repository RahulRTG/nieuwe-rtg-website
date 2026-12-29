/* De RTF School-Bibliotheek: de eigen lessen en leerdoelen van RTG, per niveau
   en vak te doorzoeken en meteen te lezen.

   Hier stonden tot 29 december 2026 vijftigduizend school-apps die niet
   bestonden: namen, sterren en winkelprijzen uit een formule. Een kind kon ze
   "installeren" en kreeg niets. Besluit van de eigenaar: alleen echte lessen,
   zoals de App-Bibliotheek eerder ook alleen echte apps ging tonen.

   1. DE LEERLIJN IS DE BRON (./leerstof.js). Hier staat geen eigen inhoud; komt
      er een les bij, dan staat hij hier vanzelf.
   2. GEEN VERZONNEN CIJFERS. Geen sterren, prijzen of aantallen die mooier zijn
      dan wat er is.
   3. DE LEEFTIJDSPOORT BLIJFT. Je ziet je eigen niveau en alles eronder, want
      herhalen mag altijd. Volwassenen zien alles.

   Wat iemand vroeger installeerde, staat er nog als nummer; dat verwijst nergens
   naar en wordt overgeslagen. */
const { DOELEN } = require('./leerstof');
const { FASEN } = require('./onderwijs-ladder');
const { oefenbaar, volgorde } = require('./leerstof-fabric');

const TRAP = Object.fromEntries(FASEN.map(f => [f.id, f.trap]));
const GROEPEN = [
  { id: 'mini', label: 'Groep 1 en 2', icon: 'rtf-kind', past: d => d.groep != null && d.groep <= 2 },
  { id: 'kind', label: 'Basisschool, groep 3 tot en met 8', icon: 'diploma', past: d => d.groep != null && d.groep > 2 },
  { id: 'tiener', label: 'Voortgezet onderwijs', icon: 'ontwerp', past: d => d.groep == null && TRAP[d.fase] === 'vo' },
  { id: 'jong', label: 'Mbo, hbo en universiteit', icon: 'diploma', past: d => d.groep == null && TRAP[d.fase] !== 'vo' }
];
const ALLES = GROEPEN.map(g => g.id);
const ZICHT = { mini: ['mini'], kind: ['mini', 'kind'], tiener: ['mini', 'kind', 'tiener'], jong: ALLES, volw: ALLES };
const MAX_BEWAARD = 500;

const jaar = (d) => d.groep != null ? 'Groep ' + d.groep : (FASEN.find(f => f.id === d.fase) || {}).naam || d.fase;
const LESSEN = Object.values(DOELEN).slice().sort((a, b) => volgorde(a) - volgorde(b) || a.vak.localeCompare(b.vak, 'nl')).map(d => {
  const g = GROEPEN.find(x => x.past(d));
  if (!g) throw new Error('schoolbieb: ' + d.id + ' hoort bij geen enkel niveau');
  return { id: d.id, naam: d.naam, vak: d.vak, jaar: jaar(d), groep: g.id, groepLabel: g.label, icon: g.icon,
    uitleg: d.les, anders: (d.uitleg || []).map(u => ({ soort: u.soort, tekst: u.tekst })), oefenbaar: oefenbaar(d) };
});
const OP_ID = new Map(LESSEN.map(l => [l.id, l]));
const TOTAAL = LESSEN.length;

function maakSchoolBieb({ db, save }) {
  const eigen = require('./eigencollectie')({ db, domein: 'kern/schoolbieb', bezit: { schoolInstallaties: 'kaart' } });
  const rij = (handle) => {
    const alle = eigen.bak('schoolInstallaties');
    if (!Array.isArray(alle[handle])) alle[handle] = [];
    return alle[handle];
  };
  const zicht = (groep) => ZICHT[groep] || ZICHT.kind;
  const zichtbaar = (groep) => LESSEN.filter(l => zicht(groep).includes(l.groep));
  // alleen wat nog bestaat; oude nummers van de verzonnen apps vallen weg
  const bewaard = (handle) => ((eigen.kijk('schoolInstallaties') || {})[handle] || []).map(id => OP_ID.get(id)).filter(Boolean);

  function overzicht(groep) {
    const mijn = zichtbaar(groep);
    // waar het scherm opent: je eigen niveau, en voor een volwassene alles
    return { totaal: mijn.length, eigen: GROEPEN.some(g => g.id === groep) ? groep : '', groepen: GROEPEN.filter(g => zicht(groep).includes(g.id)).map(g => {
      const hier = mijn.filter(l => l.groep === g.id);
      return { id: g.id, label: g.label, icon: g.icon, aantal: hier.length, vakken: [...new Set(hier.map(l => l.vak))].sort((a, b) => a.localeCompare(b, 'nl')) };
    }) };
  }

  function catalogus(groep, { niveau, vak, zoek, pagina, per } = {}) {
    const n = Math.max(1, Math.min(48, Number(per) || 24));
    const woorden = String(zoek || '').toLowerCase().trim().slice(0, 60).split(/\s+/).filter(Boolean);
    const raak = zichtbaar(groep).filter(l => (!niveau || l.groep === niveau) && (!vak || l.vak === vak) &&
      woorden.every(w => (l.naam + ' ' + l.vak + ' ' + l.jaar + ' ' + l.uitleg).toLowerCase().includes(w)));
    // een treffer in de titel of het vak gaat voor een woord dat ergens in de les staat
    const kop = (l) => woorden.every(w => (l.naam + ' ' + l.vak).toLowerCase().includes(w)) ? 0 : 1;
    if (woorden.length) raak.sort((a, b) => kop(a) - kop(b));
    const paginas = Math.max(1, Math.ceil(raak.length / n)), p = Math.max(1, Math.min(paginas, Math.floor(Number(pagina)) || 1));
    return { items: raak.slice((p - 1) * n, p * n), totaal: raak.length, pagina: p, paginas };
  }

  function installeer(handle, groep, id) {
    const les = OP_ID.get(String(id || ''));
    if (!les) return { status: 404, error: 'Deze les staat niet in de bibliotheek.' };
    if (!zicht(groep).includes(les.groep)) return { status: 403, error: 'Deze les hoort bij een hoger niveau; die komt vanzelf.' };
    const aantal = bewaard(handle).length;
    if (bewaard(handle).includes(les)) return { status: 200, ok: true, les, alBewaard: true, aantal };
    if (aantal >= MAX_BEWAARD) return { status: 400, error: 'Je hebt ' + MAX_BEWAARD + ' lessen bewaard; haal er eerst een weg.' };
    rij(handle).push(les.id); save();
    return { status: 200, ok: true, les, aantal: aantal + 1 };
  }

  function verwijder(handle, id) {
    if (!bewaard(handle).some(l => l.id === String(id || ''))) return { status: 404, error: 'Deze les staat niet bij jouw bewaarde lessen.' };
    const mijn = rij(handle);
    mijn.splice(mijn.indexOf(String(id)), 1); save();
    return { status: 200, ok: true, aantal: bewaard(handle).length };
  }

  // de lessen bij een beroep (beroepenbieb): alleen wat dit niveau al mag zien
  const koppel = (groep, ids) => zichtbaar(groep).filter(l => ids.includes(l.id)).map(l => ({ id: l.id, naam: l.naam, vak: l.vak, jaar: l.jaar }));

  return { schoolbieb: { koppel, overzicht, catalogus, installeer, verwijder, mijnApps: bewaard, TOTAAL } };
}

module.exports = { maakSchoolBieb, GROEPEN, TOTAAL };
