/* EEN GEGRONDE MELDING OVER EEN PROFIEL UIT EEN GEZIN. Hoort bij ./moderatie-besluit.js.

   Een kind krijgt geen maatregel. De ouder die het gezin beheert hoort vanzelf dat er een melding
   klopte en of er iets is weggehaald, met de weg naar bezwaar en hulp. Nooit wie meldde.

   NIET VANZELF als het bericht iemand in gevaar kan brengen. Dan komt er een taak in de wachtrij
   en beslist een mens op naam of de ouder bericht krijgt. Dat is zo als:
   - de medewerker aanvinkt dat een volwassene uit het gezin erbij betrokken is of dat er een
     beschermzaak loopt. Dat weet alleen een mens: een beschermzaak draagt met opzet geen
     identiteit (./beschermzaak/index.js), dus deze code kan hem niet opzoeken en doet dat ook niet;
   - de melding uit het gezin zelf komt, of over een volwassene uit het gezin gaat;
   - er over een volwassene uit het gezin nog een melding open staat of een maatregel loopt;
   - er geen ouder met een account te vinden is.
   Kan er geen antwoord komen, dan is het een taak: niet weten is hier geen ja.

   WEGHALEN gaat over het verhaal van het kind, het enige wat een gezinsprofiel openbaar zet. Het
   wordt verborgen en vervalt zoals elk verhaal na een dag. */
'use strict';
const SCHERM = '/apps/app.html';
const { bezwaarLink } = require('./moderatie-bezwaar');

module.exports = ({ save, bericht, nu, kort, sociaal, reports, idVan, maatregel, gezin }) => {
  const isGezin = m => String((m || {}).doel || '').startsWith('rtf:');
  const kring = m => { try { return gezin ? gezin.kring(m.doel) : null; } catch (e) { return null; } };
  const verhalen = () => (sociaal.aanwezig(['stories']).length ? sociaal.lijst('stories') : []);
  const verhaalVan = m => verhalen().find(s => s.van === m.doel && !s.weg && Date.now() - Date.parse(s.at) < 86400000) || null;

  // wat de wachtrij bij een gemeld profiel laat zien; de foto zelf ziet het kantoor niet
  const rij = m => { const s = isGezin(m) && verhaalVan(m); return { gezin: isGezin(m), ...(s ? { heeftVerhaal: true, verhaal: kort(s.tekst) } : {}) }; };

  function waarom(m, k, betrokken) {
    const uit = [];
    if (betrokken) uit.push('Een volwassene uit het gezin is erbij betrokken, of er loopt een beschermzaak.');
    if (k && !k.kind) uit.push('De melding gaat over een volwassene uit het gezin.');
    if (k && k.leden.includes(m.door)) uit.push('De melding komt uit het gezin zelf.');
    if (k && k.volwassenen.some(v => reports().some(r => r !== m && r.doel === v && !r.afgehandeld) || (maatregel && maatregel.actief(v).length)))
      uit.push('Over een volwassene uit het gezin loopt al een melding of maatregel.');
    if (!k || (k.kind && !k.ouder)) uit.push('Er is geen ouder met een eigen account gevonden.');
    return uit;
  }

  function vertel(m, k) {
    const weg = !!m.dossier.verhaal;
    m.gezin.stand = 'verteld'; m.gezin.aan = k.ouder;
    save();
    bericht(k.ouder, { title: 'Een melding over uw kind', link: bezwaarLink(SCHERM, 'gezin', idVan(m)),
      body: 'Een medewerker van RTG bekeek een melding over een profiel van uw kind. ' + (weg ? 'Er is inhoud weggehaald. ' : 'De melding klopte. Er is niets weggehaald. ') +
        'Lees waarom, hoe u bezwaar maakt en waar u hulp vindt.' });
    gezin.aanKind({ code: k.code, profielId: k.profielId, tekst: (weg ? 'RTG heeft je verhaal weggehaald na een melding. ' : 'RTG heeft een melding over jou bekeken. ') +
      'Je ouder kan lezen waarom. Praat er samen over, of met iemand die je vertrouwt.' });
  }

  /* Na het besluit over de melding (dat kan maar een keer). `m` is dan net afgehandeld. */
  function gegrond(m, { door, reden, weghalen, betrokken }) {
    const k = kring(m), s = weghalen ? verhaalVan(m) : null;
    if (s) s.weg = true;
    m.dossier = { besluit: 'weghalen', door, at: nu(), reden, gedeeld: true, verhaal: s ? s.id : null };
    const w = waarom(m, k, betrokken);
    m.gezin = { stand: 'taak', waarom: w, at: nu() };
    if (w.length) save(); else vertel(m, k);
    return w.length ? 'taak' : 'verteld';
  }

  function taak({ id, besluit, door, reden }) {
    const m = reports().find(x => x.gezin && x.gezin.stand === 'taak' && idVan(x) === String(id));
    if (!m) return { status: 409, error: 'Deze taak staat niet meer open.' };
    const k = kring(m);
    if (besluit === 'bericht' && !(k && k.kind && k.ouder)) return { status: 409, error: 'Er is geen ouder met een eigen account om te berichten. Kies "Geen bericht".' };
    Object.assign(m.gezin, { door, reden, beslistAt: nu() });
    /* De ouder leest de reden van NU. In de eerste kan staan waarom dit een taak werd, en juist dat
       mag thuis niemand lezen. */
    if (besluit === 'bericht') { m.gezin.eersteReden = m.dossier.reden; m.dossier.reden = reden; vertel(m, k); } else { m.gezin.stand = 'geenbericht'; save(); }
    return { status: 200, ok: true, soort: 'gezin', id: idVan(m), besluit };
  }

  const open = () => reports().filter(m => m.gezin && m.gezin.stand === 'taak').map(m => ({ soort: 'gezin', naam: 'Bericht aan een ouder', taak: true, id: idVan(m),
    codenaam: m.codenaamDoel || null, tekst: kort(m.reden), melders: 1, redenen: [], verborgen: false, sinds: m.gezin.at, eerderBesluit: null,
    waarom: m.gezin.waarom, eersteReden: m.dossier.reden, weggehaald: !!m.dossier.verhaal }));

  /* Voor het bezwaar. Alleen de ouder die het bericht kreeg, en alleen zolang hij dit kind beheert. */
  const dossiers = () => reports().filter(m => m.dossier && m.gezin).map(m => {
    const k = m.gezin.stand === 'verteld' ? kring(m) : null, s = () => verhalen().find(x => x.id === m.dossier.verhaal);
    return { soort: 'gezin', id: idVan(m), naam: 'Een melding over uw kind', codenaam: m.codenaamDoel || null, tekst: '', d: m.dossier, scherm: SCHERM,
      key: k && k.ouder && k.ouder === m.gezin.aan ? k.ouder : null, gezin: { weggehaald: !!m.dossier.verhaal },
      terug: () => { const v = s(); if (v) delete v.weg; return true; }, definitief: () => {} };
  });

  return { isGezin, verhaalVan, rij, gegrond, taak, open, dossiers };
};
