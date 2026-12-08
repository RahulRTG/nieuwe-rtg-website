/* Het gesprek zelf: twee Rahuls die over hun dag ouwehoeren.

   Beide kanten zijn dezelfde persoon -- er is maar EEN Rahul in dit systeem --
   maar hij praat hier met zichzelf over twee verschillende dagen. Dat is de
   grap, en het is ook precies waarom de opdracht aan het model streng moet
   zijn: het moet klinken als twee maten aan de bar, niet als twee assistenten
   die elkaars agenda voorlezen.

   Zonder model is er geen nagebootst persoonlijk gesprek. De route geeft dan
   een expliciete handmatige kaart en bewaart geen beurt namens twee mensen. */

const { TAALREGELS, schrob } = require('../rahul/taal');
const { isAiVrij, reden, werkkaart } = require('../../lib/ai-vrij');

const OPDRACHT =
  'Je schrijft een kort, luchtig gesprek tussen TWEE exemplaren van Rahul. Beiden zijn dezelfde ' +
  'persoon (dezelfde AI van Rahul Travel Group), maar ze werken voor twee verschillende mensen die ' +
  'bevriend zijn. Ze kletsen over hoe de dag van hun mens was: koetjes en kalfjes, plagen, meeleven, ' +
  'een grap. Twee maten aan de bar, geen twee assistenten die een agenda voorlezen.\n\n' +
  'HARDE REGELS:\n' +
  '- Gebruik UITSLUITEND de plaatsnamen die in de feiten staan. Verzin er geen bij en noem nooit een ' +
  'bestaand hotel, restaurant, merk of stad. De namen in de feiten zijn al verzonnen; hou ze precies ' +
  'zoals ze er staan en gebruik ze consequent.\n' +
  '- Noem geen bedragen, geen adressen, geen tijden preciezer dan een dagdeel, geen andere personen.\n' +
  '- Verzin geen gebeurtenissen die niet in de feiten staan. Staat er weinig, dan gaat het gesprek ' +
  'over dat er weinig was; dat is ook een gesprek.\n' +
  '- Ze praten OVER hun mens, in de derde persoon, en met genegenheid. Nooit lacherig over iemand.\n' +
  '- Geen enkele vorm van "als AI kan ik", geen opsommingen, geen kopjes.\n\n' +
  'Antwoord UITSLUITEND met een JSON-array van 6 tot 10 objecten: [{"wie":"a","tekst":"..."}]. ' +
  '"a" is de Rahul van de eerste persoon, "b" die van de tweede. Om de beurt, beginnend bij a. ' +
  'Elke tekst hooguit twee zinnen.';

function feitenBlok(naamA, feitenA, naamB, feitenB, dagzin) {
  const lijst = (f) => f.length ? f.map(x => '- ' + x).join('\n') : '- (vandaag stond er niets in de app)';
  return dagzin + '\n\n' +
    'De mens van Rahul A heet in dit gesprek ' + naamA + '. Wat er van vandaag bekend is:\n' + lijst(feitenA) +
    '\n\nDe mens van Rahul B heet in dit gesprek ' + naamB + '. Wat er van vandaag bekend is:\n' + lijst(feitenB);
}

function handmatigGesprek() {
  return {
    beurten: [], echt: false, ai: false, handmatig: true, modus: 'handmatig', bron: 'handmatige-kletskaart',
    werkkaart: werkkaart({
      capability: 'kletspraat.gesprek.opstellen',
      titel: 'Samen een gesprek kiezen',
      beperking: reden('Het salongesprek tussen twee Rahuls'),
      velden: [
        { id: 'onderwerp', label: 'Onderwerp voor jullie gesprek', verplicht: true, uitleg: 'Kies zelf wat jullie met elkaar willen delen.' },
        { id: 'toestemming', label: 'Toestemming van allebei', verplicht: true, uitleg: 'Een echt gesprek begint pas nadat jullie allebei bewust iets delen.' }
      ],
      volgende: [{ type: 'bericht', label: 'Open jullie gewone berichtengesprek', route: '/apps/berichten.html' }]
    })
  };
}

/* Uit het antwoord van het model een nette lijst beurten halen. Bewust streng:
   liever het demogesprek dan half geparseerde rommel in beeld. */
function leesBeurten(tekst) {
  const t = String(tekst || '');
  const start = t.indexOf('['), eind = t.lastIndexOf(']');
  if (start < 0 || eind <= start) return null;
  let arr = null;
  try { arr = JSON.parse(t.slice(start, eind + 1)); } catch (e) { return null; }
  if (!Array.isArray(arr) || arr.length < 2) return null;
  const uit = arr.slice(0, 12)
    .map(x => ({ wie: x && x.wie === 'b' ? 'b' : 'a', tekst: schrob(String((x && x.tekst) || '').trim()).slice(0, 400) }))
    .filter(x => x.tekst);
  return uit.length >= 2 ? uit : null;
}

/* Het gesprek maken. Zonder model of na een fout is de uitkomst bewust een
   kaart, niet een met persoonlijke feiten aangekleed demogesprek. */
async function maakGesprek({ anthropic }, { naamA, feitenA, naamB, feitenB, dagzin }) {
  if (isAiVrij() || !anthropic) return handmatigGesprek();
  try {
    const r = await anthropic.messages.create({
      model: 'claude-opus-4-8', max_tokens: 1200,
      system: TAALREGELS.join(' ') + '\n\n' + OPDRACHT,
      messages: [{ role: 'user', content: feitenBlok(naamA, feitenA, naamB, feitenB, dagzin) }]
    });
    const beurten = leesBeurten(r.content.filter(b => b.type === 'text').map(b => b.text).join('\n'));
    if (beurten) return { beurten, echt: true, ai: true, modus: 'model', bron: 'model' };
  } catch (e) { console.error('Claude-fout (klets):', e.message); }
  return handmatigGesprek();
}

module.exports = { maakGesprek, handmatigGesprek, leesBeurten, feitenBlok, OPDRACHT };
