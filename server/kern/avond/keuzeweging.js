/* Prijs en gemeten drukte wegen voor een avondvoorstel. Deze eigenaar
   ontvangt alleen kandidaten en voorkeuren; hij boekt en bewaart niets. */
'use strict';
  /* Alle zaken waar je kunt eten en die een kaart hebben. Zonder kaart kan een
     gast er niets bestellen en is een voorstel een gok. */
  function eetzaken(alle) {
    return (alle || []).filter(s => Array.isArray(s.menu) && s.menu.length);
  }

  /* Wat kost een avondmaal hier, per persoon? Uit de ECHTE kaart: het
     gemiddelde van een voor-, hoofd- en nagerecht als die er zijn, anders het
     gemiddelde van wat er staat. Geen prijsklasse-sterretjes maar het bedrag
     dat er werkelijk op de kaart staat. */
  function prijsPP(s) {
    const kaart = (s.menu || []).map(m => Math.round(Number(m.price) * 100)).filter(x => x > 0);
    if (!kaart.length) return 0;
    const cats = { __proto__: null };
    for (const m of (s.menu || [])) {
      const c = String(m.cat || 'overig').toLowerCase();
      (cats[c] = cats[c] || []).push(Math.round(Number(m.price) * 100));
    }
    const gem = (a) => Math.round(a.reduce((t, x) => t + x, 0) / a.length);
    const hoofd = Object.keys(cats).find(c => /hoofd/.test(c));
    const voor = Object.keys(cats).find(c => /voor/.test(c));
    const zoet = Object.keys(cats).find(c => /zoet|dessert|nagerecht/.test(c));
    if (hoofd) return gem(cats[hoofd]) + (voor ? gem(cats[voor]) : 0) + (zoet ? gem(cats[zoet]) : 0);
    return gem(kaart) * 2;
  }

  /* De pols weegt mee, maar UITSLUITEND het gemeten deel. Wat een zaak zelf
     invult ("rustig", "gezellig") en wat gasten melden komt wel in het scherm
     te staan, maar verandert de volgorde niet: een veld dat je hoger in de
     lijst zet zodra je het gunstig invult, is geen signaal maar een
     advertentie. Wat gemeten wordt, komt uit de eigen keuken en de eigen
     tafels en is na te rekenen; daar mag een voorstel op leunen. */
  function polsPunten(gemeten) {
    let punten = 0;
    const redenen = [];
    for (const m of (gemeten || [])) {
      if (m.bron !== 'gemeten') continue;
      if (m.onderwerp === 'bezetting' && m.waarde <= 40) {
        punten += 2; redenen.push('is nu rustig (' + m.tekst + ', ' + m.label + ')');
      } else if (m.onderwerp === 'bezetting' && m.waarde >= 85) {
        punten -= 2; redenen.push('zit nu bijna vol (' + m.tekst + ', ' + m.label + ')');
      }
      if (m.onderwerp === 'wachttijd' && m.waarde >= 30) {
        punten -= 2; redenen.push('de keuken loopt achter (' + m.tekst + ' wachttijd, ' + m.label + ')');
      }
    }
    return { punten, redenen };
  }

  /* De score van een zaak voor DEZE wens. Elke plus en min draagt zijn reden;
     die reden komt in het plan te staan. */
  function weeg(s, { plafondPP, voorkeurTekst, sfeer, gemeten }) {
    const redenen = [];
    let punten = 0;
    const nu = polsPunten(gemeten);
    punten += nu.punten;
    redenen.push(...nu.redenen);
    const pp = prijsPP(s);
    /* GEEN KAART IS GEEN NUL. Hier stond dat een zaak zonder kaart "binnen je
       budget past (ongeveer € 0.00 per persoon)" -- een zin die een gast in het
       scherm te lezen kreeg over een club waarvan we de prijzen niet kennen.
       Onbekend is geen plus en geen min: het telt niet mee en het zegt dat. */
    if (plafondPP && !pp) {
      redenen.push('wat het hier kost weten we niet: deze zaak heeft geen kaart in RTG');
    } else if (plafondPP) {
      if (pp <= plafondPP) { punten += 2; redenen.push('past binnen je budget (ongeveer € ' + (pp / 100).toFixed(2) + ' per persoon)'); }
      else { punten -= 3; redenen.push('zit boven je budget (ongeveer € ' + (pp / 100).toFixed(2) + ' per persoon)'); }
    }
    const tekst = (s.name + ' ' + (s.type || '') + ' ' + (s.city || '')).toLowerCase();
    for (const woord of String(voorkeurTekst || '').toLowerCase().split(/[,;]+/).map(x => x.trim()).filter(Boolean)) {
      if (tekst.includes(woord)) { punten += 2; redenen.push('sluit aan bij je voorkeur "' + woord + '"'); }
    }
    if (sfeer && tekst.includes(String(sfeer).toLowerCase())) { punten += 1; redenen.push('past bij de sfeer die je zocht'); }
    return { punten, redenen, prijsPP: pp };
  }


module.exports = { eetzaken, prijsPP, polsPunten, weeg };
