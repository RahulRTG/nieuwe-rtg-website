/* RTG BOUWSTENEN -- bestaande functies als onderdeel van een eigen website.

   Dit is een REGISTER en geen domein (WORLDNETWORK.md par. H). Een bouwsteen
   wijst naar de functie die het werk al doet en bezit zelf niets: geen opslag,
   geen prijs, geen tweede offertestroom. Per bouwsteen staat er

     eigenaar   welk kernbestand het werk doet
     route      welke bestaande ingang hij opent (null = alleen tonen)
     mag        voor welke zaak hij werkt
     instellen  welke velden de maker mag invullen; nooit vrije code
     mutatie    wat er gebeurt bij herhalen (de klassen van kern/mutatie.js)
     terugval   wat de bezoeker krijgt als hij niet (meer) mag

   EEN BLOK OP EEN PAGINA IS GEEN TOESTEMMING. `mag` wordt gevraagd bij het
   samenstellen, bij het openen van de site en opnieuw bij het versturen.
   Verandert een zaak van genre, dan valt het blok vanzelf terug.

   Een RECEPT zet een werkend geheel klaar uit bouwstenen. Daarna is het ontwerp
   van de ondernemer en past die alles aan in de Website-maker. */
'use strict';
const { VAK_GENRES } = require('./vakwerk/genres');
const mutatie = require('./mutatie');

const isVak = s => !!(s && Object.prototype.hasOwnProperty.call(VAK_GENRES, s.type));
const iedereZaak = s => !!s;

const BOUWSTENEN = {
  offerte: { label: 'Vraag een offerte', eigenaar: 'kern/vakwerk/pro.js', route: '/api/browser/bericht',
    mag: isVak, instellen: ['kop', 'knop'], mutatie: 'sleutelVereist',
    terugval: 'Een bericht in de werklijst van de zaak.',
    blok: () => ({ type: 'formulier', soort: 'offerte', kop: 'Vraag een offerte', knop: 'Vraag offerte aan' }) },
  vraag: { label: 'Stel een vraag', eigenaar: 'routes/webbrowser.js', route: '/api/browser/bericht',
    mag: iedereZaak, instellen: ['kop', 'knop'], mutatie: 'sleutelVereist',
    terugval: 'Het formulier verdwijnt van de pagina.',
    blok: () => ({ type: 'formulier', soort: 'vraag', kop: 'Stel ons een vraag', knop: 'Verstuur' }) }
};
// tonen zonder handeling: de bron wordt bij elk bezoek opnieuw gelezen
for (const [id, label] of [['diensten', 'Diensten en prijzen'], ['fotos', 'Foto\'s'], ['reviews', 'Beoordelingen'],
  ['openingstijden', 'Openingstijden'], ['contact', 'Contact']]) {
  BOUWSTENEN[id] = { label, eigenaar: 'kern/webplatform-live.js', route: null, mag: iedereZaak, instellen: [],
    mutatie: 'idempotent', terugval: 'Zonder inhoud staat er niets.', blok: () => ({ type: 'zaakdata', bron: id }) };
}
mutatie.poort(BOUWSTENEN, 'kern/bouwstenen.js');

const RECEPTEN = {
  vakman: {
    label: 'Vakman',
    uitleg: 'Een website waarop klanten een offerte vragen. U geeft een prijs in uw zaak-app; na akkoord staat de afspraak in uw agenda.',
    /* Bewust niet elk vakgenre: een tandarts of dierenarts is geen klus met een
       offerte, en een chef of rijschool heeft een eigen verhaal nodig. */
    genres: ['bouw', 'hovenier', 'schoonmaak', 'zzp', 'verhuizer', 'ithulp', 'autogarage', 'fotograaf'],
    voorpagina: ['diensten', 'offerte', 'fotos', 'reviews'],
    paginas: [{ naam: 'Contact', slug: 'contact', stenen: ['contact', 'openingstijden', 'vraag'] }]
  }
};

const mag = (id, s) => !!(BOUWSTENEN[id] && BOUWSTENEN[id].mag(s));
const heeftRecept = id => Object.prototype.hasOwnProperty.call(RECEPTEN, String(id || ''));
const receptenVoor = s => Object.entries(RECEPTEN).filter(([, r]) => s && r.genres.includes(s.type))
  .map(([id, r]) => ({ id, label: r.label, uitleg: r.uitleg }));

function bouw(id, s, typeLabel) {
  if (!heeftRecept(id)) return { status: 400, error: 'Dit recept bestaat niet.' };
  const r = RECEPTEN[id];
  if (!r.genres.includes(s.type)) return { status: 403, error: 'Dit recept past niet bij uw soort zaak.' };
  const blokken = (namen, voor) => namen.filter(n => mag(n, s)).map(n => Object.assign({ id: voor + n }, BOUWSTENEN[n].blok()));
  const voet = n => ({ id: 'r-voet' + n, type: 'voettekst', tekst: s.name + ' · op het RTG-web' });
  return { titel: s.name, thema: 'donker', accent: '#7F1634',
    blokken: [
      { id: 'r-hero', type: 'hero', kop: s.name, sub: typeLabel(s) + (s.city ? ' · ' + s.city : ''), knop: '' },
      { id: 'r-intro', type: 'tekst', tekst: 'Vertel wat er moet gebeuren en wanneer het u uitkomt. U krijgt een prijs terug. Pas na uw akkoord staat de afspraak vast.' },
      ...blokken(r.voorpagina, 'r-'), voet('h')
    ],
    paginas: r.paginas.map(p => ({ id: 'r-p-' + p.slug, naam: p.naam, slug: p.slug, blokken: [...blokken(p.stenen, 'r-'), voet(p.slug.slice(0, 6))] })) };
}

module.exports = { BOUWSTENEN, RECEPTEN, mag, receptenVoor, bouw };
