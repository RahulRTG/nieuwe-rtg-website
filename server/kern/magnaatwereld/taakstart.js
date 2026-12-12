/* Toelating en aanmaak van één actief trainingsdossier, met de bestaande kantoor- en schakelgrenzen. */
'use strict';
const SCENARIOS = require('./scenarios');
module.exports = ({ opId, tekst, controle, speler, zorgDienst, publiekeTaak, publiekeDienst, maakDossier, id, nu, log, save, publiekeSpeler, graaf, werkprocessen }) => {
  function taakStart(key, functieId, apparaat) {
    const c = opId[tekst(functieId, 100)];
    if (!c) return { status: 404, error: 'Deze RTG-functie staat niet in de spelbrug.' };
    if (!controle.beschikbaar('functie', c.id) || !controle.beschikbaar('api', 'POST /api/member/magnaat/taak/start')) {
      return { status: 423, error: 'Deze functie staat in de Magnaat-controlekamer tijdelijk uit. Vraag de verantwoordelijke kantoorcoördinator om de status te controleren.' };
    }
    apparaat = apparaat === 'pda' ? 'pda' : 'computer';
    const p = speler(key);
    const dienst = zorgDienst(key, p);
    const bestaand = p.taken.find(t => t.status === 'bezig');
    if (bestaand) return { status: 409, error: 'Maak eerst de actieve opdracht af.', taak: publiekeTaak(bestaand) };
    const basis = SCENARIOS[c.spelvorm] || SCENARIOS.puzzel;
    const dossier = dienst.dossiers.find(d => d.functieId === c.id && d.status !== 'klaar');
    const gebeurtenis = publiekeDienst(dienst).gebeurtenis;
    const dossierData = maakDossier(key, c, dienst);
    const taak = {
      id: id('taak'), functieId: c.id, functieNaam: c.naam,
      titel: basis.titel + ' · ' + c.naam,
      briefing: (dossier ? gebeurtenis.titel + ' in ' + gebeurtenis.stad + '. ' : '') +
        basis.briefing + ' Je gebruikt hierbij de trainingskopie van ' + c.naam + '.',
      apparaat, spelvorm: c.spelvorm, veiligheidsniveau: c.veiligheidsniveau,
      dossier: dossierData, dagdienst: !!dossier, status: 'bezig', stap: 0, punten: 0,
      stappen: [{
        soort: 'software', doel: c.software.sleutel, schermNaam: c.software.naam,
        vraag: 'Open ' + c.software.naam + ' in het echte RTG OS op je ' + apparaat + '.',
        opties: [], uitleg: 'Het juiste RTG-scherm is geopend in de afgeschermde trainingskopie.'
      }].concat(basis.stappen.map(s => ({ soort: 'keuze', vraag: s.vraag, opties: s.opties.slice(), juist: s.juist, uitleg: s.uitleg }))),
      feedback: '', gestart: nu()
    };
    if (dossier) { dossier.status = 'bezig'; dossier.taakId = taak.id; }
    p.taken.unshift(taak);
    if (p.taken.length > 40) p.taken.length = 40;
    log('taak-gestart', key, c.id + ' op ' + apparaat);
    save();
    return { ok: true, taak: publiekeTaak(taak), speler: publiekeSpeler(p) };
  }

  function kiesKantoor(key, kantoorId, rol) {
    const kantoor = graaf().kantoren.find(k => k.id === tekst(kantoorId, 80));
    if (!kantoor) return { status: 404, error: 'Deze RTG-werkruimte staat niet in de actuele codescan.' };
    const rollen = [kantoor.naam + '-medewerker', kantoor.naam + '-coördinator', 'Trainee'];
    rol = tekst(rol, 80) || rollen[0];
    if (!rollen.includes(rol)) return { status: 400, error: 'Kies een rol die bij deze werkruimte hoort.' };
    const p = speler(key);
    p.kantoor = { id: kantoor.id, naam: kantoor.naam, rol, gekozen: nu() };
    log('kantoor-gekozen', key, kantoor.naam + ' · ' + rol);
    save();
    return { ok: true, kantoor: Object.assign({}, p.kantoor), speler: publiekeSpeler(p) };
  }

  function werkprocesStart(key, workflowId, apparaat) {
    const workflow = werkprocessen().find(w => w.id === tekst(workflowId, 100));
    if (!workflow) return { status: 404, error: 'Dit volledige werkproces bestaat nog niet.' };
    if (!controle.beschikbaar('api', 'POST /api/member/magnaat/werkproces/start')) {
      return { status: 423, error: 'Volledige werkprocessen staan in de Magnaat-trainingsomgeving tijdelijk uit.' };
    }
    const p = speler(key);
    const bestaand = p.taken.find(t => t.status === 'bezig');
    if (bestaand) return { status: 409, error: 'Maak eerst het actieve dossier af.', taak: publiekeTaak(bestaand) };
    apparaat = apparaat === 'pda' ? 'pda' : 'computer';
    p.kantoor = { id: workflow.afdeling, naam: workflow.afdelingNaam, rol: workflow.rol, gekozen: nu() };
    const dienst = zorgDienst(key, p);
    const capability = { id: workflow.id, naam: workflow.naam, spelvorm: workflow.spelvorm };
    const dossier = maakDossier(key, capability, dienst);
    dossier.onderwerp = workflow.naam;
    dossier.werklog = [];
    const taak = {
      id: id('taak'), workflowId: workflow.id, functieId: 'workflow-' + workflow.id,
      functieNaam: workflow.naam, titel: 'Volledig werkdossier · ' + workflow.naam,
      briefing: workflow.briefing, apparaat, spelvorm: workflow.spelvorm,
      veiligheidsniveau: workflow.veiligheidsniveau, afdeling: workflow.afdelingNaam,
      rol: workflow.rol, dossier, dagdienst: false, status: 'bezig', stap: 0, punten: 0,
      stappen: workflow.stappen.map(s => Object.assign({}, s, {
        opties: Array.isArray(s.opties) ? s.opties.slice() : [],
        velden: Array.isArray(s.velden) ? s.velden.map(v => Object.assign({}, v, { opties: Array.isArray(v.opties) ? v.opties.slice() : undefined })) : undefined
      })),
      feedback: '', gestart: nu()
    };
    p.taken.unshift(taak);
    if (p.taken.length > 40) p.taken.length = 40;
    log('werkproces-gestart', key, workflow.naam + ' · ' + workflow.rol);
    save();
    return { ok: true, taak: publiekeTaak(taak), speler: publiekeSpeler(p) };
  }

  return { taakStart, kiesKantoor, werkprocesStart };
};
