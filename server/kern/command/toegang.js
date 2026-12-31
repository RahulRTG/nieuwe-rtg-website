/* RECHTEN DIE VANZELF WEER WEGGAAN -- tijdelijke bevoegdheid en noodtoegang.
   (Het mandaat om namens iemand te handelen is opgeheven; zie verderop.)

   DE KERN VAN DEZE MODULE IS DE VERVALDATUM. Een zwaar recht dat je krijgt en
   houdt, is over een jaar een recht waarvan niemand meer weet waarom het er is
   -- en dat is precies het recht waarmee het misgaat. Alles hier heeft een
   `tot`, en na dat moment doet het niets meer. Er is geen "intrekken" nodig,
   want er is niets dat blijft staan: het verlopen is de standaardtoestand en
   het geldig zijn de uitzondering.

   DE NOODDEUR MAG BESTAAN, MAAR NIET STIL. Break-glass zonder reden bestaat
   hier niet: hij vraagt een reden, hij duurt hooguit een uur, hij komt in het
   journaal en hij is achteraf terug te lezen met wat er in dat uur is gedaan.
   Een nooddeur waar niemand iets van merkt, is een achterdeur.

   WAT DIT NIET IS. Dit vervangt de inlog niet. Wie hier binnenkomt is al door
   officeAuth heen; deze laag gaat over wat je daarbovenop tijdelijk mag. De
   rechtenboom van het platform zelf blijft waar hij is. */
'use strict';

const { NIVEAUS } = require('../frictie');
const klok = require('../../lib/klok');

/* De zware bevoegdheden. Alleen deze zijn tijdelijk uit te delen -- de rest
   hangt gewoon aan de kantoorinlog. Een lijst, want "alles kan tijdelijk" is
   hetzelfde als geen grens. */
const ZWAAR = { __proto__: null,
  'kluis-inzage': { wat: 'De echte naam achter een codenaam opvragen', maxMinuten: 60 },
  'massamutatie': { wat: 'Een wijziging op meer dan honderd objecten tegelijk', maxMinuten: 30 },
  'beleid-spoed': { wat: 'Een beleidsregel zetten zonder tweede paar ogen', maxMinuten: 30 },
  'agent-ontgrendelen': { wat: 'Een gestopte agent hervatten', maxMinuten: 120 },
  'herstel-forceren': { wat: 'Een runbook draaien dat op menselijk besluit staat', maxMinuten: 60 }
};

const NOOD_MINUTEN = 60;

/* EEN ZWAAR RECHT IS PERSOONLIJK. De gedeelde kantoorcode geeft en krijgt er
   geen: een spoor dat eindigt bij een gedeelde code is een alibi (KANTOOR.md).
   Waar de vijf rechten gelezen worden: test/command-zware-rechten.test.js. */
const gedeeld = (w) => /gedeelde code/i.test(String(w || ''));

