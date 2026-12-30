/* DE MODERATIEWACHTRIJ: wat leden melden, komt bij een mens terecht.

   Drie soorten meldingen bestonden al, en geen ervan had een lezer:
   - een lid meldt een PERSOON (kern/sociaal.js, de lijst `reports`). De kop
     daar zegt "voor de backoffice", maar geen route las de lijst ooit;
   - drie leden melden een SALON-post: hij verdwijnt voor iedereen "tot het
     kantoor kijkt" (kern/salon/reacties.js) -- en het kantoor kon niet kijken;
   - drie leden melden een PULSE-bericht: zelfde regel, zelfde gat.
   Het gevolg had twee kanten. Een echte melding van misbruik bereikte niemand.
   En drie accounts konden samen elke post van elk lid laten verdwijnen, voor
   altijd, zonder dat de schrijver het hoorde of iemand het kon terugdraaien.

   Dit is de ene plek waar het kantoor ze leest en beslist. Twee regels:
   - een mens OP NAAM beslist, met een reden, en de schrijver hoort de uitkomst;
   - een post die een mens heeft teruggezet, verdwijnt niet nog eens vanzelf.
     Nieuwe meldingen komen wel weer in de wachtrij, maar verbergen doet dan
     alleen nog een mens (zie `beoordeeldGoed` in de twee meldfuncties).

   Clips, Theater, Podium en Vonk doen mee via ./moderatie-media.js, en wie het met weghalen
   niet eens is kan een keer bezwaar maken (./moderatie-bezwaar.js). Ook de melder hoort
   wat er met zijn melding is gebeurd.

   Privacy: het kantoor ziet codenamen en hoeveel melders, nooit wie meldde. */
'use strict';
const crypto = require('crypto');
const maakBezwaar = require('./moderatie-bezwaar');

