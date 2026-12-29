/* Sparren (deelmodule van kern/fluister): Rahul denkt met je mee.

   Twee dingen:
   1. De sparhouding. Rahul spart met iedereen, maar NIET om zijn gelijk te
      halen: hij helpt het idee beter te maken. Deze houding reist mee in de
      systeemprompt en in de eigen (canned) antwoorden.
   2. Terugkomen op een rustig moment. Zeg je iets terwijl je druk bent, dan
      parkeert Rahul het. Bij geen actieve reis en geen open agendapunten
      vandaag kan de halfuurlijkse ronde een algemene herinnering sturen. Die
      signalen bewijzen niet waar je bent of hoe je je voelt. Het onderwerp
      zelf blijft in de persoonlijke sparlijst. Rustig, nooit zeurend (een koeling per onderwerp), en je kunt
      elk onderwerp als besproken of weg zetten.

   De opslag hangt aan het fluister-profiel van het lid (p.spar), dus het is
   aan de gebruiker gebonden en wordt door de gedeelde wisfunctie opgeruimd
   bij "vergeet alles". */
const tijdzone = require('../tijdzone');
const { klokbeurt } = require('../../lib/klokbeurt');
module.exports = (ctx) => {
  const { db, save, schoon, notify, van, kijk, nu } = ctx;
  const MAX = 40;
  const KOELING_MS = 20 * 60 * 60 * 1000; // hooguit ~eens per dag hetzelfde onderwerp

  function ruw(key) { const p = van(key); if (!Array.isArray(p.spar)) p.spar = []; return p.spar; }
  // de lijst om te lezen; wie niets parkeerde, krijgt hier ook geen leeg profiel
  const gelezen = key => { const s = kijk(key).spar; return Array.isArray(s) ? s : []; };
  const pub = t => ({ id: t.id, tekst: t.tekst, bron: t.bron, at: t.at, getoond: t.getoond || 0 });
  function openLijst(key) { return gelezen(key).filter(t => t.status === 'open').map(pub); }

  // de sparhouding: waar Rahul voor staat als hij meedenkt.
  function sparHouding() {
    return 'Je spart mee om het idee samen beter te maken, niet om je gelijk te halen. ' +
      'Bouw voort op wat de ander zegt, stel een scherpe vraag, benoem een kans en een risico, ' +
      'en laat de keuze altijd bij de ander. Kort en concreet, nooit belerend.';
  }

  // parkeer een gedachte om er later op terug te komen. Idempotent: dezelfde
  // open tekst niet twee keer.
  function parkeer(key, tekstIn, bron) {
    const tekst = schoon(tekstIn, 240);
    if (!tekst) return { status: 400, error: 'Waar wil je later over sparren? Vertel het in een zin.' };
    const arr = ruw(key);
    if (arr.some(t => t.status === 'open' && t.tekst.toLowerCase() === tekst.toLowerCase()))
      return { ok: true, spar: openLijst(key) };
    arr.unshift({
      id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      tekst, bron: schoon(bron, 40) || 'gesprek', status: 'open', at: nu(), laatst: null, getoond: 0
    });
    while (arr.length > MAX) arr.pop();
    save();
    return { ok: true, spar: openLijst(key) };
  }

  function lijst(key) { return { ok: true, spar: openLijst(key), houding: sparHouding() }; }

  function status(key, id, st) {
    if (!gelezen(key).some(x => x.id === id)) return { status: 404, error: 'Dat spar-onderwerp ken ik niet (meer).' };
    const arr = ruw(key);
    const t = arr.find(x => x.id === id);
    if (st === 'weg') arr.splice(arr.indexOf(t), 1);
    else t.status = 'besproken';
    save();
    return { ok: true, spar: openLijst(key) };
  }

  // Geen actieve reis of open agendapunten, binnen het bestaande tijdvenster.
  function rustMoment(key, nuDate) {
    const d = nuDate || new Date();
    const uur = tijdzone.uurIn(d);
    if (uur < 9 || uur > 22) return false;                 // geen nachtelijke pings
    const L = (db.data.live || {})[key];
    if (L && L.active) return false;                        // actieve reis: geen herinnering
    const dag = tijdzone.datumIn(d);
    const items = (db.data.agendas || {})['lid:' + key] || [];
    if (items.some(i => !i.gedaan && String(i.datum) === dag)) return false; // vandaag nog iets te doen
    return true;
  }

  // het terugkomen: hooguit een onderwerp per ronde, met een koeling, en alleen
  // als het rustig is. Het oudste open onderwerp gaat voor.
  function sweepVoor(key, nuDate) {
    if (String(key).startsWith('staff:') || !notify) return 0;
    const open = ruw(key).filter(t => t.status === 'open');
    if (!open.length || !rustMoment(key, nuDate)) return 0;
    const d = nuDate || new Date();
    const due = open.filter(t => !t.laatst || (d.getTime() - Date.parse(t.laatst)) > KOELING_MS);
    if (!due.length) return 0;
    const t = due[due.length - 1]; // het langst geleden geparkeerde onderwerp eerst
    t.laatst = d.toISOString();
    t.getoond = (t.getoond || 0) + 1;
    // Deze melding gaat ook naar opslag, SSE en push. Geen onderwerp, bron of
    // afgeleide persoonlijke context buiten de eigen, ingelogde sparlijst.
    notify(key, { icon: 'berichten', title: 'Rahul', body: 'Wil je verder sparren? Open Rahul wanneer het je uitkomt.', scope: 'fluister' });
    save();
    return 1;
  }

  async function sweepAlle(nuDate) {
    let n = 0;
    for (const k of Object.keys(db.data.fluister || {})) if (ruw(k).some(t => t.status === 'open'))
      n += (await klokbeurt('sparren', () => sweepVoor(k, nuDate))) || 0;
    return { ok: true, aangekaart: n };
  }

  return { parkeer, lijst, status, sparHouding, rustMoment, sweepVoor, sweepAlle, openLijst };
};
