/* DE KERN-AANBOUW, DEEL DRIE: de RTG Life-stapel.

   Alles wat over het leven van het lid zelf gaat: doelen, dagmetingen, training,
   medicijnen, de noodkaart, gewoonten, de dagcheck-in, gekoppelde toestellen,
   het toegankelijkheidsprofiel, het gedachtenboek, het Consent Center, de
   dagcoach en het ene scherm. Afgesplitst van ./aanbouw2.js toen die over de
   10 KB-keuringsgrens ging; zie docs/life.md voor de samenhang.

   DE VOLGORDE IS GEDRAG, en hier op drie plekken:
   - Training komt NA de metingen, want aftekenen schrijft een beweging-meting.
   - De noodkaart komt NA het medicatieschema, want hij leest de middelenlijst.
   - De dagcoach en Life komen als LAATSTE en krijgen de kern mee in plaats van
     losse functies: ze lezen lagen die verspreid gemonteerd zijn, en een kopie
     op montagemoment zou undefined bevriezen.
   ========================================================================== */
'use strict';

module.exports = function bouwKernAanDrie(kern, grens) {
  const { db, save, crypto, schoon, DATA_DIR } = kern;
  /* De doelenmotor (kern/doelen.js): waar u begon, waar u heen wilt, wanneer
     en waarom. De mijlpalen worden afgeleid en niet bewaard, zodat een gemiste
     week geen mislukking is maar gewoon een ander pad. */
  Object.assign(kern, require('../kern/doelen')({ db, save, crypto, schoon }));
  require('../routes/doelen')(grens('doelen'));
  /* De knelpuntmotor (kern/knelpunt/): welke weg naar een doel ligt open, wat
     blokkeert hem, en wat is niet nagegaan. Hij staat NAAST de doelen en niet
     erin: doelen.js rekent een pad tussen twee getallen die het lid koos, deze
     rekent met randvoorwaarden die het lid opgeeft. Bewaart niets. */
  require('../routes/knelpunt')(grens('knelpunt'));
  /* De dagmetingen (kern/metingen.js): slaap, beweging en water, door het lid
     zelf ingevuld. De bron die RTG Life miste; herkomst blijft zichtbaar. */
  Object.assign(kern, require('../kern/metingen')({ db, save }));
  require('../routes/metingen')(grens('metingen'));
  /* Het medicatieschema (kern/medicatie.js): uw eigen lijst en uw eigen wekker.
     RTG bepaalt nooit een dosering en controleert geen combinaties; wat er staat
     heeft het lid overgetikt van het doosje. Staat hier BOVEN de noodkaart, want
     die leest de lijst eruit. */
  Object.assign(kern, require('../kern/medicatie')({ db, save, schoon, crypto }));
  require('../routes/medicatie')(grens('medicatie'));
  /* Het trainingsschema (kern/trainingsschema.js).
     LET OP DE NAAM: er bestaat al een server/training.js, en dat is iets heel
     anders -- de micro-learning voor personeel in de PDA. Die twee mogen niet
     dezelfde bestandsnaam dragen; toen dat wel zo was, is test/training.test.js
     van dat andere onderdeel per ongeluk overschreven. RTG schrijft geen
     training voor -- geen sets, geen opbouw, geen belastingscore. Aftekenen
     schrijft een beweging-meting weg via de metingenlaag, zodat er geen tweede
     beweegcijfer naast het bestaande komt. Staat daarom NA de metingen. */
  Object.assign(kern, require('../kern/trainingsschema')({ db, save, schoon, crypto,
    metingZet: kern.metingZet }));
  require('../routes/trainingsschema')(grens('trainingsschema'));
  /* Een schema van een BEVOEGDE vakman (kern/vakschema.js, RUGDEKKING.md par.
     4.4). Staat direct na het trainingsschema en krijgt `trainingZet` mee: een
     aanvaard voorstel landt in het EIGEN schema van het lid langs de gewone weg,
     zodat er geen tweede plek ontstaat waar schema's wonen. De vakman stelt
     alleen voor; bevestigen doet de mens. */
  Object.assign(kern, require('../kern/vakschema')({ db, save, crypto, schoon,
    findSupplier: kern.findSupplier, persoonseis: kern.persoonseis,
    keyVanCodenaam: kern.keyVanCodenaam, trainingZet: kern.trainingZet }));
  require('../routes/vakschema')(grens('vakschema'));
  /* En de ZAAKkant hier, en niet bij de andere supplier-routes. Dat is geen
     voorkeur maar noodzaak, en het heeft een uur gekost: routes/supplier.js
     wordt gemonteerd in opzet/routes.js, en die draait VOOR deze laag. De
     route stond daar dus te kijken naar een kern waar `vakschema` nog niet in
     zat, sloeg zichzelf over met `if (!vakschema) return;` en gaf daarna
     eeuwig 404. Een wachter die een bedradingsfout in stilte omzet in "die
     route bestaat niet", is precies het soort groen waar niemand iets aan
     heeft -- de e2e-toets vond hem, geen enkele unittoets kon dat. */
  require('../routes/supplier/vakschema')(grens('vakschema-zaak'));
  /* De voedingslaag (kern/voeding.js): wat u van plan bent te eten. Een PLAN en
     geen meting -- er wordt niets geteld en er komt geen oordeel over wat u eet.
     Leest de allergenen uit het zorgprofiel als geheugensteun, niet als filter:
     alleen de keuken weet wat er in de pan ging. */
  Object.assign(kern, require('../kern/voeding')({ db, save, schoon, crypto, zorgVan: kern.zorgVan }));
  require('../routes/voeding')(grens('voeding'));
  /* De noodkaart (kern/noodkaart.js): een noodcontact en, als u dat wilt, uw
     allergenen en uw medicijnen -- gelezen uit het zorgprofiel en het
     medicatieschema, niet gekopieerd. Niemand kan hem opvragen; u toont hem zelf. */
  Object.assign(kern, require('../kern/noodkaart')({ db, save, schoon,
    zorgVan: kern.zorgVan, medicijnenVan: kern.medicatieVoorNoodkaart }));
  require('../routes/noodkaart')(grens('noodkaart'));
  /* Gewoonten (kern/gewoonten.js): kleine dingen die u vaker wilt doen. De
     reeksteller staat UIT tot het lid hem zelf aanzet, en een gebroken reeks is
     geen gebeurtenis -- geen melding, geen rood. */
  Object.assign(kern, require('../kern/gewoonten')({ db, save, schoon, crypto }));
  require('../routes/gewoonten')(grens('gewoonten'));
  /* De dagcheck-in (kern/gemoed.js) op de grens uit kern/zorgniveau.js. De
     grens staat er eerder dan de functie: elke vrije tekst gaat er langs voor
     er iets terugkomt, en slaat hij aan, dan is er geen tip maar een weg naar
     echte hulp. */
  Object.assign(kern, require('../kern/gemoed')({ db, save, schoon }));
  require('../routes/gemoed')(grens('gemoed'));
  /* Het gedachtenboek (kern/gedachten.js): opschrijven voor uzelf. Er leest geen
     model mee en er wordt niets samengevat; de crisisregel bewaart hier WEL en
     zet de weg naar hulp ernaast, want woorden laten verdwijnen straft eerlijk
     zijn. */
  Object.assign(kern, require('../kern/gedachten')({ db, save, schoon, crypto }));
  require('../routes/gedachten')(grens('gedachten'));
  /* Gekoppelde toestellen (kern/toestellen.js): de tweede herkomst. Een eigen
     smalle sleutel per toestel die precies een ding kan -- een dagmeting
     wegschrijven -- en die het lid altijd kan intrekken. */
  Object.assign(kern, require('../kern/toestellen')({ db, save, crypto, schoon,
    metingVanToestel: kern.metingVanToestel }));
  require('../routes/toestellen')(grens('toestellen'));
  /* Het toegankelijkheidsprofiel (kern/toegankelijk.js): hoe het scherm zich
     hoort te gedragen. Hangt aan het ik-domein, want het is een instelling van
     het lid over zichzelf; shared/basis.js voert hem uit op elke pagina. */
  Object.assign(kern, require('../kern/toegankelijk')({ accounts: kern.accounts }));
  // Wie ben ik voor Rahul: omgang, voornaamwoorden en de eigen geloofskeuze.
  require('../routes/ik')(grens('ik'));
  /* De identiteits- en toestemmingsstapel staat in ./aanbouw4.js en komt als
     LAATSTE, want alles hierboven moet er al zijn: Life, de dagcoach en de
     tijdlijn krijgen de kern mee en lezen wat hier is gemonteerd. */
  require('./aanbouw4')(kern, grens);
};
