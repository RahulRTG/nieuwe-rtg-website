/* BankingOS in het Werk OS: de formulieren om te meten (BANKINGOS.md). Deze module tekent en
   leest velden; ./besparing.js toont en verstuurt. Bedragen gaan als hele centen naar de server. */
(function () {
  'use strict';
  const e = window.RTGWerk.esc;
  const naarCenten = v => v === '' || v == null ? null : Math.round(Number(v) * 100);
  const veld = (n, l, x = '') => '<label>' + e(l) + '<input class="veld" name="' + n + '" ' + x + '></label>';
  const kies = (n, l, opties) => '<label>' + e(l) + '<select class="veld" name="' + n + '">' + opties.map(o => '<option value="' + o[0] + '">' + e(o[1]) + '</option>').join('') + '</select></label>';
  const GETAL = 'type="number" step="0.01" min="0"', MAAND = 'type="month" required';
  const vorm = (soort, titel, velden, knop, data = '') => '<details><summary>' + e(titel) + '</summary><form data-bo="' + soort + '" ' + data + '><div class="ds-on-velden">' + velden +
    '</div><button class="knop" type="submit">' + e(knop) + '</button><p role="status" data-bo-uit></p></form></details>';
  const groep = (naam, titel, velden) => '<fieldset data-bo-groep="' + naam + '"><legend>' + e(titel) + '</legend><div class="ds-on-velden">' + velden + '</div></fieldset>';
  const erbij = (naam, tekst) => '<button class="knop stil" type="button" data-bo-erbij="' + naam + '">' + e(tekst) + '</button>';
  const POST = () => groep('post', 'Kostenpost', veld('naam', 'Naam', 'required maxlength="80"') + veld('bedrag', 'Kosten in de hele nulmeting, EUR', GETAL + ' required') +
    veld('variabel', 'Deel dat met het volume meebeweegt, in %', 'type="number" min="0" max="100" step="0.01" value="0" required') +
    veld('kostenbron', 'Kostenplaats en systeem', 'required maxlength="120"') + veld('bron', 'Bewijsstuk', 'maxlength="200"') + veld('index', 'Afgesproken index, bijvoorbeeld loon (mag leeg)', 'maxlength="40" pattern="[a-z0-9\\-]*"'));
  const GRENS = () => groep('grens', 'Grens voor kwaliteit of veiligheid', veld('naam', 'Naam', 'required maxlength="80"') +
    kies('richting', 'Afspraak', [['max', 'Hoogstens'], ['min', 'Minstens']]) + veld('waarde', 'Waarde', 'type="number" step="any" required'));
  const AFTREK = () => groep('aftrek', 'Bijkomende kosten', kies('soort', 'Soort', [['implementatie', 'Implementatie'], ['migratie', 'Migratie'], ['infrastructuur', 'Infrastructuur'],
    ['operationeel', 'Operationeel'], ['transitie', 'Transitie'], ['niet-toerekenbaar', 'Besparing die niet van BankingOS komt'], ['correctie', 'Andere correctie']]) +
    veld('omschrijving', 'Omschrijving', 'required maxlength="200"') + veld('bedrag', 'Bedrag in EUR', 'type="number" step="0.01" min="0.01" required') + veld('bron', 'Bewijsstuk', 'maxlength="200"'));
  const DEEL = { post: POST, grens: GRENS, aftrek: AFTREK };

  const project = () => vorm('project', 'Een project starten', veld('naam', 'Naam', 'required maxlength="100"') + veld('onderdeel', 'Organisatieonderdeel', 'required maxlength="100"') +
    veld('van', 'Eerste maand', MAAND) + veld('tot', 'Laatste maand', MAAND) + kies('besparing', 'Besparing', [['terugkerend', 'Terugkerend'], ['eenmalig', 'Eenmalig']]) +
    kies('volumeBron', 'Volume', [['afstemming', 'Geteld uit de afstemmingen'], ['opgave', 'Eigen opgave']]), 'Project starten');
  const nulmeting = p => vorm('nulmeting', p.nulmetingen.length ? 'Een nieuwe versie van de nulmeting' : 'De nulmeting vastleggen',
    veld('van', 'Eerste maand', MAAND) + veld('tot', 'Laatste maand', MAAND) + veld('volume', 'Verwerkte eenheden in deze maanden', 'type="number" min="0" step="1" required') +
    veld('volumeEenheid', 'Eenheid, bijvoorbeeld betalingen', 'maxlength="60"') + veld('methodiek', 'Meetmethodiek', 'maxlength="2000"') + veld('afwijking', 'Reden als de periode korter is dan 12 of langer dan 24 maanden', 'maxlength="500"') +
    (p.nulmetingen.length ? veld('motivatie', 'Waarom een nieuwe versie', 'required maxlength="500"') : '') + POST() + erbij('post', 'Nog een kostenpost') + GRENS() + erbij('grens', 'Nog een grens'), 'Voorleggen');
  function periode(p, q) {
    const nul = p.nulmetingen.find(n => q ? n.versie === q.nulmeting : n.stand === 'goedgekeurd'); if (!nul) return '';
    const maand = q ? 'type="month" readonly value="' : MAAND;
    return vorm('periode', q ? 'Deze meting corrigeren' : 'Een periode meten',
      veld('van', 'Eerste maand', q ? maand + e(q.van) + '"' : maand) + veld('tot', 'Laatste maand', q ? maand + e(q.tot) + '"' : maand) +
      (p.volumeBron === 'opgave' ? veld('volume', 'Verwerkte ' + (nul.volumeEenheid || 'eenheden'), 'type="number" min="0" step="1" required') : '') +
      nul.posten.map(x => groep('werkelijk', x.naam, '<input type="hidden" name="post" value="' + e(x.id) + '">' + veld('bedrag', 'Werkelijke kosten in EUR', GETAL + ' required') + veld('bron', 'Bewijsstuk', 'maxlength="200"'))).join('') +
      [...new Set(nul.posten.map(x => x.index).filter(Boolean))].map(i => groep('index', 'Index ' + i, '<input type="hidden" name="id" value="' + e(i) + '">' + veld('pct', 'Verandering sinds de nulmeting in %', 'type="number" step="0.01" required') + veld('bron', 'Bron', 'maxlength="200"'))).join('') +
      nul.kwaliteit.map(k => groep('kwaliteit', k.naam + ', ' + (k.richting === 'max' ? 'hoogstens ' : 'minstens ') + k.grens, '<input type="hidden" name="id" value="' + e(k.id) + '">' + veld('waarde', 'Gemeten waarde', 'type="number" step="any" required'))).join('') +
      erbij('aftrek', 'Bijkomende kosten toevoegen') + (q ? veld('reden', 'Reden van de correctie', 'required maxlength="500"') : ''), 'Meting vastleggen', q ? 'data-periode="' + e(q.id) + '"' : '');
  }
  const afstemming = () => vorm('afstemming', 'Twee lijsten afstemmen', veld('maand', 'Maand', MAAND) + veld('bronIntern', 'Herkomst van de eigen lijst', 'required maxlength="200"') + veld('bronExtern', 'Herkomst van de externe lijst', 'required maxlength="200"') +
    veld('intern', 'Eigen lijst (CSV)', 'type="file" accept=".csv,text/csv" required') + veld('extern', 'Externe lijst (CSV)', 'type="file" accept=".csv,text/csv" required') +
    '<p class="stil">Kolommen, met puntkomma ertussen: referentie;bedrag;valuta;datum;status;soort. De eerste regel is de kop.</p>', 'Vergelijken');

  const groepen = (f, naam) => [...f.querySelectorAll('[data-bo-groep="' + naam + '"]')].map(g => Object.fromEntries([...g.querySelectorAll('[name]')].map(x => [x.name, x.value])));
  const kenmerk = (naam, i) => (naam.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'post') + '-' + (i + 1);
  function lijst(tekst) {
    const rijen = tekst.replace(/^\ufeff/, '').split(/\r?\n/).filter(r => r.trim()).slice(1);
    return rijen.map((r, i) => {
      const [ref, bedrag, valuta, datum, status, soort] = r.split(';').map(c => c.trim().replace(/^"|"$/g, ''));
      let b = String(bedrag || ''); if (b.includes(',')) b = b.replace(/\./g, '').replace(',', '.');
      if (!/^-?\d+(\.\d{1,2})?$/.test(b)) throw new Error('Regel ' + (i + 2) + ' heeft geen geldig bedrag.');
      return { ref, centen: Math.round(Number(b) * 100), valuta: valuta || 'EUR', ...(datum ? { datum } : {}), ...(status ? { status } : {}), ...(soort ? { soort } : {}) };
    });
  }
  /* Van velden naar het bericht. De server keurt alles opnieuw; dit is alleen vertalen. */
  async function lees(f) {
    const los = Object.fromEntries([...f.elements].filter(x => x.name && x.type !== 'file' && !x.closest('[data-bo-groep]')).map(x => [x.name, x.value]));
    if (f.dataset.bo === 'project') return los;
    if (f.dataset.bo === 'afstemming') return { ...los, intern: lijst(await f.elements.intern.files[0].text()), extern: lijst(await f.elements.extern.files[0].text()) };
    if (f.dataset.bo === 'nulmeting') return { nulmeting: { ...los, volume: Number(los.volume),
      posten: groepen(f, 'post').map((p, i) => ({ id: kenmerk(p.naam, i), naam: p.naam, centen: naarCenten(p.bedrag), variabelBps: Math.round(Number(p.variabel) * 100), kostenbron: p.kostenbron, bron: p.bron, index: p.index || null })),
      kwaliteit: groepen(f, 'grens').map((k, i) => ({ id: kenmerk(k.naam, i), naam: k.naam, richting: k.richting, grens: Number(k.waarde) })) } };
    const { reden, ...m } = los;
    return { ...(f.dataset.periode ? { periodeId: f.dataset.periode, reden } : {}), meting: { ...m, ...(m.volume != null ? { volume: Number(m.volume) } : {}),
      werkelijk: groepen(f, 'werkelijk').map(w => ({ post: w.post, centen: naarCenten(w.bedrag), bron: w.bron })),
      aftrek: groepen(f, 'aftrek').map(a => ({ soort: a.soort, omschrijving: a.omschrijving, centen: naarCenten(a.bedrag), bron: a.bron })),
      indexen: Object.fromEntries(groepen(f, 'index').map(i => [i.id, { bps: Math.round(Number(i.pct) * 100), bron: i.bron }])),
      kwaliteit: Object.fromEntries(groepen(f, 'kwaliteit').map(k => [k.id, Number(k.waarde)])) } };
  }
  window.RTGWerkBesparingFormulieren = { project, nulmeting, periode, afstemming, lees, lijst, erbij: naam => DEEL[naam]() };
})();
