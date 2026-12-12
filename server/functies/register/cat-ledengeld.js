/* Ledenfuncties voor prijzen, facturen en betaalverzoeken. Dit is de
   bestaande schakelkast; vermogens en padvoorrang veranderen niet. */
const { DOELGROEPEN, LEDEN } = require('./doelgroepen');
const ALLE = DOELGROEPEN.map(d => d.id).filter(d => d !== 'intern');
const LEDEN_GAST = ['rtg', 'lifestyle', 'business', 'gast'];
module.exports = [
  // ---------- geld ----------
  { id: 'gld-munt', categorie: 'Geld', naam: 'Betalen en betaalverzoeken', standaard: true, doelgroepen: LEDEN_GAST,
    uitleg: 'Rechtstreeks betalen aan een partner, betaalverzoeken en de betaalopties.', paden: ['/api/munt'] },
  { id: 'gld-rekening', categorie: 'Geld', naam: 'Rekening en facturen', standaard: true, doelgroepen: LEDEN,
    uitleg: 'De openstaande rekening, het afrekenen daarvan en losse facturen.', paden: ['/api/rekening', '/api/factuur'] },
  { id: 'gld-splitsen', categorie: 'Geld', naam: 'Rekening splitsen', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Een rekening samen delen en ieders deel betalen.', paden: ['/api/splits', '/api/splitsen'] },
  { id: 'gld-cadeau', categorie: 'Geld', naam: 'Cadeaukaarten', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Cadeaukaarten kopen en de eigen kaarten bekijken.', paden: ['/api/giftcard', '/api/giftcards'] },
  /* HET VERMOGEN HOORT ERBIJ, en het ontbrak. Punten zelf zijn geen geld, maar
     VERZILVERDE punten zijn een bedrag in euro's dat het lid van RTG tegoed
     heeft tegen een vaste koers -- dezelfde soort aanspraak als het
     walletsaldo, en dus hetzelfde vastgelegde besluit (gesloten circuit, niet
     uitbetaald aan het lid, met een plafond). Zonder deze regel hing een
     geldhandeling aan geen enkele bevoegdheid. Zie kern/ervaring/leden/punten.js. */
  { id: 'gld-punten', categorie: 'Geld', naam: 'Punten en verzilveren', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Gespaarde punten en het verzilveren daarvan naar tegoed.', paden: ['/api/punten'],
    vermogen: 'WALLET_SALDO' },
  { id: 'gld-prijzen', categorie: 'Geld', naam: 'Pasprijzen en balans', standaard: true, doelgroepen: ALLE,
    uitleg: 'De publieke prijslijst van de passen en het balansoverzicht van een lid.', paden: ['/api/pasprijzen', '/api/balans'] },
  /* De commerciele kern naar buiten. Deze drie zijn PUBLIEK omdat ze in de
     voorwaarden staan: een bedrag of een percentage in een juridisch document
     dat los kan lopen van wat de code rekent, is precies hoe "0% commissie"
     naast een commissieknop kon blijven bestaan. De pagina haalt ze hier op in
     plaats van ze zelf op te schrijven. */
  { id: 'gld-claims', categorie: 'Geld', naam: 'Commerciele claims en tarieven', standaard: true, doelgroepen: ALLE,
    uitleg: 'Wat RTG publiek belooft over prijzen, vergoedingen en de sociale afdracht, met per bewering de bron en hoe hard zij is. Voedt de voorwaardenpagina\'s.',
    paden: ['/api/claims', '/api/betaaldiensttarief', '/api/sociaalbeleid'] },
  { id: 'gld-prijsgarantie', categorie: 'Geld', naam: 'Ledenprijsgarantie melden', standaard: true, doelgroepen: LEDEN,
    uitleg: 'Een lid meldt dat het bij de zaak zelf goedkoper zag; de zaak erkent of betwist, en het verschil wordt rechtgezet.',
    paden: ['/api/member/prijsgarantie'] },
  { id: 'gld-aitegoed', categorie: 'Geld', naam: 'AI-tegoed en bundels', standaard: true, doelgroepen: LEDEN,
    uitleg: 'De stand van het inbegrepen AI-tegoed, wat er bij het plafond gebeurt, en het bijkopen van een bundel.',
    paden: ['/api/member/ai'] },


];
