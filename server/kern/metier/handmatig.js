/* Handmatige, controleerbare uitwegen voor de loopbaanhulp.
   Deze vormen zijn bewust geen nagebootste coachantwoorden: ze benoemen wat
   vast uit het eigen profiel volgt en wat het lid zelf nog moet schrijven. */
'use strict';

const { werkkaart } = require('../../lib/ai-vrij');

function lokaleProfielKritiek(metier, key) {
  const p = metier.profielVan(key);
  const bewezen = metier.bewezenRollen(key);
  const punten = [];
  if (p.kop) punten.push('Er staat een beroepskop. Controleer of die de functie of richting in één regel duidelijk maakt.');
  else punten.push('Een beroepskop ontbreekt. Voeg in één regel toe welk werk u doet of zoekt.');
  if (p.over) punten.push('Er staat een toelichting. Lees na of elke bewering uit uw eigen ervaring komt.');
  else punten.push('Een korte toelichting ontbreekt: schrijf zelf wat u doet en waarin u wilt groeien.');
  if ((p.rollen || []).length || bewezen.length) punten.push('Er staat ten minste één rol. Houd onderscheid tussen zelf opgegeven en door RTG bevestigde rollen zichtbaar.');
  else punten.push('Er staat nog geen rol. Voeg alleen werk toe dat u zelf kunt toelichten.');
  if ((p.vaardigheden || []).length) punten.push('Vaardigheden zijn ingevuld. Kies alleen vaardigheden die u met een voorbeeld kunt onderbouwen.');
  else punten.push('Vaardigheden ontbreken. Noteer er een paar die u met een concreet voorbeeld kunt uitleggen.');
  if ((p.talen || []).length) punten.push('Talen zijn ingevuld. Geef alleen het niveau aan dat u zelf kunt dragen.');
  else punten.push('Talen ontbreken. Voeg ze alleen toe als u het niveau zelf kunt toelichten.');
  if (p.plaats) punten.push('Plaats is ingevuld; controleer of u die wilt tonen in het register.');
  else punten.push('Plaats is leeg. Vul die alleen in als u in het register op plaats gevonden wilt worden.');
  return punten.slice(0, 6).map((punt, i) => (i + 1) + '. ' + punt).join('\n');
}

function handmatigeBrief(vacature, key, profielTekst) {
  const tekstKaart = 'HANDMATIGE BRIEFKAART: er is geen automatische sollicitatiebrief gemaakt.\n\n' +
    'Vacature zoals u die gaf:\n' + vacature + '\n\n' +
    'Uw profiel als bron (controleer dit zelf):\n' + profielTekst(key) +
    '\n\nAanhef:\n[zelf invullen]\n\nWaarom deze functie en wat u aantoonbaar meebrengt:\n[zelf invullen]\n\nVoorbeeld uit uw eigen ervaring:\n[zelf invullen]\n\nVriendelijke afsluiting en uw naam:\n[zelf invullen]';
  return {
    ok: true, brief: tekstKaart, stand: 'handmatig', handmatig: true, ai: false,
    bron: 'handmatige-werkkaart',
    werkkaart: werkkaart({
      capability: 'metier.brief', titel: 'Sollicitatiebriefkaart',
      beperking: 'Een brief wordt zonder model niet automatisch geschreven; voeg nooit ervaring toe die niet in uw profiel staat.',
      velden: [
        { id: 'aanhef', label: 'Aanhef', verplicht: true, uitleg: 'Gebruik de naam alleen als u die kent.' },
        { id: 'aansluiting', label: 'Aansluiting op de vacature', verplicht: true, uitleg: 'Noem alleen controleerbare ervaring.' },
        { id: 'voorbeeld', label: 'Eigen voorbeeld', verplicht: true, uitleg: 'Beschrijf situatie, handeling en resultaat eerlijk.' },
        { id: 'afsluiting', label: 'Afsluiting', verplicht: true, uitleg: 'Onderteken zelf.' }
      ],
      volgende: [{ type: 'editor', label: 'Schrijf en controleer uw eigen brief' }],
      tekst: tekstKaart
    })
  };
}

const oefenVraag = (rol, vervolg) => vervolg
  ? 'Welke vraag wilt u zelf nog stellen over deze functie, het team of de verwachtingen?'
  : 'Welke concrete ervaring uit uw eigen profiel laat zien dat u de rol van ' + rol + ' aankunt? Beschrijf situatie, wat u deed en wat het resultaat was.';

function handmatigOefenen(rol, antwoord) {
  if (!antwoord) {
    const vraag = oefenVraag(rol, false);
    return {
      ok: true, vraag, stand: 'handmatig', handmatig: true, ai: false, bron: 'handmatige-werkkaart',
      werkkaart: werkkaart({
        capability: 'metier.oefengesprek', titel: 'Oefengesprekkaart',
        beperking: 'De vraag is een vaste oefenvorm; er is geen automatische beoordeling van u gemaakt.',
        velden: [
          { id: 'situatie', label: 'Situatie', verplicht: true, uitleg: 'Noem een echte werksituatie.' },
          { id: 'handeling', label: 'Wat deed u?', verplicht: true, uitleg: 'Maak uw eigen aandeel concreet.' },
          { id: 'resultaat', label: 'Wat gebeurde er?', verplicht: true, uitleg: 'Zeg eerlijk wat u weet.' }
        ],
        volgende: [{ type: 'editor', label: 'Beantwoord de vraag in de oefenruimte' }], tekst: vraag
      })
    };
  }
  const controles = [];
  if (antwoord.length < 80) controles.push('Uw antwoord is kort. Voeg zo nodig een concrete situatie, uw handeling en de uitkomst toe.');
  else controles.push('Uw antwoord heeft genoeg lengte om na te lezen; controleer alsnog of elk detail uit uw eigen ervaring komt.');
  if (!/\b(ik|mijn|mij)\b/i.test(antwoord)) controles.push('Maak uw eigen aandeel zichtbaar met wat u zelf deed of besloot.');
  if (!/\b(resultaat|daardoor|zodat|gevolg|verbeter)/i.test(antwoord)) controles.push('Noem alleen als u dat kunt dragen wat het resultaat of vervolg was.');
  controles.push('Dit is een structuurcontrole, geen automatische inhoudelijke beoordeling.');
  const vraag = oefenVraag(rol, true);
  return {
    ok: true, feedback: controles.join(' '), vraag, stand: 'handmatig', handmatig: true, ai: false,
    bron: 'handmatige-werkkaart',
    werkkaart: werkkaart({
      capability: 'metier.oefengesprek', titel: 'Oefengesprekkaart',
      beperking: 'RTG beoordeelt uw antwoord zonder model alleen op zichtbare structuur, niet op uw geschiktheid.',
      velden: [{ id: 'controle', label: 'Eigen controle', verplicht: true,
        uitleg: 'Lees uw antwoord terug op waarheid, situatie, handeling en resultaat.' }],
      volgende: [{ type: 'editor', label: 'Beantwoord de volgende oefenvraag zelf' }], tekst: controles.join('\n')
    })
  };
}

module.exports = { lokaleProfielKritiek, handmatigeBrief, handmatigOefenen };
