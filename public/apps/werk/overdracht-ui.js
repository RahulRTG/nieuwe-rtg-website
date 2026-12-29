(function () {
  'use strict';
  const e = window.RTGWerk.esc;
  const knop = (tekst, a) => '<button class="knop" type="button" ' + a + '>' + e(tekst) + '</button>';
  const lijst = r => '<ul>' + r.map(s => '<li>' + e(s) + '</li>').join('') + '</ul>';
  function personen(d, naam, label, filter) {
    return '<label>' + label + '<select class="veld" name="' + naam + '" required><option value="">Kies een persoon</option>' +
      d.leden.filter(filter).map(l => '<option value="' + e(l.id) + '">' + e(l.naam) + ' · ' + e(l.id) + '</option>').join('') + '</select></label>';
  }
  function start(t, handeling) {
    return '<form data-overdracht="' + handeling + '" data-taak="' + e(t.id) + '" data-versie="' + t.versie + '" data-bron="' + e(t.bron) +
      '" data-overdracht-id="' + e(t.overdracht?.id || '') + '" data-confirmation-digest="' + e(t.overdracht?.bevestigingen?.[handeling] || '') + '">';
  }
  function slot(label, accepteren) {
    return '<label>Werkafspraak of uitgevoerde proef<textarea class="veld" name="toelichting" maxlength="500" required></textarea></label>' +
      (accepteren ? '<label><input type="checkbox" name="capaciteit" required> Ik heb de benodigde tijd voor deze inzet.</label>' +
        '<label><input type="checkbox" name="getest" required> Ik heb de werkinstructie beproefd; hierboven staat wat ik heb gecontroleerd.</label>' : '') +
      '<label><input type="checkbox" name="akkoord" required> Ik bevestig deze handeling.</label>' +
      '<button class="knop" type="submit">' + label + '</button><p role="status" data-overdracht-uit></p></form>';
  }
  function voorstel(t, d) {
    if (!d.beheren || !t.open || t.extern || t.overdracht) return '';
    if (!t.wieId) return '<details><summary>Persoon controleren</summary><p>De naam is niet aan een persoon gekoppeld. Kies bewust wie dit werk uitvoert.</p>' +
      start(t, 'koppelen') + personen(d, 'vanId', 'Huidige uitvoerder', l => l.status === 'actief' && !l.extern) + slot('Persoon koppelen') + '</details>';
    return '<details><summary>Vervanging voorstellen</summary><p>Periode: ' + e(d.van) + ' tot en met ' + e(d.tot) + '.</p>' + start(t, 'voorstellen') +
      '<input type="hidden" name="van" value="' + e(d.van) + '"><input type="hidden" name="tot" value="' + e(d.tot) + '">' +
      personen(d, 'naarId', 'Vervanger', l => l.status === 'actief' && !l.extern && l.id !== t.wieId) +
      '<label>Werkinstructie<select class="veld" name="artikelId" required><option value="">Kies een kennisversie</option>' +
      d.artikelen.map(a => '<option value="' + e(a.id) + '">' + e(a.titel) + ' · v' + a.versie + ' · geldig tot ' + e(a.geldigTot || 'onbekend') + '</option>').join('') +
      '</select></label><p>Gebruik de bestaande kennisbank voor een actuele instructie met houdbaarheidsdatum.</p>' + slot('Overdracht voorstellen') + '</details>';
  }
  function overdracht(t) {
    const o = t.overdracht; if (!o) return '';
    const aannemen = o.magAannemen && !o.belemmeringen.length;
    return '<p><b>' + e(o.stand) + '</b> · ' + e(o.vanNaam) + ' → ' + e(o.naarNaam) + ' · ' + e(o.van) + ' t/m ' + e(o.tot) + '</p>' +
      '<p>' + e(o.instructie || 'De werkinstructie vraagt aanvullende toegang.') + '</p>' +
      (o.artikel ? knop('Lees werkinstructie · ' + o.artikel.titel + ' · v' + o.artikel.versie, 'data-overdracht-artikel="' + e(o.artikel.id) + '"') +
        '<div data-overdracht-kennis></div>' : '') + lijst(o.belemmeringen) +
      (aannemen ? '<details><summary>Deze overdracht aannemen</summary><p>Na uw acceptatie staat de taak direct op uw naam, ook als het venster later begint.</p>' +
        start(t, 'aannemen') + slot('Overdracht aannemen', true) + '</details>' : '') +
      (o.magIntrekken ? '<details><summary>Voorstel intrekken of weigeren</summary>' + start(t, 'intrekken') + slot('Voorstel intrekken') + '</details>' : '') +
      (o.magTeruggeven ? '<details><summary>Taak teruggeven</summary><p>Dit zet de uitvoerder terug op de oorspronkelijke persoon, mits die nu toegang heeft.</p>' +
        start(t, 'teruggeven') + slot('Taak teruggeven') + '</details>' : '') +
      (o.magTeruggeven && !t.open ? '<details><summary>Overdracht afsluiten na uitvoering</summary>' + start(t, 'afronden') + slot('Overdracht afsluiten') + '</details>' : '') +
      (o.magHerbevestigen && t.open ? '<details><summary>Werkinstructie opnieuw controleren</summary><p>Alleen de aangewezen vervanger kan opnieuw bevestigen.</p>' +
        start(t, 'herbevestigen') + slot('Controle vastleggen', true) + '</details>' : '');
  }
  function taak(t, d, voorstellen) {
    return '<article class="ds-on-opdracht" data-overdracht-taak="' + e(t.id) + '"><h4>' + e(t.titel) + '</h4><p>' + e(t.wie || 'Geen uitvoerder') +
      ' · ' + e(t.deadline || 'Datum onbekend') + ' · ' + e(t.kolom) + '</p>' + overdracht(t) + (voorstellen ? voorstel(t, d) : '') +
      '<small>Taak ' + e(t.id) + (t.wieId ? ' · persoon ' + e(t.wieId) : ' · persoonskoppeling ontbreekt') + '</small>' +
      (t.historie.length ? '<details><summary>Overdrachtshistorie</summary>' + lijst(t.historie.map(h => h.stand + ' · ' + h.at + ' · door ' + (h.doorNaam || h.door) + (h.toelichting ? ' · ' + h.toelichting : ''))) + '</details>' : '') + '</article>';
  }
  function paginas(p, veld) {
    return '<nav class="ds-on-acties" aria-label="' + (veld === 'offset' ? 'Open werk' : 'Overdrachten') + '">' +
      (p.offset ? knop('Vorige 25', 'data-overdracht-pagina="' + veld + '" data-offset="' + Math.max(0, p.offset - 25) + '"') : '') +
      (p.offset + 25 < p.totaal ? knop('Volgende 25', 'data-overdracht-pagina="' + veld + '" data-offset="' + (p.offset + 25) + '"') : '') + '</nav>';
  }
  function teken(d) {
    return '<section class="ds-ondernemen" aria-label="Afwezigheid en overdracht"><p>' + e(d.let) + '</p>' +
      '<form class="ds-on-velden" data-overdracht-filter>' + (d.beheren ? '<label>Afwezige persoon<select class="veld" name="lidId">' + d.leden.map(l =>
        '<option value="' + e(l.id) + '"' + (l.id === d.lid.id ? ' selected' : '') + '>' + e(l.naam) + ' · ' + e(l.id) + ' · ' + e(l.status) + '</option>').join('') + '</select></label>' : '<p>Mijn open werk: ' + e(d.lid.naam) + '</p>') +
      '<label>Van<input class="veld" type="date" name="van" value="' + e(d.van) + '" required></label><label>Tot en met<input class="veld" type="date" name="tot" value="' + e(d.tot) + '" required></label>' +
      '<button class="knop" type="submit">Afwezigheid bekijken</button></form><dl class="ds-on-cijfers">' + [
        ['Open taken in beeld', d.telling.open], ['Aanvaard zonder actuele belemmering', d.telling.afgedekt], ['Wachtende vervolgtaken', d.telling.afhankelijk],
        ['Datum ontbreekt', d.telling.zonderDatum], ['Onzekere naamkoppelingen', d.telling.onzekerOpNaam]
      ].map(([label, aantal]) => '<div><dt>' + label + '</dt><dd>' + aantal + '</dd></div>').join('') + '</dl>' +
      '<p>' + d.telling.later + ' taken liggen na dit venster. ' + d.telling.zonderEigenaar + ' open taken in de werkruimte hebben geen uitvoerder.</p>' +
      '<h3>Open werk van ' + e(d.lid.naam) + '</h3>' + (d.taken.length ? d.taken.map(t => taak(t, d, true)).join('') : '<p>Geen exact gekoppelde open taken in dit venster.</p>') + paginas(d.pagina, 'offset') +
      '<h3>Overige voorstellen en overdrachten · ' + d.ontvangstPagina.totaal + '</h3>' + d.overdrachten.map(t => taak(t, d, false)).join('') + paginas(d.ontvangstPagina, 'ontvangstOffset') +
      '<h3>Onzekere koppelingen · eerste 25 van ' + d.telling.onzekerOpNaam + '</h3>' + d.onzeker.map(t => taak(t, d, true)).join('') +
      '<h3>Afhankelijk werk · eerste 25 van ' + d.telling.afhankelijk + '</h3>' + lijst(d.afhankelijk.map(t => t.titel + ' · ' + t.id)) + '</section>';
  }
  function aandacht(d) {
    const problemen = [...d.taken, ...d.overdrachten].flatMap(t => (t.overdracht?.belemmeringen || []).map(s => t.titel + ': ' + s));
    return '<section class="ds-ondernemen"><h3>Getoonde overdrachten</h3>' + (problemen.length ? lijst(problemen) :
      '<p>Bij de getoonde overdrachten zijn geen toegangs- of bronproblemen gevonden. Controleer ook de overige verantwoordelijkheden.</p>') +
      '<h3>Overige verantwoordelijkheden</h3>' + lijst(d.andere.map(a => a.soort + ': ' + (a.aantal === null ? 'onbekend' : a.aantal) + '. ' + a.reden)) +
      '<h3>Wat nog controle vraagt</h3>' + lijst(d.onbekend) + '</section>';
  }
  window.RTGWorkOverdrachtUI = { teken, aandacht };
})();
