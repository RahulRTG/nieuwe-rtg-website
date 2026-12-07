/* Eerlijke Office-uitwegen voor schrijfwerk dat zonder model niet kan worden
   gemaakt. De kaart is bewerkbaar, maar voert niets uit en doet niet alsof er
   al een herschrijving, vertaling of vervolgtekst bestaat. */
'use strict';

const { werkkaart } = require('../../lib/ai-vrij');

function handmatigeSchrijfhulp(opdracht, kaal, wens) {
  const bron = kaal
    ? 'Lees eerst de bestaande tekst. Neem alleen feiten over die daar al in staan.'
    : 'Er staat nog geen brontekst. Begin met de feiten die u zelf wilt vastleggen.';
  const wensRegel = wens ? '\nEigen wens: ' + wens : '';
  let titel, velden, tekst;
  if (opdracht === 'herschrijven') {
    titel = 'Herschrijfkaart';
    velden = [
      { id: 'doel', label: 'Doel en ontvanger', verplicht: true, uitleg: 'Voor wie is de tekst en wat moet die persoon weten of doen?' },
      { id: 'kern', label: 'Kernboodschap', verplicht: true, uitleg: 'Schrijf de hoofdzin zelf.' },
      { id: 'feiten', label: 'Controleerbare feiten', verplicht: true, uitleg: 'Neem geen nieuwe feiten aan.' },
      { id: 'actie', label: 'Gevraagde vervolgactie', verplicht: false, uitleg: 'Alleen als de bron die actie rechtvaardigt.' }
    ];
    tekst = 'HANDMATIGE HERSCHRIJFKAART: dit is geen automatisch herschreven tekst.\n' + bron + wensRegel +
      '\n\nDoel en ontvanger:\n[zelf invullen]\n\nKernboodschap:\n[zelf invullen]\n\nFeiten uit de bron:\n- [zelf controleren]\n\nVervolgactie of termijn:\n[zelf invullen of weglaten]';
  } else if (opdracht === 'engels') {
    titel = 'Vertaalkaart';
    velden = [
      { id: 'doelgroep', label: 'Lezer en gewenste toon', verplicht: true, uitleg: 'Bijvoorbeeld leverancier, collega of klant.' },
      { id: 'namen', label: 'Namen, bedragen en datums', verplicht: true, uitleg: 'Controleer deze woord voor woord.' },
      { id: 'vertaling', label: 'Eigen Engelse tekst', verplicht: true, uitleg: 'Vertaal handmatig of laat een bevoegde mens meelezen.' }
    ];
    tekst = 'HANDMATIGE VERTAALKAART: er is geen modelvertaling gemaakt.\n' + bron + wensRegel +
      '\n\nLezer en toon:\n[zelf invullen]\n\nNamen, bedragen en datums die letterlijk moeten kloppen:\n- [zelf controleren]\n\nEngelse tekst:\n[zelf schrijven]\n\nLees de vertaling terug naast de bron vóór u haar gebruikt.';
  } else {
    titel = 'Vervolgkaart';
    velden = [
      { id: 'aansluiting', label: 'Waarop sluit de volgende alinea aan?', verplicht: true, uitleg: 'Noem de laatste feitelijke gedachte uit de bron.' },
      { id: 'nieuweFeiten', label: 'Nieuwe feiten met bron', verplicht: false, uitleg: 'Zonder bron geen nieuwe bewering.' },
      { id: 'volgendeStap', label: 'Volgende stap of open vraag', verplicht: true, uitleg: 'Maak duidelijk wie wat doet.' }
    ];
    tekst = 'HANDMATIGE VERVOLGKAART: er is geen tekst door een model geschreven.\n' + bron + wensRegel +
      '\n\nAansluiting op de bestaande tekst:\n[zelf invullen]\n\nNieuwe feiten met bron (optioneel):\n- [zelf controleren]\n\nVolgende stap of open vraag:\n[zelf invullen]';
  }
  return { status: 200, opdracht, stand: 'handmatig', handmatig: true, voorstel: tekst,
    werkkaart: werkkaart({ capability: 'office.' + opdracht, titel,
      beperking: 'Vrij schrijven of vertalen gebeurt niet automatisch zonder model.', velden,
      volgende: [{ type: 'editor', label: 'Werk de kaart in dit document zelf uit' }], tekst }) };
}

module.exports = { handmatigeSchrijfhulp };
