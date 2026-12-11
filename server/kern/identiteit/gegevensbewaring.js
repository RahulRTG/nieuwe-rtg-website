/* Gegevenssoorten met een bewaartermijn die verwijdering begrenst.
   De gegevenskaart toont deze bestaande regels en hun werkelijke bron. */
'use strict';
module.exports = [
  /* DE TWEE DIE NIET WEG KUNNEN, en ze staan er juist daarom in. */
  { id: 'facturen', naam: 'Uw facturen en betalingen', waar: 'dossier', herkomst: 'gemeten',
    meet: 'dossier:facturen',
    /* EEN NEE DIE NIET ALLES ZEGT. Deze rij stond eerst zonder peiling, omdat
       "RTG heeft dit niet" hier de helft weglaat: er is nu niets, maar zodra er
       een factuur komt geldt de bewaarplicht meteen. Dat is geen reden om niet
       te peilen -- het is een reden om de tweede helft erbij te zetten. Deze
       zin verschijnt alleen bij afwezigheid, want bij aanwezigheid vertelt de
       termijn hetzelfde. */
    bijAfwezig: 'Er staat nu geen factuur op uw naam. Komt er een, dan valt die meteen onder de bewaartermijn hieronder -- ook als u daarna uw account opheft.',
    doel: 'De uitvoering van een overeenkomst, en de administratie die de wet van RTG eist.',
    /* HET GETAL STAAT HIER NIET. Het stond er eerst wel ("zeven jaar") en dat
       is precies de vorm waarin een document van de code wegdrijft: de termijn
       woont in server/bewaartermijnen.js en wordt daar gehandhaafd. `bewaartak`
       wijst ernaar, en de kaart haalt het getal op. Verandert het beleid, dan
       verandert de kaart mee in plaats van te blijven staan. */
    bewaartak: 'invoices',
    weg: { kan: false, grond: 'wettelijk', reden: 'Ook na het verwijderen van uw account blijven deze regels staan -- zonder uw naam waar dat kan, maar ze blijven. Een belofte dat alles weg kan, zou hier een leugen zijn.' },
    bron: 'server/kern/vergeten.js' },

  { id: 'inzagejournaal', naam: 'Wie er in uw dossier keek', waar: 'operationeel', herkomst: 'gemeten', meet: 'inzage',
    doel: 'U kunnen laten zien wie uw echte naam achter uw codenaam opvroeg, en waarom.',
    /* HIER STOND EEN FOUT. De kaart zei dat dit spoor blijft; het beleid veegt
       het na de termijn hieronder. "Blijft altijd" en "blijft twee jaar" zijn
       niet hetzelfde, en het tweede is wat er gebeurt. */
    bewaartak: 'inzageLog',
    weg: { kan: false, grond: 'beschermt-u', reden: 'Dit spoor bestaat om u te beschermen. Zou u het kunnen wissen, dan zou iemand die bij u keek dat ook kunnen -- en dan beschermt het niemand meer. Het verdwijnt wel vanzelf na de termijn hieronder.' },
    bron: 'server/inzagelog.js' }
];
