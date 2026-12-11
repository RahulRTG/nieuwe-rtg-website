/* Bewaring van plaatswaarnemingen, toestemmingsvensters en aanwezigheid.
   De bestaande termijnen, auditgronden en verzamelvormen blijven gelijk. */
'use strict';
module.exports = [
  /* DE PLAATSLAAG (PLAATS.md). Plaats was de enige categorie die nergens in dit
     beleid stond, terwijl de positie op vier plekken tegelijk woonde met vier
     eigen bewaarregels. Dat is precies waar zonderBeleid() voor bestaat, en het
     was de langste tijd het grootste gat erin.

     De termijnen zijn kort en dat is geen zuinigheid maar het ontwerp: een
     venster hoort binnen een dienst af te lopen, en wat er buiten valt heeft
     geen doel meer. kern/plaats ruimt zelf op bij elke aanraking; dit is het
     tweede slot, voor de tak die stil blijft liggen omdat niemand hem meer
     aanraakt. */
  { tak: 'plaatsVensters', label: 'toestemmingsvensters voor plaats', dagen: 2, grond: 'nodig',
    vorm: 'lijst', datum: 'geopend', waarom: 'een venster duurt hoogstens een dienst; wat er na twee dagen nog staat is een venster dat niemand heeft gesloten' },
  { tak: 'plaatsWaarnemingen', label: 'hek-waarnemingen (binnen/buiten)', dagen: 2, grond: 'nodig',
    vorm: 'lijst', datum: 'at', waarom: 'hoort bij een venster en gaat met dat venster mee weg; dit vangt wat een gemist opruimmoment liet staan' },
  /* De dag van het laatste bezoek per lid (kern/aanwezigheid.js). Dertien
     maanden, besloten door de eigenaar op 25 september 2026: genoeg voor een
     retentie over 365 dagen, en een lid dat een jaar en een maand weg is,
     verdwijnt uit dit spoor. */
  { tak: 'laatstActief', label: 'dag van het laatste bezoek per lid', dagen: 395, grond: 'nodig',
    vorm: 'mapVanLijsten', leegWeg: true, datum: 'dag', waarom: 'retentie als aanwezigheid (30, 90 en 365 dagen); alleen een dag, geen tijd of handeling' },
  { tak: 'plaatsLog', label: 'actielog van de plaatslaag', dagen: 90, grond: 'audit',
    vorm: 'lijst', datum: 'at', waarom: 'een lid moet kunnen navragen waarom zijn toestel iets over zijn plaats heeft gemeld; dat is de tegenhanger van de laag zelf en mag hem overleven' }
];
