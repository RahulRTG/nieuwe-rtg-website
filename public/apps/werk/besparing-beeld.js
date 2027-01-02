/* BankingOS in het Werk OS: het beeld van een overeenkomst, van totaal tot bewijsstuk
   (BANKINGOS.md). Tekent alleen; ./besparing.js laadt en verstuurt. */
(function () {
  'use strict';
  const F = window.RTGWerkBesparingFormulieren, e = window.RTGWerk.esc;
  const euro = c => window.RTGWorkOndernemenUI.geld(c, { valuta: 'EUR', decimalen: 2 });
  const STAND = { UNDER_REVIEW: 'wacht op controle', VERIFIED: 'gecontroleerd, wacht op goedkeuring', APPROVED: 'goedgekeurd', REJECTED: 'afgewezen' };
  let data = { namen: {} };
  const knop = (soort, tekst, b, vraag) => '<button class="knop stil" type="button" data-bo-doe="' + soort + '" data-bo-b="' + e(JSON.stringify(b)) + '"' + (vraag ? ' data-bo-vraag="' + e(vraag) + '"' : '') + '>' + e(tekst) + '</button>';
  const cijfer = (t, c) => '<div><dt>' + e(t) + '</dt><dd>' + e(euro(c)) + '</dd></div>';
  const naam = wie => data.namen[wie] || (String(wie).startsWith('rtg:') ? 'RTG' : wie);

  function meting(o, p, q) {
    const m = q.meting, u = m.uitkomst, b = { overeenkomstId: o.id, projectId: p.id, periodeId: q.id };
    return '<details class="ds-on-opdracht"><summary>' + e(q.van) + ' tot en met ' + e(q.tot) + ' · netto ' + e(euro(u.nettoCenten)) + ' · ' + e(q.geschil ? 'betwist' : STAND[m.stand]) + '</summary>' +
      '<div class="ds-on-tabel" tabindex="0" role="region" aria-label="Berekening; horizontaal te verschuiven"><table><caption>Zo is dit bedrag berekend, met nulmeting versie ' + q.nulmeting + '</caption><thead><tr><th>Regel</th><th>Zou hebben gekost</th><th>Werkelijk</th><th>Verschil</th><th>Bewijsstuk</th></tr></thead><tbody>' +
      u.posten.map(x => '<tr><td>' + e(x.naam) + '</td><td>' + e(euro(x.referentieCenten)) + '</td><td>' + e(euro(x.werkelijkCenten)) + '</td><td>' + e(euro(x.verschilCenten)) + '</td><td>' + e(m.werkelijk.find(w => w.post === x.post).bron || 'ontbreekt') + '</td></tr>').join('') +
      m.aftrek.map(a => '<tr><td>' + e(a.soort + ': ' + a.omschrijving) + '</td><td></td><td></td><td>' + e(euro(-a.centen)) + '</td><td>' + e(a.bron || 'ontbreekt') + '</td></tr>').join('') +
      '</tbody></table></div>' + (u.kwaliteitGehaald ? '' : '<p>Een afgesproken grens is niet gehaald (' + e(u.kwaliteit.filter(k => !k.gehaald).map(k => k.naam + ' ' + k.waarde).join(', ')) + '). Deze periode levert geen vergoeding op.</p>') +
      (m.ontbreekt.length ? '<p>Voorlopig. Ontbreekt nog: ' + e(m.ontbreekt.join(', ')) + '.</p>' : '') +
      '<p>Gemeten door ' + e(naam(m.door)) + (m.controle ? ' · gecontroleerd door ' + e(naam(m.controle.door)) : '') + (q.besluit ? ' · vastgesteld op ' + e(euro(q.besluit.centen)) + ' door ' + e(naam(q.besluit.door)) : '') + '</p>' +
      (q.geschil ? '<p>Betwist: ' + e(euro(q.geschil.centen)) + ' · ' + e(q.geschil.reden) + '</p>' : '') + '<div class="ds-on-acties">' +
      (m.stand === 'UNDER_REVIEW' ? knop('controle', 'Klopt', { ...b, akkoord: true }, 'Wat heeft u gecontroleerd?') + knop('controle', 'Klopt niet', { ...b, akkoord: false }, 'Wat klopt er niet?') : '') +
      (m.stand === 'VERIFIED' ? knop('besluit', 'Goedkeuren', { ...b, akkoord: true }) + knop('besluit', 'Deel goedkeuren', { ...b, akkoord: true, bedrag: true }, 'Waarom een deel?') + knop('besluit', 'Afwijzen', { ...b, akkoord: false }, 'Waarom wijst u dit af?') : '') +
      (q.besluit && q.besluit.centen > 0 && !q.geschil ? knop('betwist', 'Betwisten', { ...b, bedrag: true }, 'Waarom betwist u dit?') : '') +
      (q.geschil ? knop('geschil-besluit', 'Geschil afronden', { ...b, bedrag: true }, 'Wat is de uitkomst, en waarom?') : '') + '</div>' + (q.geschil ? '' : F.periode(p, q)) + '</details>';
  }
  /* Welk bestand is gelezen, wat het zelf bewijst en wat er niet uit is meegenomen. */
  const bestanden = a => ['intern', 'extern'].map(k => [k === 'intern' ? 'Eigen lijst' : 'Externe lijst', a.bestanden && a.bestanden[k]]).filter(x => x[1]).map(([t, b]) => '<p>' + e(t + ': ' + b.naam + ' · ' + b.vorm + ' · ' + b.regels + ' regel(s)') +
    (b.saldocontrole ? ' · begin- en eindsaldo sluiten' : ' · zonder saldocontrole') + (b.buitenMaand ? ' · ' + b.buitenMaand + ' uit een andere maand overgeslagen' : '') + (b.nietGeboekt ? ' · ' + b.nietGeboekt + ' nog niet geboekt overgeslagen' : '') + '<br><small>SHA-256 ' + e(b.sha256) + '</small></p>').join('');
  function afstemming(o, p, a) {
    const open = a.verschillen.filter(v => v.stand === 'open');
    return '<details><summary>Afstemming ' + e(a.maand) + ' · ' + a.aantal.gelijk + ' gelijk · ' + open.length + ' verschil(len) open</summary>' + bestanden(a) + '<ul>' + a.verschillen.map(v => '<li>' + e(v.ref || 'zonder referentie') + ' · ' + e(v.oorzaak) + ' · ' + e(euro(v.verschilCenten)) + '<br>' +
      (v.stand === 'open' ? e(v.voorstel) + ' ' + knop('afstemming-besluit', 'Opgelost', { overeenkomstId: o.id, projectId: p.id, afstemmingId: a.id, verschilId: v.id }, 'Hoe is het opgelost?') : 'Opgelost: ' + e(v.oplossing.tekst)) + '</li>').join('') + '</ul></details>';
  }
  function project(o, p) {
    const b = { overeenkomstId: o.id, projectId: p.id };
    return '<section data-bo-project="' + e(p.id) + '" data-bo-overeenkomst="' + e(o.id) + '"><h4>' + e(p.naam) + ' · ' + e(p.onderdeel) + '</h4>' +
      p.nulmetingen.map(n => '<p>Nulmeting versie ' + n.versie + ' (' + e(n.van) + ' tot en met ' + e(n.tot) + '): ' + e(n.stand) + (n.ontbreekt.length ? '. Ontbreekt nog: ' + e(n.ontbreekt.join(', ')) : '') + '</p>' +
        (n.stand === 'voorgesteld' ? '<div class="ds-on-acties">' + knop('nulmeting-besluit', 'Nulmeting goedkeuren', { ...b, nulmeting: n.versie, akkoord: true }) + knop('nulmeting-besluit', 'Afwijzen', { ...b, nulmeting: n.versie, akkoord: false }, 'Waarom?') + '</div>' : '')).join('') +
      p.perioden.map(q => meting(o, p, q)).join('') + p.afstemmingen.map(a => afstemming(o, p, a)).join('') +
      F.afstemming() + F.periode(p) + F.nulmeting(p) + '</section>';
  }
  function overeenkomst(o) {
    const s = o.stand, v = o.voorwaarden, b = { overeenkomstId: o.id };
    if (!o.getekend) return '<section class="ds-ondernemen"><h3>' + e(v.naam) + '</h3>' + (o.geweigerd ? '<p>Geweigerd: ' + e(o.geweigerd.reden) + '</p>' : '<p>RTG vraagt ' + e(v.bps / 100) + '% van de nettobesparing die u zelf vaststelt, van ' + e(v.van) + ' tot en met ' + e(v.tot) + (v.maxVergoedingCenten ? ', met een maximum van ' + e(euro(v.maxVergoedingCenten)) : '') + '. Er zijn geen andere kosten.</p><dl>' +
      [['scope', 'Waarover'], ['verificatie', 'Controle'], ['correctie', 'Correcties'], ['geschillen', 'Geschillen'], ['beeindiging', 'Beëindigen'], ['exit', 'Uitvoer en overstap'], ['rechtsgebied', 'Recht']].map(x => '<dt>' + x[1] + '</dt><dd>' + e(v[x[0]]) + '</dd>').join('') + '</dl><div class="ds-on-acties">' +
      knop('aanvaard', 'Akkoord met deze voorwaarden', { ...b, hash: o.hash, akkoord: true }) + knop('weiger', 'Weigeren', b, 'Waarom?') + '</div>') + '</section>';
    return '<section class="ds-ondernemen"><h3>' + e(v.naam) + '</h3><dl class="ds-on-cijfers">' + cijfer('Zou hebben gekost', s.referentieCenten) + cijfer('Werkelijke kosten', s.werkelijkCenten) + cijfer('Brutobesparing', s.brutoCenten) + cijfer('Bijkomende kosten', s.aftrekCenten) +
      cijfer('Vastgestelde nettobesparing', s.nettoGoedgekeurdCenten) + cijfer('Nog niet vastgesteld', s.nettoOngeverifieerdCenten) + cijfer('Betwist', s.betwistCenten) + cijfer('Vergoeding aan RTG', s.gefactureerdCenten) + cijfer('Blijft bij u', s.voordeelBankCenten) + '</dl>' +
      '<p>' + e(v.bps / 100) + '% van de vastgestelde nettobesparing, over de hele looptijd opgeteld. ' + (s.verschilCenten > 0 ? 'Nog te factureren: ' + e(euro(s.verschilCenten)) + '.' : s.verschilCenten < 0 ? 'U krijgt terug: ' + e(euro(-s.verschilCenten)) + '.' : 'Er staat niets meer te verrekenen.') + '</p>' +
      (s.facturen.length ? '<ul>' + s.facturen.map(f => '<li>' + e(f.nummer) + ' · ' + e(f.datum) + ' · ' + e(euro(f.exclCenten)) + ' zonder btw' + (f.creditVan ? ' · creditnota op ' + e(f.creditVan) : '') + ' <button class="knop stil" type="button" data-bo-pdf="' + e(f.id) + '" data-bo-van="' + e(o.id) + '" aria-label="Download ' + e(f.nummer) + '">Download</button></li>').join('') + '</ul>' : '') +
      '<div class="ds-on-acties"><button class="knop stil" type="button" data-bo-uitvoer="' + e(o.id) + '">Alles meenemen (JSON)</button>' + (o.einde ? '<span>Eindigt na ' + e(o.einde) + '</span>' : knop('beeindig', 'Opzeggen', { ...b, maand: true }, 'Waarom zegt u op?')) + '</div>' +
      Object.values(o.projecten).map(p => project(o, p)).join('') + '<div data-bo-overeenkomst="' + e(o.id) + '">' + F.project() + '</div></section>';
  }
  window.RTGWerkBesparingBeeld = { teken: d => { data = d; return d.overeenkomsten.map(overeenkomst).join(''); } };
})();
