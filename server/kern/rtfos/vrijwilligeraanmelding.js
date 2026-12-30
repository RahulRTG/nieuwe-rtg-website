/* Foundation OS, deel "vrijwilligeraanmelding": zelf vrijwilliger worden.

   De buurtpagina zei "Vrijwilliger worden" en kwam uit op een veld voor een code die je
   alleen van een coördinator krijgt. Wie zich wilde aanmelden, kon nergens heen.

   Nu meldt iemand zich aan met het eigen account. Die rij staat in HETZELFDE register als
   de vrijwilligers die het kantoor inschrijft, met het account er meteen aan. Op die rij
   staat een CODENAAM en geen naam, adres of nummer: het gesprek loopt via berichten van RTG.

   EEN MENS BESLIST. Aannemen, uitnodigen voor een kennismaking en afwijzen zijn drie knoppen
   op kantoor. Nee zeggen vraagt een reden, en die krijgt de aanmelder te lezen. De VOG en de
   gedragscode blijven een eigen grendel (./vrijwilligers-inzet.js): aangenomen is nog niet
   ingezet.

   STOPPEN KAN ALTIJD, zonder reden. Wie stopt gaat van zijn projecten en komende activiteiten
   af, en de coördinator hoort dat er een plek openvalt.

   NIEMAND REAGEERT: na veertien dagen horen de coördinatoren het nog een keer, na zestig
   dagen sluit de aanmelding en staat er eerlijk bij dat niemand heeft beslist. Een aanmelding
   die nergens toe leidde, gaat na negentig dagen uit het register.

   16 EN 17 kan met een ouder (./vrijwilligerouder.js; de grens staat in ./vrijwilligerleeftijd.js). */
'use strict';
const klok = require('../../lib/klok');
const { leeftijdVan } = require('../../lib/leeftijd');
const OPEN = ['aangemeld', 'kennismaking'];
const LINK = '/apps/foundation/os-vrijwilliger.html';

