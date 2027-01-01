/* BELLEN MET RTG -- wat het lid leest. Het doen staat in ./service-bel.js; dit
   bestand laadt ervoor en kent alleen woorden en de kaart van het gesprek. */
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KAN_SCHERM = window.RTGServiceBelScherm.kan();
const GEEN_SCHERM = 'Op dit toestel kan een scherm delen niet. Een computer met een gewone browser kan het wel. Praten en meetypen kan hier gewoon.';

/* Wat de melder leest bij elke stand. Geen enkele belofte over tijd -- alleen
   wat er is gebeurd. */
const TEKST = {
  rinkelt: 'Het rinkelt bij RTG.',
  opnemen: 'Verbinden…',
  verbonden: 'U bent verbonden.',
  weggevallen: 'De verbinding hapert.',
  opgehangen: 'Het gesprek is beëindigd.',
  gestopt: 'Het gesprek is beëindigd.',
  mislukt: 'De verbinding kwam niet tot stand.',
  schermgedeeld: 'Uw scherm is zichtbaar voor de medewerker in dit gesprek.',
  schermgestopt: 'U deelt uw scherm niet meer.'
};
/* Dit verandert niets aan de stand van het gesprek en staat daarom eronder: wie
   geen microfoon geeft, is wel verbonden. */
const NOOT = {
  geenmedia: 'Uw microfoon doet niet mee. U kunt wel luisteren en meetypen.',
  geenscherm: 'Scherm delen is niet gestart.'
};
/* De kaart van een lopend gesprek. */
function gesprekKaart(gesprek, stand) {
  const video = !!(gesprek && gesprek.video);
  const ondersteuning = !!(gesprek && gesprek.ondersteuning);
  return '<div class="kaart"><h2>Gesprek ' + esc(gesprek ? gesprek.id : '') + '</h2>'
    + '<p class="stand" id="stand" role="status">' + esc(TEKST[stand] || stand) + '</p>'
    + '<p class="stil" id="noot" role="status"></p>'
    + '<div class="beeld' + (video || ondersteuning ? ' video' : '') + '">'
    + '<video id="vLokaal" muted autoplay playsinline' + (video || ondersteuning ? '' : ' hidden') + '></video>'
    + '<video id="vExtern" autoplay playsinline' + (video ? '' : ' hidden') + '></video></div>'
    + '<div id="meelees"></div>'
    + '<div class="rij">' + (ondersteuning && KAN_SCHERM ? '<button class="knop doe" id="bDeel" data-ds-actie="Mijn scherm delen" disabled>Deel mijn scherm</button>' : '')
    + '<button class="knop uit" id="bStop" data-ds-actie="Gesprek beëindigen">Ophangen</button></div>'
    + (ondersteuning && !KAN_SCHERM ? '<p class="stil">' + GEEN_SCHERM + '</p>' : '')
    + (ondersteuning && KAN_SCHERM ? '<p class="stil">Pas nadat u op delen drukt en in uw browser een scherm kiest, kan de medewerker meekijken. RTG neemt het scherm niet op.</p>' : '')
    + '<p class="stil">Uw melding staat als zaak ' + esc(gesprek ? gesprek.zaak || '' : '')
    + ' genoteerd. Wordt er niet opgenomen, dan reageren wij daar.</p></div>';
}