module.exports = function moderatie({ db, save, notify, keyVanCodenaam, salonPosts }) {
  const nu = () => new Date().toISOString();
  /* Elke bron via haar eigen opslag; lezen legt niets aan. De Salon-posts geeft de aanroeper mee. */
  const sociaal = require('./sociaal/opslag')({ db });
  const pulsePosts = require('./pulse/opslag')({ db }).berichten;
  const reports = () => (sociaal.aanwezig(['reports']).length ? sociaal.lijst('reports') : []);
  /* Een gemelde persoon heeft geen eigen nummer in de lijst. Het wordt afgeleid en niet opgeslagen:
     de wachtrij bekijken verandert niets. */
  const idVan = m => m.id || 'mm_' + crypto.createHash('sha256')
    .update([m.at, m.doel, m.reden].join('|')).digest('hex').slice(0, 20);
  const kort = t => String(t || '').slice(0, 280);
  /* Welke meldingen staan open: die van NA het laatste besluit. Niet op tijd
     vergeleken (twee meldingen in dezelfde milliseconde als het besluit vielen
     dan weg), maar op wat de beoordelaar toen voor zich had: bij De Salon het
     aantal in de lijst, bij Pulse de melders op sleutel. */
  const salonOpen = p => (Array.isArray(p.meldingen) ? p.meldingen : []).slice((p.moderatie && p.moderatie.gezien) || 0);
  const pulseOpen = p => Object.entries(p.melders || {})
    .filter(([k, m]) => !p.moderatie || !(p.moderatie.gezienKeys || []).includes(k) || String(m.at || '') > String(p.moderatie.at || ''))
    .map(([, m]) => m);

  const bericht = (sleutel, note) => {
    if (!notify || !sleutel) return;
    try { notify(sleutel, Object.assign({ icon: 'schild', scope: 'salon' }, note)); }
    catch (e) { /* een melding die niet aankomt, draait het besluit niet terug */ }
  };
  /* De melders horen de uitkomst; wat er met een persoon is gedaan, hoort alleen die persoon. */
  const naarMelders = (sleutels, waar, wat, link) => { for (const k of new Set(sleutels)) if (/^user-\d+$/.test(String(k)))
    bericht(k, { title: 'Je melding is bekeken', body: 'Een medewerker van RTG heeft je melding ' + waar + ' bekeken. ' + wat, link }); };
  const media = require('./moderatie-media')({ db, save, bericht, keyVanCodenaam, nu, kort });
  /* Wat er van een schrijver is weggehaald: De Salon en Pulse bewaren het bericht zelf. */
  const eigenDossiers = () => [].concat(
    salonPosts().filter(p => p.moderatie).map(p => ({ soort: 'salon', naam: 'De Salon', id: p.id, key: p.authorKey || p.key, codenaam: p.author,
      tekst: p.text, d: p.moderatie, scherm: '/apps/salon.html', terug: () => { p.weg = false; return true; }, definitief() {} })),
    pulsePosts().filter(p => p.moderatie).map(p => ({ soort: 'pulse', naam: 'Pulse', id: p.id, key: p.key, codenaam: p.codenaam,
      tekst: p.tekst, d: p.moderatie, scherm: '/apps/pulse.html', terug: () => { p.weg = false; p.verborgen = false; return true; }, definitief() {} })));
  const bezwaar = maakBezwaar({ save, bericht, nu, kort, dossiers: () => eigenDossiers().concat(media.dossiers()) });

  function wachtrij(kijker) {
    const uit = bezwaar.open(kijker).concat(media.open());
    for (const p of salonPosts()) {
      const open = salonOpen(p);
      if (!open.length) continue;
      uit.push({ soort: 'salon', id: String(p.id), codenaam: p.author || null, tekst: kort(p.text),
        melders: open.length, redenen: open.map(m => m.reden).filter(Boolean).slice(0, 5),
        verborgen: !!p.weg, sinds: open[0].at, eerderBesluit: p.moderatie ? p.moderatie.besluit : null });
    }
    for (const p of pulsePosts()) {
      if (p.weg && !(p.moderatie && p.moderatie.besluit === 'weghalen') && !p.verborgen) continue; // door de schrijver zelf weggehaald
      const open = pulseOpen(p);
      if (!open.length) continue;
      uit.push({ soort: 'pulse', id: String(p.id), codenaam: p.codenaam || null, tekst: kort(p.tekst),
        melders: open.length, redenen: open.map(m => m.reden).filter(Boolean).slice(0, 5),
        verborgen: !!p.verborgen, sinds: open.map(m => m.at).sort()[0], eerderBesluit: p.moderatie ? p.moderatie.besluit : null });
    }
    reports().forEach((m) => {
      if (m.afgehandeld) return;
      uit.push({ soort: 'persoon', id: idVan(m), codenaam: m.codenaamDoel || null, tekst: kort(m.reden),
        melders: 1, redenen: [], verborgen: false, sinds: m.at, eerderBesluit: null });
    });
    uit.sort((a, b) => String(a.sinds || '').localeCompare(String(b.sinds || '')));
    return { status: 200, ok: true, open: uit.length, verborgen: uit.filter(x => x.verborgen).length, wachtrij: uit.slice(0, 200) };
  }

  const BESLUITEN = { salon: ['terugzetten', 'weghalen'], pulse: ['terugzetten', 'weghalen'], persoon: ['afgehandeld'] };

  /* Geeft bij Clips, Theater, Podium en Vonk een belofte: daar worden de melders eerst opgezocht. */
  function beslis({ soort, id, besluit, reden, door } = {}) {
    const wie = String(door || '').trim(), waarom = String(reden || '').trim();
    if (!wie) return { status: 403, error: 'Een melding beoordeelt een mens op naam.' };
    if (!media.kent(soort) && (!BESLUITEN[soort] || !BESLUITEN[soort].includes(besluit))) return { status: 400, error: 'Kies een geldig besluit.' };
    if (waarom.length < 10) return { status: 400, error: 'Schrijf op wat u zag en waarom u zo beslist (minstens tien tekens).' };
    const opnieuw = bezwaar.beslis({ soort, id, besluit, door: wie, reden: waarom.slice(0, 300) });
    if (opnieuw) return opnieuw;
    if (media.kent(soort)) return media.beslis({ soort, id, besluit, door: wie, reden: waarom.slice(0, 300) });
    const stempel = { besluit, door: wie, at: nu(), reden: waarom.slice(0, 300), gedeeld: true };
    if (soort === 'persoon') {
      const m = reports().find(x => !x.afgehandeld && idVan(x) === String(id));
      if (!m) return { status: 404, error: 'Deze melding staat niet (meer) open.' };
      m.afgehandeld = stempel;
      save();
      naarMelders([m.door], 'over een lid', 'Hij is afgehandeld.');
      return { status: 200, ok: true, soort, id: idVan(m), besluit };
    }
    const p = soort === 'salon' ? salonPosts().find(x => String(x.id) === String(id))
      : pulsePosts().find(x => String(x.id) === String(id));
    if (!p) return { status: 404, error: 'Dit bericht bestaat niet meer.' };
    if (!(soort === 'salon' ? salonOpen(p) : pulseOpen(p)).length) return { status: 409, error: 'Op dit bericht staat geen open melding.' };
    const terug = besluit === 'terugzetten';
    const melders = soort === 'salon' ? salonOpen(p).map(m => m.key) : pulseOpen(p).map(m => Object.keys(p.melders).find(k => p.melders[k] === m));
    if (soort === 'salon') p.weg = !terug;
    else { p.verborgen = false; if (!terug) p.weg = true; }
    p.moderatie = Object.assign(stempel, soort === 'salon'
      ? { gezien: (p.meldingen || []).length } : { gezienKeys: Object.keys(p.melders || {}) });
    save();
    /* De schrijver hoort het, in beide richtingen. Dat een post stil verdween
       en niemand wist waarom, was de helft van het probleem. */
    const scherm = soort === 'salon' ? '/apps/salon.html' : '/apps/pulse.html';
    bericht(p.authorKey || p.key || null, terug
      ? { title: 'Je bericht staat er weer', body: 'Een medewerker van RTG heeft de meldingen over je bericht bekeken en het teruggezet.', link: scherm }
      : { title: 'Je bericht is weggehaald', body: 'Een medewerker van RTG heeft je bericht na meldingen bekeken en weggehaald. Ben je het er niet mee eens, dan kijkt een andere medewerker opnieuw.',
        link: maakBezwaar.bezwaarLink(scherm, soort, p.id) });
    naarMelders(melders, soort === 'salon' ? 'in De Salon' : 'in Pulse', terug ? 'Het bericht blijft staan.' : 'Het bericht is weggehaald.', scherm);
    return { status: 200, ok: true, soort, id: String(p.id), besluit, zichtbaar: terug };
  }

  return { wachtrij, beslis, BESLUITEN, bezwaarMaak: bezwaar.maak, bezwaarStand: bezwaar.stand };
};

/* Heeft een mens dit bericht al bekeken en laten staan? Dan verbergt een
   volgende drie-meldingenronde het niet meer vanzelf. Een plek, twee lezers. */
module.exports.beoordeeldGoed = p => !!(p && p.moderatie && p.moderatie.besluit === 'terugzetten');
