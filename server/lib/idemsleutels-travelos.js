/* TRAVELOS -- wat is hier "hetzelfde verzoek"? Verklaringen van schermen uit
   de TravelOS-familie die de voltooiproef (scripts/lib/voltooi/) met een
   dubbeltik als dubbel werk betrapte.

   DE ROUTETEKENAAR VAN EEN OV-ZAAK (routes/ov.js, kern/ov/dienst.js). De lijst
   lezen verandert niets. Bewaren zonder `id` MAAKT een lijn, en een dubbeltik
   op "Bewaren" maakte er twee met dezelfde naam en haltes; leden zagen die lijn
   dan dubbel op de OV-kaart (./voltooi/ovroutes.js). Een echte tweede lijn
   verschilt in naam of haltes, en een wijziging of weghalen draagt het id.

   DE SUITE IN DE RESIDENCE (routes/member/residentie.js, kern/residentie/
   suite.js). Neerzetten voegt een meubel toe; een dubbeltik zette twee
   dezelfde meubels op dezelfde plek. Weghalen gaat op VOLGNUMMER (`i`), dus
   een dubbeltik haalde ook het meubel weg dat daarna op dat nummer schoof --
   erger dan dubbel, want dat tweede meubel had niemand aangewezen
   (./voltooi/residentie.js). Een woordelijk gelijk verzoek binnen het venster
   is daarom een herhaling; wie bewust twee keer hetzelfde wil, doet dat na
   het venster of op een andere plek.

   DE CHARTERAANVRAAG (routes/luchthaven.js, kern/luchthaven/royaal.js). Elke
   aanvraag wordt een regel die operations beoordeelt en waarvoor een stand of
   helipad wordt gezocht; een dubbeltik maakte er twee van dezelfde vlucht
   (./voltooi/vluchten.js). Een tweede echte aanvraag verschilt in soort,
   bestemming, datum of tijd. */
'use strict';
const SLEUTELS = {
  'POST /api/staff/ov/lijnen': { leest: true },
  'POST /api/staff/ov/lijn/zet': { zelfdeVerzoek: true },
  'POST /api/residentie/meubel/zet': { zelfdeVerzoek: true },
  'POST /api/residentie/meubel/weg': { zelfdeVerzoek: true },
  /* De eigen suite lezen verandert niets. Naam en open/dicht zetten VERVANGT
     een stand en voegt niets toe (kern/residentie/suite.js suiteZet): de
     handler is daar zelf idempotent op. Een poort die een woordelijk gelijke
     herhaling het oude antwoord geeft, zou open -> dicht -> open binnen het
     venster de derde stap laten opslokken; daarom doet de poort hier niets. */
  'POST /api/residentie/suite': { leest: true },
  'POST /api/residentie/suite/zet': { nietIdempotent: true,
    waarom: 'zet een stand (naam, open) en de handler is daar zelf idempotent op; een herhaald oud antwoord zou een wissel open/dicht binnen het venster opslokken' },
  'POST /api/member/vluchten/charter': { zelfdeVerzoek: true },
  /* De vluchtorder: deze lezen en rekenen alleen. */
  'POST /api/member/vluchten/orders': { leest: true },
  'POST /api/member/vluchten/order/voorstel': { leest: true },
  'POST /api/member/vluchten/reisinfo': { leest: true },
  'POST /api/lucht/orders': { leest: true },
  'POST /api/member/vluchten/zoek': { leest: true },
  'POST /api/lucht/elders/maak': { nietIdempotent: true, waarom: 'hetzelfde nummer op dezelfde dag geeft 409; er komt geen tweede bij' },
  /* De hele reis: drie lezen alleen. Loslaten en bijwerken brengen naar een
     STAND (alles los; elke rit bij de vlucht van nu) en doen een tweede keer
     niets. Een bewaard antwoord zou een tweede verschuiving laten opslokken. */
  'POST /api/mob/heelreis/plan': { leest: true },
  'POST /api/mob/heelreis/aanbod': { leest: true },
  'POST /api/mob/heelreis/mijn': { leest: true },
  'POST /api/mob/heelreis/loslaten': { nietIdempotent: true, waarom: 'brengt naar een stand (alles los); de handler is daar zelf idempotent op' },
  'POST /api/mob/heelreis/bijwerken': { nietIdempotent: true, waarom: 'zet elke rit bij de huidige vlucht; wat al goed staat wordt overgeslagen' },
  /* De reisverzekeraar en het overzicht. Koppelen zet een STAND, en ontkoppelen
     direct na koppelen is een echte tweede stap. Vraag, uitnodiging en antwoord
     weert de kern zelf: een lopende vraag komt terug, de rest geeft 409. */
  'POST /api/member/reisoverzicht': { leest: true },
  'POST /api/member/reispolis': { leest: true },
  'POST /api/supplier/reispolis': { leest: true },
  'POST /api/member/reispolis/koppel': { nietIdempotent: true, waarom: 'zet een stand (gekoppeld of niet); de handler is daar zelf idempotent op' },
  'POST /api/member/reispolis/vraag': { nietIdempotent: true, waarom: 'zonder akkoord leest hij alleen; met akkoord geeft een tweede tik dezelfde lopende vraag terug' },
  'POST /api/supplier/reispolis/uitnodigen': { nietIdempotent: true, waarom: 'een lopende polis of uitnodiging voor dit lid in dezelfde dagen geeft 409; er komt geen tweede bij' },
  'POST /api/supplier/reispolis/antwoord': { nietIdempotent: true, waarom: 'hetzelfde antwoord nog eens verandert niets en een ander antwoord geeft 409; een antwoord wordt nooit overschreven' },
  /* Stoelen en prijs VERVANGEN een stand; terug naar een eerdere prijs binnen
     het venster is een echte derde stap en geen herhaling. */
  'POST /api/lucht/verkoop/zet': { nietIdempotent: true,
    waarom: 'zet een stand (stoelen, prijs) en de handler is daar zelf idempotent op; een herhaald oud antwoord zou een prijs die heen en terug gaat opslokken' }
};
module.exports = { SLEUTELS };