module.exports = (ctx, daden) => {
  const nu = () => new Date(klok.nu()).toISOString();
  const { rid, schoon, S, audit, save, meld, RECHTEN, leeftijd } = ctx;
  const { eigenBeeld, werkBij, urenDoor, DAGDELEN } = daden;
  const lid = key => /^user-\d+$/.test(String(key || ''));
  const stadNaam = id => (ctx.stadVan(id) || {}).naam || 'uw stad';
  const inBehandeling = v => v.via === 'zelf' && OPEN.includes(v.status);
  const bericht = (v, title, body) => { if (v.account) meld(v.account, { icon: 'foundation', title, body, link: LINK }); };
  function coordinatoren(stad, title, body) {
    for (const key of new Set(S().zetels.filter(z => z.stad === stad && (RECHTEN[z.rol] || []).includes('vrijwilliger.beheren')).map(z => z.key)))
      meld(key, { icon: 'foundation', title, body, link: '/apps/foundation/os.html' });
  }
  const steden = () => S().steden.filter(s => s.status === 'actief' && (s.vlaggen || []).includes('volunteer_management'))
    .map(s => ({ id: s.id, naam: s.naam }));
  const mijnRijen = key => S().vrijwilligers.filter(v => v.account === key);
  const eigen = (key, id) => mijnRijen(key).find(v => v.id === String(id || '')) || null;
  const beeld = v => ({ id: v.id, stad: stadNaam(v.stad), status: v.status, sinds: v.at, wacht: inBehandeling(v), wachtOpOuder: leeftijd.wachtOpOuder(v),
    besluit: v.besluit ? { uitslag: v.besluit.uitslag, uitleg: v.besluit.uitleg, at: v.besluit.at } : null,
    kanStoppen: v.status !== 'gestopt', werk: ['actief', 'inactief'].includes(v.status) ? eigenBeeld(v) : null });
  const ACCOUNT = { status: 403, error: 'Hiervoor is een eigen RTG-account nodig; een gratis account is genoeg.' };

  function mijn(key, { geboren } = {}) {
    if (!lid(key)) return ACCOUNT;
    return { ok: true, steden: steden(), dagdelen: DAGDELEN, vanaf: leeftijd.VANAF, ouderNodig: jong(leeftijdVan(geboren)), dossiers: mijnRijen(key).slice(-10).reverse().map(beeld) };
  }
  const jong = l => l != null && l < leeftijd.VOLWASSEN;
  function meldAan(key, { codenaam, geboren }, b) {
    if (!lid(key)) return ACCOUNT;
    b = b || {};
    const jaren = leeftijdVan(geboren);
    if (jaren == null || jaren < leeftijd.VANAF) return { status: 403, error: 'Aanmelden als vrijwilliger kan vanaf ' + leeftijd.VANAF + ' jaar.' };
    const stad = steden().find(s => s.id === String(b.stad || ''));
    if (!stad) return { status: 400, error: 'Kies een stad uit de lijst.' };
    const al = mijnRijen(key).find(v => v.stad === stad.id && v.status !== 'gestopt');
    if (al) return { ok: true, al: true, dossier: beeld(al) };
    const waarom = schoon(b.waarom, 400);
    if (waarom.length < 10) return { status: 400, error: 'Schrijf in een of twee zinnen wat u wilt doen.' };
    const o = jong(jaren) ? ouder.vraagt(key, geboren, b) : {};
    if (o.error) return o;
    if (S().vrijwilligers.length >= 100000) return { status: 400, error: 'Het vrijwilligersregister zit vol.' };
    const v = { id: rid(), stad: stad.id, naam: schoon(codenaam, 80) || 'Vrijwilliger', contact: '', via: 'zelf', waarom,
      account: key, accountSinds: nu(), status: 'aangemeld',
      beschikbaar: (Array.isArray(b.beschikbaar) ? b.beschikbaar : []).map(String).filter(x => DAGDELEN.includes(x)),
      talen: [], vaardigheden: [], rijbewijs: false, voertuig: false, gedragscode: false, vogGeldigTot: null,
      trainingen: [], uren: [], projecten: [], evaluaties: [], at: nu(), ...o };
    S().vrijwilligers.push(v);
    audit('vrijwilliger:' + v.id, 'vrijwilliger.zelf-aangemeld', v.id, 'stad ' + stad.naam);
    if (v.ouder) ouder.gevraagd(v);
    else coordinatoren(v.stad, 'Nieuwe aanmelding', 'Iemand wil vrijwilliger worden bij RTF ' + stad.naam + '. De aanmelding staat bij Vrijwilligers.');
    save();
    return { ok: true, dossier: beeld(v) };
  }

  /* Van de projecten en de komende activiteiten af. Wat al gedaan is blijft staan. */
  function maakVrij(v, s = S()) {
    const vandaag = nu().slice(0, 10);
    for (const p of s.projecten) if (Array.isArray(p.vrijwilligers)) p.vrijwilligers = p.vrijwilligers.filter(x => x !== v.id);
    let plekken = 0;
    for (const a of s.activiteiten) {
      if (!(a.begeleiders || []).includes(v.id) || (a.wanneer && a.wanneer < vandaag) || ['afgerond', 'afgelast'].includes(a.status)) continue;
      a.begeleiders = a.begeleiders.filter(x => x !== v.id); plekken++;
    }
    for (const u of s.uitleen) if (u.vrijwilligerId === v.id && ['gevraagd', 'lopend'].includes(u.status)) u.status = 'beeindigd';
    v.projecten = [];
    return plekken;
  }
  /* Geeft terug wie er bericht krijgt, als functie: met een code loopt dit in een transactie,
     en een bericht hoort pas als die vaststaat. */
  function stopRij(v, door, staat) {
    const wachtte = inBehandeling(v), plekken = maakVrij(v, staat);
    v.status = 'gestopt'; v.gestopt = { door, at: nu() };
    audit('vrijwilliger:' + v.id, 'vrijwilliger.zelf-gestopt', v.id, wachtte ? 'aanmelding ingetrokken' : 'werk beeindigd', staat);
    return () => coordinatoren(v.stad, wachtte ? 'Aanmelding ingetrokken' : 'Een vrijwilliger stopt', wachtte
      ? 'Een aanmelding bij RTF ' + stadNaam(v.stad) + ' is ingetrokken. U hoeft niets te doen.'
      : (v.via === 'zelf' ? v.naam : 'Een vrijwilliger') + ' stopt bij RTF ' + stadNaam(v.stad) + '.' + (plekken ? ' Bij ' + plekken + (plekken === 1 ? ' komende activiteit' : ' komende activiteiten') + ' valt een plek open.' : ''));
  }
  function stop(key, id) {
    const v = lid(key) ? eigen(key, id) : null;
    if (!v) return { status: 404, error: 'Dit dossier staat niet bij uw account.' };
    if (v.status !== 'gestopt') { const stil = leeftijd.wachtOpOuder(v), zeg = stopRij(v, 'zelf'); if (!stil) zeg(); save(); }
    return { ok: true, dossier: beeld(v) };
  }
  const metEigen = (key, id, doe) => {
    const v = lid(key) ? eigen(key, id) : null;
    if (!v) return { status: 404, error: 'Dit dossier staat niet bij uw account.' };
    const r = doe(v); if (!r.error) save();
    return r;
  };
  const zet = (key, id, b) => metEigen(key, id, v => werkBij(S(), v, b));
  const uren = (key, id, b) => metEigen(key, id, v => urenDoor(S(), v, b));

  const ouder = require('./vrijwilligerouder')(ctx, { bericht, coordinatoren, stadNaam, stopRij });
  // beslissen en de ronde: ./vrijwilligeraanmelding-kantoor.js
  const { besluit, verloop } = require('./vrijwilligeraanmelding-kantoor')(ctx, { inBehandeling, bericht, coordinatoren, stadNaam, ouderRonde: ouder.ronde });

  /* Het account gaat weg. Een dossier zonder werk verdwijnt; bij gewerkte uren blijven de
     uren staan (jaarverslag, subsidie) en gaat de persoon eruit. */
  function vergeet(key) {
    ouder.ouderVertrekt(key);
    const s = S(), van = s.vrijwilligers.filter(v => v.account === key);
    for (const v of van) {
      maakVrij(v);
      Object.assign(v, { naam: 'Vertrokken vrijwilliger', contact: '', status: 'gestopt', talen: [], vaardigheden: [], beschikbaar: [],
        evaluaties: [], gemeldeUren: [], geweigerdeUren: [], vogGeldigTot: null });
      for (const veld of ['account', 'accountSinds', 'waarom', 'besluit', 'persoonscode_id', 'ouder']) delete v[veld];
    }
    if (van.length) s.vrijwilligers = s.vrijwilligers.filter(v => !van.includes(v) || (v.uren || []).length);
    return van.length;
  }
  return { mijn, meldAan, stop, stopRij, zet, uren, besluit, verloop, vergeet, bericht, inBehandeling, ouder };
};
