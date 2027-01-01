/* Foundation OS, deel "vrijwilligerouder": DE OUDER VAN EEN VRIJWILLIGER VAN 16 OF 17 (besluit
   eigenaar, 30 december 2026; de grens zelf staat in ./vrijwilligerleeftijd.js).

   Geen vinkje van de jongere. Hij noemt zijn gezin in FoundationOS; daar staat een kind met dezelfde
   geboortedatum, en de vraag gaat naar het ACCOUNT van de ouder die dat gezin beheert. Die moet zelf
   gecontroleerd en 18+ zijn (dezelfde poort als voor een kind toevoegen). Tot de ouder ja zegt ziet
   het kantoor de aanmelding niet.

   HET ANTWOORD IS ALTIJD HETZELFDE (besluit eigenaar): "uw ouder krijgt bericht als de gegevens kloppen".
   Vinden wij geen gezin, dan staat de aanmelding er net zo bij, zonder ouder erop, en sluit zij na dezelfde
   dertig dagen. Anders kon iemand met deze vraag uitproberen welke kinderen er in een gezin zijn. Een
   gezin dat verdwijnt voordat de ouder antwoordde, gaat om dezelfde reden stil.

   INTREKKEN KAN ALTIJD, zonder reden en meteen: de jongere gaat van al zijn werk af, en hij en de
   coordinator krijgen bericht. Bestaat het gezin niet meer, dan is er geen ouder die ja zegt en
   vervalt de toestemming op dezelfde manier. Wordt de jongere 18, dan beslist hij zelf.

   Op de rij staat alleen welk account en welk profiel ja zei, en wanneer. De voornaam komt bij het
   lezen uit het gezin zelf en alleen voor die ouder. */
'use strict';
const klok = require('../../lib/klok');
const DAG = 86400000, VERVALT = 30;
const KIND_LINK = '/apps/foundation/index.html#mijn-gezin';

