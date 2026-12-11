/* Startontwerpen voor een zaak en een lid. De blokken verwijzen naar live
   zaakdata; opslaan, publiceren en het ophalen van die data gebeurt elders. */
'use strict';
module.exports = ({ typeLabel }) => {
/* De automatische site: het hele zaakprofiel als bloktaal-ontwerp. Vaste
     kop en voet, en daartussen een live blok per bron die de zaak vandaag
     heeft -- wat er later bijkomt in het profiel, komt vanzelf mee omdat de
     blokken verwijzen en niet kopieren. */
function genereer(s) {
    const voet = n => ({ id: 'g-voet' + n, type: 'voettekst', tekst: s.name + ' · op het RTG-web · onderdeel van het huis van Rahul Travel Group' });
    // de voorpagina: wie we zijn, het beeld en wat gasten van ons vinden
    const blokken = [
      { id: 'g-hero', type: 'hero', kop: s.name,
        sub: (typeLabel(s) + (s.city ? ' · ' + s.city : '')),
        knop: 'Ontdek ' + s.name },
      { id: 'g-intro', type: 'tekst',
        tekst: s.name + ' is partner van Rahul Travel Group. Alles op deze site komt live uit ons bedrijfsprofiel -- wat u hier ziet, is wat er vandaag is.' },
      { id: 'g-zf', type: 'zaakdata', bron: 'fotos' },
      { id: 'g-zr', type: 'zaakdata', bron: 'reviews' },
      voet('h')
    ];
    // de aanbodpagina: alles wat de zaak vandaag verkoopt en organiseert, live
    const aanbod = ['menu', 'diensten', 'kamers', 'agenda', 'events']
      .map((bron, i) => ({ id: 'g-z' + i, type: 'zaakdata', bron }));
    const paginas = [
      { id: 'g-p-aanbod', naam: 'Aanbod', slug: 'aanbod', blokken: [...aanbod, voet('a')] },
      /* Alleen live blokken, met opzet: heeft de zaak geen openstaande
         vacatures, dan verdwijnt deze pagina vanzelf uit de navigatie. */
      { id: 'g-p-werk', naam: 'Werken bij ons', slug: 'werken-bij-ons', blokken: [
        { id: 'g-zt', type: 'zaakdata', bron: 'team' },
        { id: 'g-zv', type: 'zaakdata', bron: 'vacatures' }
      ] },
      { id: 'g-p-contact', naam: 'Contact', slug: 'contact', blokken: [
        { id: 'g-zc', type: 'zaakdata', bron: 'contact' },
        { id: 'g-zu', type: 'zaakdata', bron: 'openingstijden' },
        { id: 'g-form', type: 'formulier', kop: 'Stel ons een vraag', knop: 'Verstuur' },
        voet('c')
      ] }
    ];
    return { titel: s.name, thema: 'donker', accent: '#7F1634', blokken, paginas };
  }

/* De persoonlijke site:ieders eigen plek op het RTG-web, op CODENAAM --
     de echte naam blijft in de kluis, ook hier. Zelfde principe als de
     bedrijfssite: een compleet startpunt, daarna van het lid zelf. */
function genereerPersoon(codenaam) {
    return { titel: codenaam, thema: 'donker', accent: '#7F1634',
      blokken: [
        { id: 'gp-hero', type: 'hero', kop: codenaam, sub: 'Lid van Rahul Travel Group', knop: 'Maak kennis' },
        { id: 'gp-intro', type: 'tekst', tekst: 'Dit is mijn eigen plek op het RTG-web. Vertel hier wie je bent, wat je maakt of waar je van houdt -- open de Website-maker en maak hem van jou.' },
        { id: 'gp-kol', type: 'kolommen', lk: 'Wat ik doe', lt: 'Schrijf hier over je werk, je vak of je projecten.', rk: 'Waar ik van houd', rt: 'Reizen, muziek, eten -- wat je maar kwijt wilt.' },
        { id: 'gp-voet', type: 'voettekst', tekst: codenaam + ' · op het RTG-web' }
      ],
      paginas: [
        { id: 'gp-p-contact', naam: 'Contact', slug: 'contact', blokken: [
          { id: 'gp-ct', type: 'tekst', tekst: 'Een bericht via deze pagina komt binnen als gesprek in mijn leden-app. We moeten daarvoor wel verbonden zijn -- zo houden we het hier rustig.' },
          { id: 'gp-form', type: 'formulier', kop: 'Schrijf me', knop: 'Verstuur' },
          { id: 'gp-voet2', type: 'voettekst', tekst: codenaam + ' · op het RTG-web' }
        ] }
      ] };
  }
return { genereer, genereerPersoon };
};
