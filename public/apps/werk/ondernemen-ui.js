(function () {
  'use strict';
  const e = window.RTGWerk.esc;
  const geld = (n, g) => n === null ? 'Niet bekend' : new Intl.NumberFormat(document.documentElement.lang || navigator.language, {
    style: 'currency', currency: g.valuta, minimumFractionDigits: g.decimalen, maximumFractionDigits: g.decimalen
  }).format(n / 10 ** g.decimalen);
  const knop = (naam, attr) => '<button class="knop" type="button" ' + attr + '>' + e(naam) + '</button>';
  function financieel(p, mag) {
    const g = p.geld;
    if (!g) return '<p>Voor kosten, ontvangsten en scenario\'s zijn financiële rechten nodig.</p>';
    return '<dl class="ds-on-cijfers">' + [
      ['Voorstel', g.voorstelMinor], ['Afgesproken', g.afgesprokenMinor], ['Bekende kosten', g.bekendeKostenMinor],
      ['Ruimte na bekende kosten', g.ruimteNaBekendeKostenMinor], ['Aangetoonde ontvangst', g.ontvangstMinor]
    ].map(([label, n]) => '<div><dt>' + e(label) + '</dt><dd>' + e(geld(n, g)) + '</dd></div>').join('') + '</dl>' +
      '<p class="stil">' + e(g.let) + '</p><p>Betaling: ' + e(g.betaling.label || 'Geen betaalbewijs') +
      '. ' + e(g.betaling.uitleg) + '</p>' +
      '<h4>Leveranciersafspraken</h4>' + (g.leveranciers.length ? '<ul>' + g.leveranciers.map(l => '<li>' + e(l.titel) + ' · ' + e(l.stand) +
        ' · ' + e(geld(l.bedragMinor, g)) + (g.gedekteLeveranciers.includes(l.id) ? ' · gedekt door gekoppelde uitgave' : '') + '</li>').join('') + '</ul>' : '<p>Geen actieve leveranciersafspraken vastgelegd.</p>') +
      '<h4>Gekoppelde uitgaven</h4>' + (g.uitgaven.length ? '<ul>' + g.uitgaven.map(u => '<li>' + e(u.omschrijving) + ' · ' + e(geld(u.bedragMinor, g)) +
        ' · ' + e(u.stand) + ' · kenmerk ' + e(u.id) + '</li>').join('') + '</ul>' : '<p>Geen uitgaven aan deze opdracht gekoppeld.</p>') +
      '<ul class="stil">' + g.onbekend.map(x => '<li>' + e(x.reden) + '</li>').join('') + '</ul>' +
      window.RTGWorkAanpassing.budget(p) + window.RTGWorkAanpassing.afspraak(p) +
      window.RTGWorkOndernemenFormulieren.uitgave(p, mag) + window.RTGWorkOndernemenFormulieren.scenario(p) + window.RTGWorkFactuur.formulier(p);
  }
  function opdracht(p, d) {
    return '<details class="ds-on-opdracht" data-on-project="' + e(p.id) + '" data-decimalen="' + e(p.geld?.decimalen ?? 2) + '"><summary><b>' + e(p.naam) + '</b> · ' + e(p.klant) +
      ' <span class="tag">' + e(p.stand) + '</span></summary><p>' + e(p.datum || 'Uitvoerdatum nog niet bepaald') +
      (p.locatie ? ' · ' + e(p.locatie) : '') + '</p>' +
      '<p>Voortgang: ' + p.taken.klaar + ' van ' + p.taken.totaal + ' taken klaar. ' + p.taken.geblokkeerd + ' geblokkeerd. ' +
      (p.taken.uren === null ? 'Geschreven uren: niet gemeten.' : 'Geschreven uren: ' + e(Math.round(p.taken.uren * 100) / 100) + '.') + '</p>' +
      '<ul>' + p.signalen.map(s => '<li>' + e(s.tekst) + '</li>').join('') + '</ul>' +
      '<details><summary>Uren bij deze opdracht</summary>' + knop('Urenregistratie openen', 'data-on-uren-open="' + e(p.id) + '"') + '<div data-on-uren-beeld></div></details>' +
      knop('Open dagelijks werk', 'data-on-werk="' + e(p.id) + '" data-offset="' + p.praktijkOffset + '"') + financieel(p, d.magIndienen) +
      '<small>Bron: opdracht ' + e(p.id) + ', versie ' + p.versie + ', werkruimte ' + e(p.bron.werkruimte) + '.</small></details>';
  }
  function teken(d, filter) {
    const totaal = (t, key, label) => '<div><dt>' + label + '</dt><dd>' + e(geld(t[key].bedragMinor, t)) +
      '</dd><small>' + t[key].bronnen + ' van ' + t[key].van + ' opdrachten met deze bron</small></div>';
    return '<section class="ds-ondernemen" aria-label="Ondernemerssturing"><p>' + e(d.organisatie.naam) + ' · ' + e(d.scope) +
      '</p><p class="stil">Gelezen op ' + e(new Date(d.gemetenOp).toLocaleString(document.documentElement.lang || navigator.language)) + '</p>' +
      '<form data-on-filter class="ds-on-velden"><label>Zoek opdracht of klant<input class="veld" name="zoek" maxlength="120" value="' + e(filter.zoek || '') + '"></label>' +
      '<label>Werkstand<select class="veld" name="stand"><option value="">Alle standen</option>' +
      d.standen.map(s => '<option' + (s === filter.stand ? ' selected' : '') + '>' + e(s) + '</option>').join('') +
      '</select></label><label>Volgorde vervolgacties<select class="veld" name="volgorde"><option value="belemmering">Belemmeringen eerst</option><option value="datum"' +
      (filter.volgorde === 'datum' ? ' selected' : '') + '>Vroegste uitvoerdatum eerst</option></select></label><button class="knop" type="submit">Filter toepassen</button></form>' +
      '<dl class="ds-on-cijfers">' + Object.entries(d.perStand).map(([s, n]) => '<div><dt>' + e(s) + '</dt><dd>' + n + '</dd></div>').join('') + '</dl>' +
      (d.financieel ? d.totalen.map(t => '<h3>Opdrachtbedragen · ' + e(t.valuta) + '</h3><dl class="ds-on-cijfers">' +
        totaal(t, 'afgesproken', 'Afgesproken') + totaal(t, 'ontvangen', 'Aangetoonde ontvangst') + totaal(t, 'bekendeKosten', 'Bekende kosten') + '</dl>').join('') :
        '<p>Financiële gegevens zijn afgeschermd voor uw rol.</p>') +
      '<p class="stil">Voorstellen zijn geen omzet. Kosten zijn onvolledig en bedragen in verschillende valuta worden niet opgeteld.</p>' +
      '<h3>Uw opdrachten · ' + d.pagina.totaal + '</h3>' + (d.opdrachten.length ? d.opdrachten.map(p => opdracht(p, d)).join('') :
        '<p>Geen opdrachten binnen deze selectie. Begin via Uw dagelijkse werk of pas de filters aan.</p>') +
      '<nav class="ds-on-acties" aria-label="Opdrachtpagina\'s">' + (d.pagina.offset ? knop('Vorige 25', 'data-on-pagina="' + Math.max(0, d.pagina.offset - 25) + '"') : '') +
      (d.pagina.offset + 25 < d.pagina.totaal ? knop('Volgende 25', 'data-on-pagina="' + (d.pagina.offset + 25) + '"') : '') + '</nav></section>';
  }
  function aandacht(d) {
    const link = { projecten: 'projecten', service: 'service', bouw: 'bouw', recht: 'recht', governance: 'besluit', it: 'it' };
    return '<section class="ds-ondernemen" aria-label="Ondernemersbriefing"><h3>Vervolgacties · ' + d.aandachtTotaal + '</h3><p>' + e(d.volgorde) + '</p>' +
      '<ul>' + d.aandacht.map(a => '<li>' + e(a.naam) + ': ' + e(a.tekst) + ' ' + knop('Naar opdracht', 'data-on-werk="' + e(a.projectId) + '" data-offset="' + a.praktijkOffset + '"') + '</li>').join('') + '</ul>' +
      (d.aandachtTotaal > d.aandacht.length ? '<p>De eerste 100 acties staan hier. Gebruik de filters om uw selectie te verfijnen.</p>' : '') +
      (d.gezondheid ? '<h3>Signalen uit de organisatie</h3><ul>' + d.gezondheid.rood.map(r => '<li>' + r.aantal + ' ' + e(r.id) + ' ' +
        knop('Open bron', 'data-on-module="' + link[r.blok] + '"') + '</li>').join('') + '</ul><p>' + d.gezondheid.gemeten.meetbaar + ' van ' +
        d.gezondheid.gemeten.van + ' signalen meetbaar.</p><ul>' + d.gezondheid.nietGemeten.map(r => '<li>' + e(r.id) + ': ' + e(r.reden) + '</li>').join('') + '</ul>' :
        '<p>Organisatiebrede cijfers vragen het recht voor cijferinzage.</p>') +
      '<h3>Verder in uw organisatie</h3><div class="ds-on-acties">' + knop('Afwezigheid en overdracht', 'data-on-module="continuiteit"') + d.werkvelden.map(v => v.beschikbaar ? knop(v.naam, 'data-on-module="' + v.id + '"') :
        '<span class="stil">' + e(v.naam) + ' · geen toegang</span>').join('') + '</div><h3>Wat dit overzicht nog niet kan vaststellen</h3><ul>' +
      d.grenzen.map(t => '<li>' + e(t) + '</li>').join('') + '</ul></section>';
  }
  function uitkomst(r) {
    return '<h4>Scenario op uw aannames</h4><dl class="ds-on-cijfers">' + [
      ['Inkoop en uitgaven na wijziging', r.uitkomst.inkoopMinor], ['Ingevoerde arbeid', r.uitkomst.arbeidMinor],
      ['Totale ingevoerde kosten', r.uitkomst.totaleKostenMinor], ['Resterende ruimte', r.uitkomst.ruimteMinor]
    ].map(([k, v]) => '<div><dt>' + e(k) + '</dt><dd>' + e(geld(v, r)) + '</dd></div>').join('') +
      '</dl>' + window.RTGWorkMilieu.resultaat(r.milieu) + '<p>Inkoopbasis: ' + e(geld(r.aannames.inkoopBasisMinor, r)) + ' · ' + e(r.aannames.inkoopBron) + '.</p><p>' + e(r.let) + '</p><ul>' + r.nietBerekend.map(t => '<li>Niet berekend: ' + e(t) + '</li>').join('') + '</ul>';
  }
  window.RTGWorkOndernemenUI = { teken, aandacht, uitkomst, geld };
})();
