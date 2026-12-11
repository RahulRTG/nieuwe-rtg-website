/* App-gids voor gesprekken, persoonlijke netwerken en post. Inhoud en volgorde volgen de bestaande app-gids. */
const G = require('./entry');
module.exports = {
  '/apps/comm.html': G('Berichten: al je contact in een app. Sturen, bellen, videobellen, snaps en afspraken in een gesprekslijst.',
    ['Open een gesprek en kies daar wat het wordt: tekst, bellen of videobellen', 'Deel een snap of plan een afspraak vanuit hetzelfde gesprek', 'Zoek op codenaam om een nieuw gesprek te beginnen'],
    'Contact met iemand is EEN ding, geen vier apps: alles van dezelfde persoon staat in hetzelfde gesprek, ook wat vroeger in Bellen of Snaps woonde.'),
  '/apps/berichten.html': G('Je berichten met vrienden en partners, automatisch vertaald als dat nodig is.',
    ['Stuur een bericht op codenaam', 'Bel of videobel vanuit het gesprek', 'Deel een snap of verhaal met wie jij kiest'],
    'Berichten in een andere taal worden voor je vertaald; jij leest en schrijft gewoon in je eigen taal.'),
  /* RTG Wereld staat naast comm.html en niet erin: contact is een eigen app met
     een eigen levensduur (zie kern/wereld/koppel.js). Wat je hier leest hoort
     dus ook uit te leggen dat het er twee zijn, en waar de naad zit. */
  '/apps/wereld.html': G('RTG Wereld: al je sociale kanten in \u00e9\u00e9n app. Bovenaan kies je de wereld, de app blijft dezelfde.',
    ['Schakel bovenaan tussen Alles, Lifestyle, Business, Communities en Priv\u00e9', 'Alles wat je in De Salon, op Pulse of op het zakelijke prikbord plaatst, komt hier samen in \u00e9\u00e9n tijdlijn', 'Tik "Bericht" bij iemand: je springt naar Berichten, in het gesprek met die persoon'],
    'E\u00e9n identiteit, \u00e9\u00e9n netwerk, \u00e9\u00e9n app: je hoeft niet naar een aparte werk-app om een zakelijk contact te spreken, want het is gewoon dezelfde persoon.'),
  '/apps/genootschap.html': G('Genootschap: je besloten groepen binnen RTG, met een prikbord en bijeenkomsten.',
    ['Richt er een op en kies wie erbij mag: openbaar, besloten of geheim', 'Zet iets op het prikbord, of stel een peiling voor met een paar keuzes', 'Roep een bijeenkomst uit en zie wie ja, misschien of nee zegt'],
    'Geheim is hier echt geheim: zo\'n genootschap staat in geen enkele lijst en is alleen met een uitnodiging te vinden.'),
  '/apps/metier.html': G('Métier: je vak binnen RTG. Een beroepsprofiel op je codenaam, met de rollen die RTG echt heeft gezien.',
    ['Vul je beroepskop in en zet erbij wat je doet; je RTG-rollen staan er al bij, bevestigd', 'Geef je naam vrij aan een werkgever als je ergens op solliciteert, en trek hem daarna weer in', 'Laat Rahul meekijken naar je profiel, een brief opstellen of een gesprek met je oefenen'],
    'Je naam is hier een sleutel, geen veld op een pagina: je geeft hem per werkgever, en je ziet altijd wie hem heeft bekeken.'),
  '/apps/salon.html': G('De Salon: het besloten sociale netwerk van RTG. Leden en partners plaatsen hier zelf, op codenaam.',
    ['Plaats een bericht met een of meer foto\'s; geef elke foto een korte beschrijving voor wie niet ziet', 'Volg leden en partners die je wilt blijven zien, en bewaar posts voor jezelf', 'Vraag Rahul om een bijschrift of om de reacties samen te vatten; jij drukt zelf op plaatsen'],
    'Je bepaalt zelf wie op je post mag reageren, en verbergen is prive: alleen jij ziet die post niet meer.'),
  '/apps/rtmail.html': G('RTG Mail: je eigen postvak binnen RTG, op je codenaam. Post lezen en schrijven, opbergen, zoeken en gesprekken volgen.',
    ['Wissel van map met de balk bovenaan: postvak in, archief, prullenbak en verzonden -- opbergen is een MAP, je post is nooit weg omdat je op een knop drukte', 'Zoek in je eigen postvak; berg op, geef een ster of laat een bericht sluimeren tot morgen', 'Open het gesprek om vraag en antwoord onder elkaar te zien, en vraag Rahul om een samenvatting: elke regel wijst terug naar het bericht waar hij vandaan komt', 'Je vindt RTG Mail ook als kanaal in de Berichten-app, tussen je andere gesprekken', 'RTG Mail bezorgt en bewaart; geld en toegang regel je altijd zelf in de bron-app'],
    'Alles op codenaam: je echte naam blijft in de kluis, ook in je post. Links en bijlagen van niet-geverifieerde afzenders blijven geblokkeerd.')
};
