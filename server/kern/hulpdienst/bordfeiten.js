'use strict';

/* Projectie van het bestaande korpsbord. Geen triage, toewijzing of oordeel
   over een persoon. De bronvensters blijven zichtbaar in de uitkomst. */
module.exports = function bordfeiten(o, beddenBekend = false) {
  if (o.error) return o;
  const eenheden = o.eenheden || [], meldingen = o.meldingen || [], bijstand = o.bijstand || [];
  const tellingen = {
    eenheden: eenheden.length,
    vrijeEenheden: eenheden.filter(e => e.status === 'vrij').length,
    getoondeMeldingen: meldingen.length,
    openGetoondeMeldingen: meldingen.filter(m => m.status !== 'afgerond').length,
    getoondeBijstand: bijstand.length
  };
  const controles = [
    'Eigen meldingen: maximaal 50 bronregels; open telt alleen binnen dat venster.',
    'Bijstand: maximaal 20 open bronregels. De telling is geen volledige incidenttelling.',
    'Een vrije status bewijst geen geschiktheid voor inzet; de meldkamer controleert het eigen protocol.'
  ];
  if (o.bedden && !beddenBekend) controles.push('Geen geregistreerde beddenstand; capaciteit is onbekend en niet als nul berekend.');
  if (o.bedden && beddenBekend) {
    if (![o.bedden.totaal, o.bedden.bezet].every(n => Number.isSafeInteger(n) && n >= 0))
      return { status: 422, error: 'Het beddenbord bevat geen geldige telling. Controleer de bron; er is geen capaciteit berekend.' };
    tellingen.beddenTotaal = o.bedden.totaal;
    tellingen.beddenBezet = o.bedden.bezet;
    controles.push(o.bedden.bezet > o.bedden.totaal
      ? 'Bronconflict: bezette bedden zijn hoger dan het totaal; geen vrije capaciteit vastgesteld.'
      : 'Rekenkundig verschil totaal minus bezet: ' + (o.bedden.totaal - o.bedden.bezet) + '. Dit is geen opname- of behandelbesluit.');
    tellingen.getoondeOpnames = (o.opnames || []).length;
    controles.push('Opnames: maximaal 30 bronregels; geen medische gegevens opgenomen in dit overzicht.');
  }
  if (o.consulten) {
    tellingen.getoondeConsulten = o.consulten.length;
    controles.push('Consulten: maximaal 30 bronregels; geen diagnoses of persoonlijke urgentiebeoordeling.');
  }
  return { ok: true, ai: false, handmatig: false, modus: 'regels', bron: 'eigen-korpsbord-v1', werkkaart: null,
    opdracht: 'bordoverzicht', tellingen, controles,
    antwoord: 'Automatisch bordoverzicht: ' + tellingen.eenheden + ' eenheden, waarvan ' + tellingen.vrijeEenheden +
      ' met status vrij; ' + tellingen.openGetoondeMeldingen + ' open meldingen binnen het getoonde venster en ' + tellingen.getoondeBijstand +
      ' bijstandsregels. ' + controles.join(' ') +
      ' Er is niets toegewezen of gewijzigd. Een bevoegde mens beoordeelt en beslist. Dit is een oefenomgeving, geen 112-centrale; bij echt levensgevaar gelden 112 en het eigen protocol.' };
};
