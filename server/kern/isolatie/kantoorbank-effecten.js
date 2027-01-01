/* De verklaarde effecten van kantoorbankroutes. Geldbeweging en het wijzigen
   van bevoegdheden blijven aparte bestaande oordelen, met dezelfde gronden. */
'use strict';
const KANTOORBANK = Object.freeze({ __proto__: null,
  /* ---- JA: er staat daarna een ander bedrag op een positie ---- */
  '/api/office/bank/handtekening/bevestig': [true,
    'voert de bevestigde geldhandeling uit (uitvoerders.get(a.actie)): een incassoronde ' +
    'boekt, een goedgekeurde lening wordt gestort, bank.rood zet een limiet -- de eerste twee ' +
    'bewegen geld en dus kan deze route dat'],
  '/api/office/bank/rente': [true, 'bankRenteRonde schrijft rente bij of af op echte rekeningen'],
  '/api/office/bank/salaris/run': [true,
    'betaalt een definitieve loonrun uit; de route weigert zelfs zonder runId omdat ' +
    'uitbetalen op geklokte uren het brutoloon zou overmaken'],
  '/api/office/bank/opdrachten/ronde': [true, 'verwerkt openstaande betaalopdrachten'],
  '/api/office/bank/opdrachten/afschrift': [false, 'legt een bankbestand naast de betaalopdrachten; leest alleen en schrijft een regel in het auditlog'],
  '/api/office/bank/opdrachten/opnieuw': [true, 'biedt een betaalopdracht opnieuw aan'],
  '/api/office/bank/rekening/open': [true,
    'een rekening gaat bestaan; `bankRekeningen` is in ./effectcollecties.js al als geld ' +
    'ingedeeld met dezelfde grond (het bestaan en de eigenaar van een rekening)'],

  /* ---- NEE: verandert wat er MAG of KAN, en verplaatst niets ---- */
  '/api/office/bank/rekening/rood': [false, 'een rood-limiet maakt geld mogelijk en verplaatst niets', ['PLAFOND_WIJZIGEN']],
  '/api/office/bank/rekening/bevries': [false, 'raakt de beschikbaarheid van een rekening, niet het saldo', ['PLAFOND_WIJZIGEN']],
  '/api/office/bank/instellingen': [false, 'plafonds en instellingen: de grond onder een besluit, geen boeking', ['PLAFOND_WIJZIGEN', 'CONFIGUREREN']],
  '/api/office/bank/terugstorting': [false,
    'de schakelaar IS de juridische positie (CLAUDE.md) en beweegt zelf geen geld', ['CONFIGUREREN']],
  '/api/office/bank/incasso': [false,
    'zet een voornemen klaar voor een tweede mens; het eigen gevolgcontract sluit ' +
    'GELD_BEWEGEN met zoveel woorden uit', ['VOORSTEL_MAKEN']],
  '/api/office/bank/krediet/besluit': [false,
    'een akkoord zet een goedkeuring klaar voor een tweede mens en stort zelf niets; een ' +
    'afwijzing sluit de aanvraag', ['VOORSTEL_MAKEN', 'SCHRIJVEN_ANDERMANS']],
  '/api/office/bank/incasso/dossier': [false, 'leest het dossier van de keten', ['LEZEN_ANDERMANS']],
  '/api/office/bank/incasso/opties': [false, 'zet een passkeyceremonie klaar', []],
  '/api/office/bank/incasso/risico': [false,
    'een risicogoedkeuring boven de omkeerbaarheidsgrens (besluit 2C): opent het deurticket ' +
    'voor de tweede mens; de ronde zelf boekt pas na diens handtekening', ['RECHT_VERLENEN']],
  '/api/office/bank/incasso/risico/opties': [false, 'zet een passkeyceremonie klaar', []],
  '/api/office/bank/afstemming/opties': [false, 'zet een passkeyceremonie klaar', []],
  '/api/office/bank/handtekening/opties': [false, 'zet een passkeyceremonie klaar', []],
  '/api/office/bank/handtekening/open': [false, 'leest wat er openstaat', ['LEZEN_ANDERMANS']],
  '/api/office/bank/handtekening/intrek': [false, 'haalt een aanvraag weg voordat er iets is uitgevoerd', ['VOORSTEL_MAKEN']],
  '/api/office/bank/opdrachten/afstemming': [false, 'een aanvraag; geld beweegt pas na de tweede handtekening', ['VOORSTEL_MAKEN']],
  '/api/office/bank/salaris/voorstel': [false, 'rekent een voorstel voor; uitbetalen is /salaris/run', ['VOORSTEL_MAKEN']],
  '/api/office/bank/gezond': [false, 'leest de gezondheid van de bankkant', []],
  '/api/office/bank/afschrift': [false, 'leest boekingen', ['LEZEN_ANDERMANS']],
  '/api/office/bank/krediet': [false, 'leest openstaande kredietaanvragen', ['LEZEN_ANDERMANS']],
  '/api/office/bank/opdrachten': [false, 'leest betaalopdrachten', ['LEZEN_ANDERMANS']],
  '/api/office/bank/bevoegdheid': [false, 'leest de bevoegdheidsmatrix per land', []],
  '/api/office/bank/vergunning': [false, 'legt een vergunning vast: een juridisch gegeven, geen boeking', ['CONFIGUREREN']],
  '/api/office/bank/partnerrail': [false, 'zet een rail aan of uit; de rail beweegt geld, deze schakelaar niet', ['CONFIGUREREN']],
  '/api/office/bank/modus': [false, 'zet de stand van de bank', ['CONFIGUREREN']],
  '/api/office/bank/draai': [false, 'draait de stand een slag; dit is de vervalsing die deze tabel opende', ['CONFIGUREREN']],
  '/api/office/bank/operationeel': [false, 'zet de bank aan of uit als uitgevende partij', ['CONFIGUREREN']],
  '/api/office/bank/leden': [false, 'zet de bank open of dicht voor leden', ['CONFIGUREREN']],
  '/api/office/bank/entiteitrekening': [false, 'leest de stand', []],
  '/api/office/bank/entiteitrekening/zet': [false, 'zet het product open/dicht', ['CONFIGUREREN']],
  '/api/office/bank/nood': [false, 'noodstop: clearing valt terug op de kaart-rails', ['CONFIGUREREN']],
  '/api/office/bank/herstel': [false, 'heft de noodstop op', ['CONFIGUREREN']],
  '/api/office/bank/mislukking': [false, 'legt een mislukte clearing vast en kan de noodstop trippen', ['CONFIGUREREN']],
  '/api/office/bank/autoriseer/bevestig': [false, 'bevestigt een openstaande autorisatie van de bankstand', ['CONFIGUREREN']],
  '/api/office/bank/autoriseer/annuleer': [false, 'trekt zo n autorisatie in', ['CONFIGUREREN']],
  '/api/office/bank/regels': [false, 'leest de fiscale regels', []],
  '/api/office/bank/regels/update': [false, 'wijzigt de fiscale regels: configuratie', ['CONFIGUREREN']],
  '/api/office/bank/regels/check': [false, 'rekent een controle voor', []],
  '/api/office/bank/regels/zzp': [false, 'leest de zzp-regels', []],
  '/api/office/bank/regels/zzp/update': [false, 'wijzigt de zzp-regels: configuratie', ['CONFIGUREREN']],
  '/api/office/bank/regels/geschiedenis': [false, 'leest de geschiedenis van een regel', []],
  '/api/office/bank/regels/geraakt': [false, 'leest welke jaargangen geraakt zijn', []]
});
module.exports = { KANTOORBANK };
