/* Het leesbeeld van een incidentstand. Deze eigenaar kan geen stand wijzigen
   en krijgt de bestaande bescherming en toestand uitsluitend als lezers. */
'use strict';
module.exports = ({ techniek, functies, beschermstand, ontsluitpoort }) => {
function status() {
    const { t, s } = techniek.lees();
    const beschermd = s.modus === 'beschermd';
    const uit = functies.FUNCTIES.filter(f => !functies.functieAan(f.id, t.functies));
    return {
      modus: s.modus, revisie: s.revisie, actief: s.actief ? {
        id: s.actief.id, gestart: s.actief.gestart, gestartDoor: s.actief.gestartDoor,
        reden: s.actief.reden, geraakt: Object.keys(s.actief.herstel.functies || {}).length
      } : null,
      onderhoud: !!(t.zekeringen.onderhoud && t.zekeringen.onderhoud.aan === false),
      functiesUit: uit.length,
      uit: uit.slice(0, 100).map(f => ({ id: f.id, naam: f.naam, categorie: f.categorie })),
      /* De beschermstand vertelt WAT hij tegenhoudt en wat er doorloopt, ook
         als hij uit staat. Een noodknop waarvan je pas tijdens het incident
         leest wat hij doet, is een knop die niemand indrukt. */
      bescherming: { aan: beschermd,
        onderdelen: beschermstand.onderdelen({ zegel: (s.actief && s.actief.zegel) || null }),
        bevriest: Object.keys(beschermstand.BEVRIEST),
        looptDoor: Object.keys(beschermstand.LOOPT_DOOR),
        uitzonderingen: beschermstand.UITZONDERINGEN },
      /* Een teruggevallen stand staat in het antwoord en niet alleen in de
         melding: wie het scherm leest hoort te zien dat hier geen mens heeft
         gekozen. */
      standOnbepaald: s.standOnbepaald || null,
      /* Of de verlaging van het HUIS achter een ceremonie staat. Een opstelling
         zonder poort is zichtbaar zwakker en niet stilzwijgend. */
      ceremonieAfgedwongen: typeof ontsluitpoort === 'function',
      auditAantal: s.audit.length,
      audit: s.audit.slice(-50).reverse(),
      laatstGesloten: s.laatstGesloten || null
    };
  }
return status;
};