module.exports = (ctx, { bericht, coordinatoren, stadNaam, stopRij }) => {
  const nu = () => new Date(klok.nu()).toISOString();
  const { S, audit, save, meld, leeftijd } = ctx;
  const gezin = () => (ctx.gezinVoorJongere ? ctx.gezinVoorJongere() : null);
  const aanOuder = (v, title, body) => meld(v.ouder.key, { icon: 'foundation', title, body, link: KIND_LINK });
  const loopt = v => v.ouder && v.status !== 'gestopt';

  const niemand = at => ({ key: null, code: null, profielId: null, stand: 'gevraagd', at });
  /* Bij het aanmelden: welke ouder? Geeft { ouder } of een weigering. */
  function vraagt(key, geboren, b) {
    if (!String(b.voornaam || '').trim() || !String(b.gezin || '').trim())
      return { status: 403, hoe: 'ouder', error: 'U bent nog geen 18. Vul uw voornaam in het gezin en de gezinscode in; dan vraagt RTG uw ouder om toestemming.' };
    const g = gezin(), s = g && g.zoek({ naam: b.voornaam, kenmerk: b.gezin, geboren });
    if (!s || s.ouder === key) return { ouder: niemand(nu()) };
    return { ouder: { key: s.ouder, code: s.code, profielId: s.profielId, stand: 'gevraagd', at: nu() } };
  }
  const gevraagd = v => v.ouder.key && aanOuder(v, 'Uw kind wil vrijwilliger worden', 'Bij RTF ' + stadNaam(v.stad) + '. Dat kan alleen met uw toestemming. U beslist in Mijn gezin.');

  const mijnKinderen = key => S().vrijwilligers.filter(v => loopt(v) && key && v.ouder.key === key && leeftijd.isJongere(v));
  function overzicht(key) {
    const s = S(), vandaag = nu().slice(0, 10), g = gezin();
    return { ok: true, kinderen: mijnKinderen(key).map(v => ({ id: v.id, naam: (g && g.naam(v.ouder)) || 'Uw kind', stad: stadNaam(v.stad), stand: v.ouder.stand, at: v.ouder.at,
      werk: s.projecten.filter(p => (p.vrijwilligers || []).includes(v.id)).map(p => ({ naam: p.naam, wanneer: null }))
        .concat(s.activiteiten.filter(a => (a.begeleiders || []).includes(v.id) && (!a.wanneer || a.wanneer >= vandaag) && !['afgerond', 'afgelast'].includes(a.status))
          .map(a => ({ naam: a.naam, wanneer: ((a.wanneer || '') + ' ' + (a.tijd || '')).trim() || null }))) })) };
  }
  function eindigt(v, stand, titel, tekst) {
    const wachtte = v.ouder.stand === 'gevraagd';
    v.ouder.stand = stand; v.ouder.at = nu();
    const zeg = stopRij(v, 'ouder');
    v.besluit = { uitslag: 'ouder', uitleg: '', door: 'ouder', at: nu() };
    bericht(v, titel, tekst);
    if (!wachtte) zeg(); // van een aanmelding die nog bij de ouder lag, wist het kantoor niets
  }
  function beslis(key, volwassenOuder, b) {
    b = b || {};
    const v = mijnKinderen(key).find(x => x.id === String(b.id || ''));
    if (!v) return { status: 404, error: 'Deze aanmelding bestaat niet meer. Vanaf 18 jaar beslist uw kind zelf.' };
    if (typeof b.akkoord !== 'boolean') return { status: 400, error: 'Kies of u toestemming geeft.' };
    if (b.akkoord) {
      if (!volwassenOuder) return { status: 403, hoe: 'paspoort', error: 'Laat eerst uw paspoort controleren in RTG iD. Daarna kunt u toestemming geven.' };
      if (v.ouder.stand === 'gegeven') return Object.assign({ al: true }, overzicht(key));
      v.ouder.stand = 'gegeven'; v.ouder.at = v.at = nu();
      audit(key, 'vrijwilliger.ouder-akkoord', v.id, '');
      bericht(v, 'Uw ouder geeft toestemming', 'Uw aanmelding ligt nu bij RTF ' + stadNaam(v.stad) + '. U krijgt bericht zodra een medewerker beslist.');
      coordinatoren(v.stad, 'Nieuwe aanmelding', 'Iemand van 16 of 17 wil vrijwilliger worden bij RTF ' + stadNaam(v.stad) + '. Een ouder gaf toestemming. De aanmelding staat bij Vrijwilligers.');
    } else {
      const nieuw = v.ouder.stand === 'gevraagd';
      audit(key, nieuw ? 'vrijwilliger.ouder-nee' : 'vrijwilliger.ouder-ingetrokken', v.id, '');
      eindigt(v, nieuw ? 'geweigerd' : 'ingetrokken', nieuw ? 'Uw ouder geeft geen toestemming' : 'Uw ouder trok de toestemming in',
        nieuw ? 'Uw aanmelding bij RTF ' + stadNaam(v.stad) + ' gaat niet door.' : 'Uw vrijwilligerswerk bij RTF ' + stadNaam(v.stad) + ' stopt per direct. U staat nergens meer ingepland.');
    }
    save();
    return overzicht(key);
  }

  const weggevallen = v => eindigt(v, 'vervallen', 'Er is geen toestemming meer van een ouder', 'Uw vrijwilligerswerk bij RTF ' + stadNaam(v.stad) + ' stopt. U kunt zich opnieuw aanmelden met een ouder in FoundationOS.');
  // had de ouder nog niet geantwoord, dan is het alsof er geen gezin gevonden was
  const ouderWeg = v => { if (v.ouder.stand === 'gevraagd') v.ouder = niemand(v.ouder.at); else weggevallen(v); };
  /* De ronde (./vrijwilligeraanmelding-kantoor.js roept hem aan). */
  function ronde() {
    const g = gezin(); let n = 0;
    for (const v of S().vrijwilligers.filter(loopt)) {
      if (!leeftijd.isJongere(v)) { // 18 geworden: hij beslist zelf
        const lag = v.ouder.stand === 'gevraagd';
        delete v.ouder; n++;
        if (lag) { v.at = nu(); coordinatoren(v.stad, 'Nieuwe aanmelding', 'Iemand wil vrijwilliger worden bij RTF ' + stadNaam(v.stad) + '. De aanmelding staat bij Vrijwilligers.'); }
        bericht(v, 'U beslist nu zelf over uw vrijwilligerswerk', 'U bent 18. De toestemming van uw ouder is niet meer nodig.');
      } else if (g && v.ouder.key && !g.bestaat(v.ouder)) { ouderWeg(v); n++; }
      if (v.ouder && v.ouder.stand === 'gevraagd' && Date.parse(nu()) - Date.parse(v.ouder.at) >= VERVALT * DAG) {
        eindigt(v, 'verlopen', 'Uw aanmelding is gesloten', 'Er kwam in ' + VERVALT + ' dagen geen toestemming van een ouder. Kijk of uw ouder u met uw geboortedatum heeft toegevoegd in FoundationOS, bij Mijn gezin. U kunt zich opnieuw aanmelden.'); n++;
      }
    }
    return n;
  }
  // het account van de ouder gaat weg
  const ouderVertrekt = key => { for (const v of S().vrijwilligers.filter(x => x.ouder && x.ouder.key === key)) { if (loopt(v)) ouderWeg(v); if (v.ouder.key) delete v.ouder; } };

  return { vraagt, gevraagd, overzicht, beslis, ronde, ouderVertrekt };
};
