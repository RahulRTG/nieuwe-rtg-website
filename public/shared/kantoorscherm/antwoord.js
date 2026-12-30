/* EEN ANTWOORD VAN DE SERVER, LEESBAAR. Eén tekenaar voor alle vragen van een
   kantoorscherm: losse gegevens worden een regel, lijsten een lijst met namen.

   Kenmerken (id's), posities en punten blijven weg: daar heeft een mens niets aan.
   Al het andere blijft staan, ook zonder eigen etiket; dan is de naam van het veld het
   etiket. Zo verdwijnt er nooit stil iets uit een antwoord. */
(function (w) {
  'use strict';
  var MAX = 25;
  var WEG = /^(status|ok|id|ref|at|lat|lng|punten|geometrie|centrum|midden|grenzen|ouder|gebied|zone|soort|domein|van|naar|door|bron|code|vanaf|tot|bestond|objectId|zaakId|label|conditie|paden|vast|\w+(Id|Door))$/;
  /* Wat voor elk antwoord gelijk is, staat onderaan in een dicht deel. */
  var ACHTERGROND = /^(soorten|niveaus|categorieen|regime|bronnen|standaardSla|aannames|vanzelf|niveau|venster)$/;
  var TITEL = ['naam', 'titel', 'omschrijving', 'vraag', 'label', 'wijk', 'gebiedNaam', 'kop', 'wat', 'partij', 'functie', 'zone', 'soortLabel', 'soort'];
  var ETIKET = { let_op: '', aantal: 'Aantal', objecten: 'Objecten', zaken: 'Zaken', werk: 'Werk', soortLabel: 'Soort', conditieLabel: 'Conditie', bouwjaar: 'Bouwjaar', levensduurJaar: 'Levensduur in jaren',
    laatsteInspectie: 'Laatste inspectie', risico: 'Risico', eigenaar: 'Eigenaar', beheerder: 'Beheerder', waarde: 'Waarde', vervanging: 'Vervanging', onderhoud: 'Onderhoud', plaats: 'Plaats',
    redenen: 'Waarom', reden: 'Reden', score: 'Urgentie', overMaanden: 'Maanden over tijd', soortWerk: 'Werk', vierOgen: 'Tweede persoon nodig', benedenstrooms: 'Hangt eraan', bovenstrooms: 'Hangt hieraan',
    afgekapt: 'Lijst is ingekort', geraakt: 'Wordt geraakt', kritiek: 'Veiligheidskritiek', capaciteitKw: 'Capaciteit (kW)', geschatKw: 'Geschat verbruik (kW)', gemetenKw: 'Gemeten verbruik (kW)', bezetPct: 'Bezet (%)',
    ruimteKw: 'Ruimte (kW)', congestie: 'Net zit vol', afnemers: 'Afnemers', opdrachten: 'Opdrachten', voorstellen: 'Voorstellen', maatregelen: 'Maatregelen', winstKw: 'Levert op (kW)', terug: 'Daarna', doelen: 'Doelen',
    projecten: 'Projecten', budget: 'Budget', uitgegeven: 'Uitgegeven', huur: 'Huur per maand', m2: 'Vierkante meters', leeg: 'Staat leeg', leegMaanden: 'Maanden leeg', sinds: 'Sinds', omgeving: 'Omgeving', panden: 'Panden',
    organen: 'Organen', mandaat: 'Wie mag tot welk bedrag', fracties: 'Fracties', zetels: 'Zetels', stemmen: 'Stemmen', adviezen: 'Adviezen', besluiten: 'Besluiten', raadplegingen: 'Raadplegingen', systemen: 'Systemen',
    terugval: 'Doet uit zichzelf', lokaal: 'Ter plaatse', papier: 'Op papier', staat: 'Stand', nooitGeoefend: 'Nooit geoefend', geoefendAt: 'Geoefend op', wijken: 'Wijken', gebieden: 'Gebieden', voorzieningen: 'Voorzieningen',
    plekken: 'Plekken', wachtDagen: 'Wachttijd in dagen', perWijk: 'Per wijk', signalen: 'Signalen', prioriteit: 'Prioriteit', ploeg: 'Ploeg', uitvoerder: 'Uitvoerder', categorie: 'Waarover', kosten: 'Kosten', uren: 'Uren',
    knelpunten: 'Knelpunten', aannames: 'Aannames', verwacht: 'Verwacht', advies: 'Advies', eind: 'Loopt tot', tariefUur: 'Tarief per uur', samenvatting: 'Kort', meting: 'Meting', uitleg: 'Uitleg', maanden: 'Maanden' };
  var esc = function (s) { return w.RTGKantoorLijst.esc(s); };
  function getal(n) { return new Intl.NumberFormat(document.documentElement.lang || 'nl', { maximumFractionDigits: 2 }).format(n); }
  function etiket(k) {
    if (Object.prototype.hasOwnProperty.call(ETIKET, k)) return ETIKET[k];
    k = k.replace(/At$/, 'Op').replace(/(Naam|Label)$/, '').replace(/[-_]/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
    return k.charAt(0).toUpperCase() + k.slice(1);
  }
  function los(x) { return x === null || typeof x !== 'object'; }
  function leeg(x) { return x == null || x === '' || (typeof x === 'object' && !Object.keys(x).length); }
  function waarde(k, x) {
    if (typeof x === 'boolean') return x ? 'ja' : 'nee';
    if (typeof x !== 'number') return esc(x);
    if (x > 1e12) return esc(new Date(x).toLocaleDateString(document.documentElement.lang || 'nl', { day: 'numeric', month: 'long', year: 'numeric' }));
    if (/jaar$/i.test(k) && x > 1000) return String(x);
    return (/budget|uitgegeven|kosten|huur|tarief|vervanging$|bedrag/i.test(k) ? '€ ' : '') + getal(x);
  }
  function titelVan(x) { for (var i = 0; i < TITEL.length; i++) if (typeof x[TITEL[i]] === 'string' && x[TITEL[i]]) return TITEL[i]; return ''; }
  /* De losse gegevens van een ding achter elkaar; wat dieper zit, in een zin erachter. */
  function zin(x, zonder) {
    return Object.keys(x).filter(function (k) { return k !== zonder && !WEG.test(k) && !leeg(x[k]) && x[k + 'Naam'] === undefined && x[k + 'Label'] === undefined; }).map(function (k) {
      var v = x[k], e = k === 'waarde' ? '' : etiket(k);
      if (los(v)) return (e ? esc(e) + ': ' : '') + waarde(k, v);
      if (Array.isArray(v)) return (e ? esc(e) + ': ' : '') + (v.every(los) ? v.map(function (y) { return waarde(k, y); }).join(', ')
        : v.slice(0, 5).map(function (y) { var t = titelVan(y); return t ? esc(y[t]) : zin(y); }).join(', ') + (v.length > 5 ? ' en nog ' + (v.length - 5) : ''));
      return (e ? esc(e) + ': ' : '') + zin(v);
    }).join(' · ');
  }
  function rij(titel, tekst) { return '<li class="ds-lijst__rij"><span><span class="ds-lijst__titel">' + titel + '</span>' + (tekst ? '<span class="ds-lijst__tekst">' + tekst + '</span>' : '') + '</span></li>'; }
  function lijst(k, v) {
    var rijen = Array.isArray(v) ? v : Object.keys(v).map(function (n) { return los(v[n]) || Array.isArray(v[n]) ? { naam: etiket(n), waarde: v[n] } : Object.assign({ naam: v[n].label || etiket(n) }, v[n]); });
    return '<h3 class="ds-label">' + esc(etiket(k)) + '</h3>' + (!rijen.length ? '<p class="ds-meta">Niets.</p>' : '<ul class="ds-lijst ds-lijst--tekst">' + rijen.slice(0, MAX).map(function (x) {
      if (los(x)) return rij(waarde(k, x));
      var t = titelVan(x); return t ? rij(esc(x[t]), zin(x, t)) : rij(zin(x));
    }).join('') + '</ul>' + (rijen.length > MAX ? '<p class="ds-meta">En nog ' + (rijen.length - MAX) + '. Kies een gebied of soort om minder te zien.</p>' : ''));
  }
  function toon(d) {
    var regels = '', lijsten = '', achter = '';
    Object.keys(d).forEach(function (k) {
      var v = d[k];
      if (k === 'let_op' || v == null || (WEG.test(k) && !(Array.isArray(v) && v.length && !/^(punten|soort)/.test(k)))) return;
      if (los(v)) { if (v !== '') regels += rij(esc(etiket(k)), waarde(k, v)); return; }
      if (!Array.isArray(v) && titelVan(v)) { regels += rij(esc(v[titelVan(v)]), zin(v, titelVan(v))); return; }
      if (ACHTERGROND.test(k)) achter += lijst(k, v); else lijsten += lijst(k, v);
    });
    return (regels ? '<ul class="ds-lijst ds-lijst--tekst">' + regels + '</ul>' : '') + lijsten + (achter && (regels || lijsten) ? '<details class="ds-sectie"><summary>Achtergrond</summary>' + achter + '</details>' : achter) + (d.let_op ? '<p class="ds-meta">' + esc(d.let_op) + '</p>' : '');
  }
  w.RTGKantoorAntwoord = { toon: toon };
})(window);
