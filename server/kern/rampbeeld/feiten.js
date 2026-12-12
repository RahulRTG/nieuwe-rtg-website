'use strict';

/* Alleen de al geautoriseerde projectie bepaalt welke bronstanden mogen
   meetellen. Geen rangschikking, afstandsbepaling, triage of inzetadvies. */
module.exports = function ketenfeiten(b, bedden) {
  const tellingen = Object.fromEntries(['eenhedenVrij', 'eenhedenIngezet', 'sehWachtend', 'meldingenOpen']
    .map(k => [k, b.totalen[k]]));
  const geldig = n => Number.isSafeInteger(n) && n >= 0;
  if (!Object.values(tellingen).every(geldig))
    return { status: 422, error: 'Het ketenbeeld bevat ongeldige tellingen. Controleer de bronstanden.' };
  const ziekenhuizen = [];
  let verschil = 0, onvolledig = false;
  for (const z of b.ziekenhuizen || []) {
    const bron = Object.prototype.hasOwnProperty.call(bedden || {}, z.code) ? bedden[z.code] : null;
    if (!bron) { ziekenhuizen.push({ code: z.code, naam: z.naam, stand: 'onbekend' }); onvolledig = true; continue; }
    if (![bron.totaal, bron.bezet].every(geldig))
      return { status: 422, error: 'Een zichtbaar ziekenhuis heeft een ongeldige beddenstand. Controleer de bron; er is geen capaciteit berekend.' };
    const conflict = bron.bezet > bron.totaal;
    ziekenhuizen.push({ code: z.code, naam: z.naam, stand: conflict ? 'bronconflict' : 'geregistreerd',
      totaal: bron.totaal, bezet: bron.bezet, verschil: conflict ? null : bron.totaal - bron.bezet });
    if (conflict) onvolledig = true; else verschil += bron.totaal - bron.bezet;
  }
  if (!geldig(verschil)) return { status: 422, error: 'De som van de beddenstanden is te groot om exact te berekenen.' };
  tellingen.beddenVerschil = onvolledig ? null : verschil;
  const controles = [
    'Alleen organisaties uit het toegestane ketenbeeld tellen mee; dit is geen volledig regionaal beeld.',
    onvolledig ? 'Beddenverschil onbekend: een zichtbare bron ontbreekt of bevat een bronconflict.' :
      'Rekenkundig beddenverschil: ' + verschil + '. Een geregistreerde stand bewijst geen beschikbare behandeling of opnameplek.',
    'Vrije eenheden zijn bronstatussen, geen bewijs van geschiktheid. Afstand en actuele inzetbaarheid zijn niet berekend.',
    'Geen inzet-, triage-, ziekenhuis- of opschalingsbesluit. Een bevoegde mens controleert de bronnen en beslist.'
  ];
  return { ok: true, ai: false, handmatig: false, modus: 'regels', bron: 'toegestaan-ketenbeeld-v1',
    opdracht: 'ketenoverzicht', werkkaart: null, niveau: b.ramp.niveau, tellingen, ziekenhuizen, controles,
    antwoord: 'Automatisch ketenoverzicht: ' + tellingen.eenhedenVrij + ' eenheden met status vrij, ' +
      tellingen.eenhedenIngezet + ' ingezet, ' + tellingen.meldingenOpen + ' open meldingen en ' +
      tellingen.sehWachtend + ' wachtende SEH-registraties. ' + controles.join(' ') +
      ' Er is niets gewijzigd. Oefenomgeving, geen 112-centrale; bij echt levensgevaar gelden 112 en het eigen protocol.' };
};
