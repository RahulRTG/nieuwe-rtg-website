/* RTFoundation-gezin (deelmodule): het Ochtendritme -- een persoonlijk
   ochtend-lijstje (tanden poetsen, aankleden, ontbijt, tas inpakken...) dat elke
   ochtend weer op nul staat. Bewust GEEN reeks en geen record: een ketting die
   je kunt breken is druk, en druk hoort niet bij een kinderochtend. We tellen
   alleen zacht hoeveel ochtenden er deze week rond waren; een gemiste dag
   maakt niets stuk. Gedeeld per gezin (s.g), dicht voor gasten. Een kind
   beheert zijn eigen ritme; een ouder mag het ritme van een kind mee
   klaarzetten. Gemount vanuit foundation/gasten.js op de gedeelde context. */
const { eigenVeld } = require('../../kern/util');

const { zelfstandig } = require('../../lib/leeftijd');
module.exports = (ctx) => {
  const { router, nu, save, rid, schoon, familieVan } = ctx;

  // Een paar kant-en-klare stappen om mee te beginnen -- de app is meteen nuttig.
  const VOORBEELDEN = [
    'Tanden poetsen', 'Aankleden', 'Ontbijten', 'Haren doen', 'Bed opmaken',
    'Tas inpakken', 'Drinkbeker vullen', 'Jas en schoenen klaar', 'Medicijn innemen',
    'Even bewegen', 'Agenda checken', 'Ochtendgroet aan het gezin'
  ];
  const vandaagStr = () => new Date().toISOString().slice(0, 10);

  function bak(g) {
    if (!g.ochtend || typeof g.ochtend !== 'object') g.ochtend = {};
    return g.ochtend;
  }
  /* KIJKEN LEGT NIETS VAST. Elke ochtend begint schoon, en voor wie alleen kijkt
     is dat een som en geen handeling: hetzelfde ritme, met een leeg afvinklijstje
     als het van een andere dag is. Hier stond persoon() ook voor het bord, en die
     bewaart de nieuwe dag -- op PostgreSQL weigert de opslag een lezing die
     ongemerkt schrijft, en was het bord elke ochtend een foutmelding. */
  function kijk(g, pid) {
    const p = eigenVeld(g.ochtend, pid) || {};
    return { stappen: Array.isArray(p.stappen) ? p.stappen : [],
      rond: Array.isArray(p.rond) ? p.rond : p.laatste ? [p.laatste] : [],
      done: p.dag === vandaagStr() && Array.isArray(p.done) ? p.done : [] };
  }
  // haal (of maak) het ritme-object om het te WIJZIGEN, met de dag-reset ingebouwd
  function persoon(g, pid) {
    const o = bak(g);
    if (!o[pid] || typeof o[pid] !== 'object') o[pid] = { stappen: [], dag: '', done: [], rond: [] };
    const p = o[pid];
    if (!Array.isArray(p.stappen)) p.stappen = [];
    if (!Array.isArray(p.rond)) p.rond = p.laatste ? [p.laatste] : [];   // oude reeks-data zacht meenemen
    if (p.dag !== vandaagStr()) { p.dag = vandaagStr(); p.done = []; }   // nieuwe ochtend: schoon lijstje
    return p;
  }
  // hoeveel ochtenden waren de laatste zeven dagen rond -- meer houden we niet bij
  function week(p) {
    const grens = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
    return p.rond.filter(d => d >= grens).length;
  }
  const naamVan = (g, pid) => (pid && g.profielen[pid] ? g.profielen[pid].naam : '');
  // voor wie: een echt profiel uit dit gezin, en anders jezelf
  const doelVan = (s, voor) => (eigenVeld(s.g.profielen, voor) ? String(voor) : s.p.id);
  const isGastPid = (g, pid) => !!(g.profielen[pid] && g.profielen[pid].rol === 'gast');
  // wie mag het ritme van 'doel' beheren: jezelf, of een ouder/beheerder voor een ander
  function magBeheer(s, doelPid) {
    if (doelPid === s.p.id) return true;
    if (zelfstandig(s.g.profielen[doelPid])) return false; // 18 of ouder: zijn eigen ritme
    return ['beheerder', 'ouder'].includes(s.p.rol) && !isGastPid(s.g, doelPid);
  }

  /* ---------- de stappen van een ritme klaarzetten ---------- */
  router.post('/gezin/ochtend/stap', (req, res) => {
    const s = familieVan(req, res); if (!s) return;
    const doelPid = doelVan(s, req.body.voor);
    if (isGastPid(s.g, doelPid)) return res.status(400).json({ error: 'Een gast heeft geen ochtendritme.' });
    if (!magBeheer(s, doelPid)) return res.status(403).json({ error: 'Je kunt alleen je eigen ritme klaarzetten.' });
    const tekst = schoon(req.body.tekst, 60);
    if (!tekst) return res.status(400).json({ error: 'Wat is de stap?' });
    const staat = kijk(s.g, doelPid).stappen;                 // eerst kijken: wie niets toevoegt, wijzigt niets
    if (staat.length >= 20) return res.status(400).json({ error: 'Twintig stappen is genoeg voor een ochtend.' });
    if (staat.some(x => x.tekst.toLowerCase() === tekst.toLowerCase())) return res.json({ ok: true });
    persoon(s.g, doelPid).stappen.push({ id: rid(3), tekst }); save();
    res.json({ ok: true });
  });
  router.post('/gezin/ochtend/stap/verwijder', (req, res) => {
    const s = familieVan(req, res); if (!s) return;
    const doelPid = doelVan(s, req.body.voor);
    if (!magBeheer(s, doelPid)) return res.status(403).json({ error: 'Je kunt alleen je eigen ritme aanpassen.' });
    const p = persoon(s.g, doelPid);
    p.stappen = p.stappen.filter(x => x.id !== req.body.stapId);
    p.done = p.done.filter(id => id !== req.body.stapId); save();
    res.json({ ok: true });
  });

  /* ---------- vandaag afvinken (alleen je eigen ritme) ---------- */
  router.post('/gezin/ochtend/vink', (req, res) => {
    const s = familieVan(req, res); if (!s) return;
    const p = persoon(s.g, s.p.id);
    const stap = p.stappen.find(x => x.id === req.body.stapId);
    if (!stap) return res.status(404).json({ error: 'Die stap staat niet in je ritme.' });
    const aan = req.body.aan === true;
    const had = p.done.includes(stap.id);
    if (aan && !had) p.done.push(stap.id);
    if (!aan && had) p.done = p.done.filter(id => id !== stap.id);
    // net alles af vandaag, en vandaag nog niet geteld -> vandaag telt mee ("af is af")
    const allesAf = p.stappen.length > 0 && p.stappen.every(x => p.done.includes(x.id));
    let netKlaar = false;
    if (allesAf && !p.rond.includes(vandaagStr())) {
      p.rond.push(vandaagStr());
      if (p.rond.length > 30) p.rond = p.rond.slice(-30);
      netKlaar = true;
    }
    save();
    res.json({ ok: true, klaar: allesAf, netKlaar, week: week(p) });
  });

  /* ---------- het overzicht: mijn ritme van vandaag + het gezinsbord ---------- */
  router.get('/gezin/:code/ochtend', (req, res) => {
    const s = familieVan(req, res); if (!s) return;
    const mij = kijk(s.g, s.p.id);
    const klaarVandaag = p => p.stappen.length > 0 && p.stappen.every(x => p.done.includes(x.id));
    // het gezinsbord: elk niet-gast-lid en of het vandaag al rond is. Op naam
    // gesorteerd -- het is een bord om elkaar te zien, geen ranglijst.
    const bord = Object.entries(s.g.profielen)
      .filter(([, pr]) => pr.rol !== 'gast')
      .map(([id, pr]) => {
        const p = kijk(s.g, id);
        return { pid: id, naam: pr.naam, avatar: pr.avatar, kleur: pr.kleur,
          heeftRitme: p.stappen.length > 0, klaar: klaarVandaag(p),
          gedaan: p.done.filter(d => p.stappen.some(x => x.id === d)).length,
          totaal: p.stappen.length, week: week(p) };
      })
      .sort((a, b) => a.naam.localeCompare(b.naam));
    res.json({
      mijn: {
        stappen: mij.stappen.map(x => ({ id: x.id, tekst: x.tekst, af: mij.done.includes(x.id) })),
        klaar: klaarVandaag(mij), week: week(mij)
      },
      voorbeelden: VOORBEELDEN,
      bord,
      // een ouder/beheerder mag ook de ritmes van de kinderen klaarzetten
      kinderen: ['beheerder', 'ouder'].includes(s.p.rol)
        ? Object.entries(s.g.profielen)
          .filter(([id, pr]) => pr.rol !== 'gast' && id !== s.p.id && !zelfstandig(pr))
          .map(([id, pr]) => ({ pid: id, naam: pr.naam,
            stappen: kijk(s.g, id).stappen.map(x => ({ id: x.id, tekst: x.tekst })) }))
        : [],
      mijnId: s.p.id, magKinderen: ['beheerder', 'ouder'].includes(s.p.rol)
    });
  });
};
