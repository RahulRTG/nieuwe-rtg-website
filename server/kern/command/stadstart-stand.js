/* De gemeten voortgang van een stadsinrichting, inclusief open mensenwerk.
   Start of stopt niets en leest het weefsel via de bestaande late binding. */
'use strict';
module.exports = ({ landpakket, staat, W }) => {
  /* Wat er per stad nodig is, met per stap waar het antwoord vandaan komt. */
  function stappen(stad) {
    const uit = [];
    let landOk = false;
    let landUitleg = 'geen land opgegeven';
    if (stad.land) {
      try {
        const st = landpakket ? landpakket.stand(stad.land) : null;
        if (!st || st.error) landUitleg = 'er is geen landpakket voor ' + stad.land;
        else { landOk = !!st.actief; landUitleg = st.actief ? 'het landpakket van ' + stad.land + ' staat aan'
          : 'het landpakket van ' + stad.land + ' bestaat maar staat niet aan'; }
      } catch (e) { landUitleg = 'het landregister is onleesbaar (' + e.message + ')'; }
    }
    uit.push({ stap: 'landpakket', bron: 'LANDEN.json', gedaan: landOk, aard: 'gemeten', uitleg: landUitleg });

    const st = staat();
    const dicht = Object.keys(st).filter(id => st[id] && st[id].perPlaats && st[id].perPlaats[stad.sleutel] === false);
    uit.push({ stap: 'schakelkast', bron: 'server/functies (per-plaats-as)', gedaan: true, aard: 'gemeten',
      uitleg: dicht.length ? dicht.length + ' functie(s) staan hier dicht: ' + dicht.join(', ')
        : 'geen enkele functie staat in deze stad dicht' });

    /* Het weefsel. Deze stap STOND op "kan een knop niet doen": de boom droeg
       een geografie zonder sleutel "welke stad". Sinds die verbouwing
       (kern/stadsweefsel/steden.js) draagt hij meerdere wortels, en meet deze
       stap of DEZE stad er echt in staat -- met haar eigen zones. */
    let zones = null;
    try { const w = W(); zones = w && typeof w.weefselZones === 'function' ? w.weefselZones(stad.naam) : null; }
    catch (e) { zones = null; }
    const heeft = Array.isArray(zones) && zones.length > 0;
    uit.push({ stap: 'stadsweefsel', bron: 'kern/stadsweefsel', gedaan: heeft, aard: 'gemeten',
      uitleg: heeft
        ? zones.length + ' zones met hun straatsegmenten staan in het weefsel (' + zones.join(', ') + ')'
        : 'deze stad staat niet in het weefsel. Start hem opnieuw, of zet hem er met de hand in; ' +
          'zonder gebieden hoort een melding uit deze stad nergens bij.' });
    return uit;
  }

  /* WAT ER NA HET STARTEN NOG MENSENWERK BLIJFT. Deze lijst is korter geworden
     doordat het weefsel meerdere steden ging dragen, maar hij is niet leeg --
     en de twee die erbij kwamen zijn eerlijker dan de ene die eraf ging. */
  const MENSENWERK = [
    'de zones hernoemen: een nieuwe stad krijgt het generieke startraster (Centrum, Marina, Boulevard...), en die namen kloppen zelden',
    'er ligt geen wegennet onder een tweede stad; kern/navigatie kent er een, en dat is dat van de eerste stad',
    'Stadsdozen plaatsen: het weefsel kent de zones, maar er staat nog geen sensor in',
    'een gemeente of beheerder die de openbare-ruimtebesluiten neemt',
    'de lokale tarieven en openingstijden nalopen; het landpakket dekt het land en niet de stad'
  ];

  function kaart(s) {
    const stapjes = stappen(s);
    return {
      naam: s.naam, sleutel: s.sleutel, land: s.land, gestart: s.gestart, door: s.door,
      stappen: stapjes, open: stapjes.filter(x => !x.gedaan).map(x => x.stap),
      mensenwerk: MENSENWERK,
      let: 'deze stand is met opzet eerlijker dan de knop: "gestart" betekent dat de administratie ' +
        'klaarstaat, niet dat de stad draait.'
    };
  }

  return { kaart, MENSENWERK };
};
