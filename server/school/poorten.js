/* School: de poorten -- wie mag wat openen.

   Vijf manieren om binnen te komen, en ze staan hier bij elkaar omdat het een
   begrip is: wie is dit, en mag die dit zien. Verspreid over de deelmodules
   zou elke laag zijn eigen versie krijgen, en dan lopen ze uit elkaar.

     schoolVan     -- de directie, met het beheer-token van de school;
     personeelVan  -- een medewerker, met zijn eigen personeel-token;
     klasVan       -- de klas: eigen klas-token, de leraar die hem geeft, een
                      teamlid, de lopende waarnemer, of de directie;
     gezinSessie   -- een gezin, via de gezins- en profielsessie;
     klasLeerling  -- een leerling in zijn klas, voor eigen werk alleen hijzelf.

   De waarnemer telt alleen zolang zijn waarneming loopt (./waarneming.js): een
   overname zonder einde is een tweede vaste leraar via de achterdeur. */
const { eigenVeld } = require('../kern/util');
const { zelfstandig } = require('../lib/leeftijd');
const { geeftKlas } = require('./waarneming');

function maakPoorten({ K, S, G, gezinVan, profielVan, verversFoundation }) {
  function metVerversing(controle, eerder) {
    const vorigeVervers = eerder?.ververs;
    controle.ververs = async () => {
      if (!controle() || typeof verversFoundation !== 'function') return false;
      if (eerder?.ververs !== vorigeVervers) return false;
      if (vorigeVervers !== undefined && (typeof vorigeVervers !== 'function' || await vorigeVervers() !== true)) return false;
      if (await verversFoundation(controle) !== true) return false;
      return eerder?.ververs === vorigeVervers && controle();
    };
    return controle;
  }
  function schoolVan(req, res) {
    const sch = eigenVeld(S(), String(req.body.schoolCode || '').trim().toUpperCase());
    if (!sch || sch.token !== String(req.body.beheerToken || '')) {
      res.status(403).json({ error: 'Onbekende school of verkeerd beheer-token.' });
      return null;
    }
    return sch;
  }
  // personeels-authenticatie: schoolcode + personeel-token (status telt apart)
  function personeelVan(req, res) {
    const sch = eigenVeld(S(), String(req.body.schoolCode || '').trim().toUpperCase());
    const tok = String(req.body.personeelToken || '');
    const p = sch && tok ? Object.values(sch.personeel || {}).find(x => x.token === tok) : null;
    if (!p) { res.status(403).json({ error: 'Onbekende school of verkeerd personeel-token.' }); return null; }
    return { sch, p };
  }

  /* klas-authenticatie: klascode + token. Toegestaan zijn:
     - het eigen klas-token (oudere, losse klassen blijven zo leesbaar);
     - het personeel-token van de leraar die de klas geeft (mits actief);
     - het beheer-token van de school (de directie kan bij alle klassen). */
  function toegankelijkeKlas(code, tok, foundation) {
    const k = eigenVeld(foundation === undefined ? K() : foundation?.klassen, code);
    let mag = false;
    if (k && tok) {
      if (k.token === tok) mag = true;
      const scholen = foundation === undefined ? S() : foundation?.scholen;
      const sch = k.schoolCode ? eigenVeld(scholen, k.schoolCode) : null;
      if (sch) {
        if (sch.token === tok) mag = true; // directie
        const p = Object.values(sch.personeel || {}).find(x => x.token === tok);
        // de eigen leraar, een teamlid (max 3 vast) of de lopende waarnemer
        if (p && p.status === 'actief' && geeftKlas(k, p)) mag = true;
      }
    }
    return mag ? k : null;
  }
  const klasCodeVan = req => String(req.body.klasCode || '').trim().toUpperCase();
  const klasTokenVan = req => String(req.body.leraarToken || req.body.personeelToken || req.body.beheerToken || '');
  const klasGrens = k => JSON.stringify([k.code, k.at, k.schoolCode, k.token, k.leraarId, k.leraren, k.waarnemer]);
  function klasVan(req, res) {
    const code = klasCodeVan(req), tok = klasTokenVan(req), k = toegankelijkeKlas(code, tok);
    if (!k) {
      res.status(403).json({ error: 'Onbekende klas of verkeerd token.' });
      return null;
    }
    const grens = klasGrens(k), eerder = req.schoolAuthority;
    let dicht = false;
    req.schoolAuthority = metVerversing((foundation) => {
      try {
        const actueel = toegankelijkeKlas(code, tok, foundation);
        dicht = dicht || !actueel || klasGrens(actueel) !== grens ||
          klasCodeVan(req) !== code || klasTokenVan(req) !== tok ||
          (eerder !== undefined && (typeof eerder !== 'function' || eerder() !== true));
      } catch (_) { dicht = true; }
      return !dicht;
    }, eerder);
    return k;
  }
  // gezins-authenticatie (ouder of kind), zoals overal in de foundation
  function gezinSessie(req, res) {
    const g = gezinVan(req, res); if (!g) return null;
    const p = profielVan(g, req.body.token);
    if (!p) { res.status(403).json({ error: 'Log opnieuw in bij je gezin.' }); return null; }
    const beheerder = p.rol === 'beheerder' || p.rol === 'ouder';
    /* Wie 18 is regelt school zelf: een ouder leest en handelt dan niet meer namens hem. */
    const ander = req.body.profielId ? eigenVeld(g.profielen, String(req.body.profielId)) : null;
    if (ander && ander.id !== p.id && zelfstandig(ander)) {
      res.status(403).json({ error: 'Dit gezinslid is 18 of ouder en regelt school zelf.' }); return null;
    }
    // wiens schoolzaken deze sessie ziet: zichzelf, en als ouder de kinderen onder de 18
    const mijnIds = beheerder ? Object.keys(g.profielen).filter(id => id === p.id || !zelfstandig(g.profielen[id])) : [p.id];
    /* En hij beslist zelf waar een ouder dat eerder voor hem deed. Hij is geen ouder: het
       gaat altijd over hemzelf, wat er ook in het verzoek staat. */
    const volwassenLeerling = !beheerder && zelfstandig(p);
    if (volwassenLeerling) req.body.profielId = p.id;
    const code = g.code, token = req.body.token, eerder = req.schoolAuthority;
    const grens = x => JSON.stringify([x.id, x.rol, x.groep, x.geboren, x.koppel, x.zelfstandig]);
    const profielGrens = grens(p); let dicht = false;
    req.schoolAuthority = metVerversing((foundation) => {
      try {
        const gezinnen = foundation === undefined ? G() : foundation?.gezinnen;
        const bron = eigenVeld(gezinnen, code), gezin = foundation === undefined ? bron : bron && JSON.parse(JSON.stringify(bron));
        const profiel = gezin && profielVan(gezin, token, foundation === undefined ? undefined : { [code]: gezin });
        dicht = dicht || !profiel || grens(profiel) !== profielGrens ||
          String(req.body.code || req.params?.code || '').toUpperCase() !== code || req.body.token !== token ||
          (eerder !== undefined && (typeof eerder !== 'function' || eerder() !== true));
      } catch (_) { dicht = true; }
      return !dicht;
    }, eerder);
    return { g, p, beheerder, mijnIds, beslist: beheerder || volwassenLeerling };
  }
  const leerlingSleutel = (gezinCode, profielId) => gezinCode + ':' + profielId;
  function leerlingVan(k, g, profielId) {
    return (k.leerlingen || []).find(l => l.sleutel === leerlingSleutel(g.code, profielId));
  }

  /* De leerling in zijn klas. Een ouder kijkt mee met zijn eigen kind; met
     `zelf` komt alleen het kind erdoor, want eigen werk maak je zelf. */
  function klasLeerling(req, res, zelf) {
    const s = gezinSessie(req, res); if (!s) return null;
    const k = eigenVeld(K(), String(req.body.klasCode || '').trim().toUpperCase());
    if (!k) { res.status(404).json({ error: 'Klas niet gevonden.' }); return null; }
    const l = leerlingVan(k, s.g, !zelf && s.beheerder && req.body.profielId ? String(req.body.profielId) : s.p.id);
    if (!l) { res.status(403).json({ error: zelf ? 'Je zit niet in deze klas.' : 'Dit kind zit niet in deze klas.' }); return null; }
    return { k, l };
  }

  return { schoolVan, personeelVan, klasVan, gezinSessie, leerlingVan, leerlingSleutel, klasLeerling };
}

module.exports = { maakPoorten };