function maakCommandToegang({ opslag, save, crypto, journaal }) {
  function rij() {
    return opslag.bak('commandRechten');
  }
  const nu = () => klok.datum().toISOString();
  const straks = (at, min) => new Date(Date.parse(at) + min * 60000).toISOString();

  /* Tijdelijk recht geven. Vier ogen: wie het geeft is niet wie het krijgt. */
  function geef(recht, aan, door, reden, minuten) {
    const r = ZWAAR[String(recht)];
    if (!r) return { error: 'Dat recht bestaat niet of hoeft niet tijdelijk gegeven te worden: ' + recht, status: 404 };
    if (!aan) return { error: 'Aan wie?', status: 400 };
    if (!door || gedeeld(door) || gedeeld(aan)) return { error: 'Een zwaar recht geeft en krijgt alleen een mens op naam, niet de gedeelde code.', status: 403 };
    if (String(aan) === String(door)) return { error: 'Een zwaar recht geef je niet aan jezelf; laat een ander het doen.', status: 403 };
    if (!reden || String(reden).trim().length < 4) return { error: 'Een tijdelijk recht vraagt een reden.', status: 400 };
    const duur = minuten == null ? r.maxMinuten : Number(minuten);
    if (!Number.isFinite(duur) || duur <= 0) return { status: 400, error: 'Een tijdelijk recht vraagt een positieve eindige duur.' };
    const min = Math.min(duur, r.maxMinuten);
    const at = nu();
    const item = { id: crypto.randomUUID(), recht: String(recht), aan: String(aan), door: String(door),
      reden: String(reden), at, tot: straks(at, min), minuten: min, nood: false, ingetrokken: false };
    rij().push(item);
    if (save) save();
    journaal.noteer({ actor: door, actie: 'recht tijdelijk geven', objectType: 'recht', objectId: item.id,
      niveau: NIVEAUS.hand, reden, na: { recht: item.recht, aan: item.aan, tot: item.tot } });
    return { recht: item };
  }

  /* DE NOODDEUR. Geen tweede mens, want in een calamiteit is die er niet -- en
     precies daarom is hij kort, luid en volledig herleidbaar. */
  function breekGlas(recht, door, reden) {
    const r = ZWAAR[String(recht)];
    if (!r) return { error: 'Dat recht bestaat niet: ' + recht, status: 404 };
    if (!door || gedeeld(door)) return { error: 'De nooddeur gaat alleen open voor een mens op naam, niet voor de gedeelde code.', status: 403 };
    if (!reden || String(reden).trim().length < 10) return { error: 'De nooddeur vraagt een volledige reden (minstens tien tekens); die staat straks in het journaal.', status: 400 };
    const min = Math.min(NOOD_MINUTEN, r.maxMinuten);
    const at = nu();
    const item = { id: crypto.randomUUID(), recht: String(recht), aan: String(door), door: String(door),
      reden: String(reden), at, tot: straks(at, min), minuten: min, nood: true, ingetrokken: false };
    rij().push(item);
    if (save) save();
    journaal.noteer({ actor: door, actie: 'noodtoegang openen', objectType: 'recht', objectId: item.id,
      niveau: NIVEAUS.hand, risico: 95, reden, na: { recht: item.recht, tot: item.tot, nood: true } });
    return { recht: item,
      waarschuwing: 'Deze noodtoegang staat in het journaal en vervalt om ' + item.tot + '.' };
  }

  function trekIn(id, door, reden) {
    const item = rij().find(x => x.id === String(id));
    if (!item) return { error: 'Dat recht bestaat niet.', status: 404 };
    if (!door) return { error: 'Zonder herleidbare actor wordt er niets ingetrokken.', status: 403 };
    if (item.ingetrokken) return { error: 'Dat recht was al ingetrokken.', status: 409 };
    const voor = { tot: item.tot, ingetrokken: false };
    item.ingetrokken = true; item.tot = nu(); item.introkDoor = String(door);
    if (save) save();
    journaal.noteer({ actor: door, actie: 'noodtoegang sluiten', objectType: 'recht', objectId: item.id,
      niveau: NIVEAUS.hand, reden: String(reden || 'niet meer nodig'), voor, na: { ingetrokken: true } });
    return { recht: item };
  }

  const levend = x => !!x && !!ZWAAR[x.recht] && x.ingetrokken === false &&
    Date.parse(x.at) <= klok.nu() && Date.parse(x.tot) > klok.nu() &&
    Date.parse(x.tot) - Date.parse(x.at) <= ZWAAR[x.recht].maxMinuten * 60000;
  const geldig = (wie, recht) => !gedeeld(wie) && rij().some(x =>
    levend(x) && x.aan === String(wie) && x.recht === String(recht));
  const vereist = (wie, recht) => geldig(wie, recht) ? null : { status: 403, recht,
    error: 'Dit vraagt het tijdelijke recht "' + recht + '". Een collega op naam ' +
      'geeft het via /api/command/recht/geef, of open de nooddeur met een reden.' };
  const vanWie = wie => rij().filter(x => levend(x) && x.aan === String(wie));
  const open = () => rij().filter(levend);

  // Een lopende aanvraag houdt alleen de oorspronkelijke grants. Herverlening
  // opent een nieuwe aanvraag, nooit een oude die op een bron wachtte.
  vereist.bindAanvraag = (wie, recht) => {
    const afdruk = x => JSON.stringify([x.id, x.aan, x.recht, x.door, x.at, x.tot]);
    const start = new Set(vanWie(wie).filter(x => x.recht === recht).map(afdruk));
    let dicht = false;
    return () => {
      try { dicht = dicht || !geldig(wie, recht) || !vanWie(wie).some(x => start.has(afdruk(x))); }
      catch (_) { dicht = true; }
      return !dicht;
    };
  };

  /* Het opgeheven mandaat schrijft en leest niets meer. Bestaande rijen
     blijven behouden; vertegenwoordiging en stuur/mandaat bezitten hun eigen
     bevoegdheidscontracten. */

  /* DE RECHTENGRAAF: wie heeft nu wat, waarom, van wie en tot wanneer. Dit is
     de vraag die bij een audit als eerste komt en die zonder deze laag alleen
     met handwerk te beantwoorden is. */
  function graaf() {
    const actieve = open();
    const verlopen = rij().filter(x => !levend(x));
    return {
      soorten: Object.entries(ZWAAR).map(([id, r]) => ({ id, wat: r.wat, maxMinuten: r.maxMinuten,
        nuActief: actieve.filter(x => x.recht === id).length })),
      actief: actieve.map(x => ({ id: x.id, recht: x.recht, aan: x.aan, door: x.door, reden: x.reden,
        at: x.at, tot: x.tot, nood: x.nood })),
      nood: actieve.filter(x => x.nood).length,
      verlopen: verlopen.length,
      /* Wat een lege lijst hier betekent, staat erbij: geen actieve zware
         rechten is een goede uitslag, geen ontbrekende meting. */
      uitleg: actieve.length ? null : 'Er staan op dit moment geen zware rechten open. Dat is de bedoelde rusttoestand.'
    };
  }

  return { geef, breekGlas, trekIn, geldig, vereist, vanWie, open, graaf, ZWAAR, NOOD_MINUTEN };
}

module.exports = { maakToegang: maakCommandToegang, ZWAAR, NOOD_MINUTEN };
