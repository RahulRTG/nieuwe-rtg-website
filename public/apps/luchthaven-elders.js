/* RTG Airport, de verkoop: aansluitingen tussen twee andere plaatsen (een
   vlucht, trein, bus of boot) en de afspraken bij een plaats: wie vliegt, met
   wie er een overstapafspraak is, en wat een reiziger terugkrijgt. Zonder die
   afspraken noemt RTG een overstap zelfstandig en geld terug onbekend. */
(function (w) {
  'use strict';
  w.RTGLuchtElders = function (L, klaar) {
    var $ = w.RTGWerk.$;
    var tekst = function (id, voorbeeld, max) { return '<input class="ds-invoer" id="' + id + '" maxlength="' + (max || 60) + '" placeholder="' + (voorbeeld || '') + '">'; };
    var getal = function (id, max) { return '<input class="ds-invoer" id="' + id + '" type="number" min="0" max="' + max + '">'; };
    function afspraken(p) {
      return L.veld('Airline of vervoerder', tekst(p + 'Airline')) + L.veld('Overstapafspraak met anderen (naam)', tekst(p + 'Samen')) +
        L.veld('Kortste overstap in minuten', getal(p + 'Min', 600)) + L.veld('Terug bij annuleren in procent (leeg is onbekend)', getal(p + 'Terug', 100)) +
        L.veld('Eigen munt (mag leeg)', tekst(p + 'Munt', 'GBP')) + L.veld('Prijs in die munt', tekst(p + 'Bedrag', '42.00'));
    }
    /* Een leeg veld gaat ook mee: wat er stond, vervalt dan. */
    function lees(p) {
      var v = function (n) { return $('#' + p + n).value.trim(); }, terug = v('Terug');
      return { airline: v('Airline'), samen: v('Samen'), minOverstap: Number(v('Min') || 0), terugDeel: terug === '' ? null : Number(terug),
        valuta: v('Munt') || v('Bedrag') ? { code: v('Munt').toUpperCase(), bedrag: v('Bedrag') } : null };
    }
    /* Het formulier begint met wat er al is afgesproken. */
    function vul(p, o) {
      var zet = function (n, x) { $('#' + p + n).value = x == null ? '' : x; }, munt = o.valuta || {};
      zet('Airline', o.airline); zet('Samen', o.samen); zet('Min', o.minOverstap || null); zet('Terug', o.terugDeel); zet('Munt', munt.code); zet('Bedrag', munt.bedrag);
    }
    function kant(p, kop) {
      return L.veld(kop + ': stad', tekst(p + 'Stad')) + L.veld(kop + ': luchthaven of station', tekst(p + 'Naam')) + L.veld(kop + ': breedte, lengte', tekst(p + 'Punt', '41.24, -8.68')) + L.veld(kop + ': tijdzone (leeg is Nederlandse tijd)', tekst(p + 'Zone', 'Europe/Lisbon'));
    }
    function html() {
      return L.uitleg('Een aansluiting raakt deze luchthaven niet. Hij staat niet op het bord, en de reiziger checkt bij de vervoerder in.', 'Nieuwe aansluiting', '<div class="ds-veldgroep">' +
        L.veld('Soort', '<select class="ds-invoer" id="elWijze"><option value="vlucht">Vlucht</option><option value="trein">Trein</option><option value="bus">Bus</option><option value="boot">Boot</option></select>') +
        L.veld('Nummer (hoogstens 8 tekens)', tekst('elNummer', '', 8)) + L.veld('Dag', '<input class="ds-invoer" id="elDag" type="date">') + L.veld('Vertrektijd ter plaatse', '<input class="ds-invoer" id="elTijd" type="time">') + L.veld('Reisduur in minuten', getal('elDuur', 1440)) +
        kant('elV', 'Van') + kant('elN', 'Naar') + L.veld('Aantal stoelen', getal('elStoelen', 900)) + L.veld('Prijs per stoel in euro', tekst('elPrijs', '49,00')) +
        afspraken('el') + '</div>' +
        '<button class="ds-knop ds-knop--primair ds-taak__actie" type="button" id="elMaak">Voeg de aansluiting toe</button>');
    }
    function plek(p) { var x = L.punt($('#' + p + 'Punt').value); return { plaats: $('#' + p + 'Stad').value.trim(), label: $('#' + p + 'Naam').value.trim(), lat: x ? x[0] : null, lng: x ? x[1] : null, zone: $('#' + p + 'Zone').value.trim() || undefined }; }
    function koppel() {
      $('#elMaak').addEventListener('click', function () {
        var prijs = $('#elPrijs').value.trim().replace(',', '.');
        if (!/^\d+(\.\d{1,2})?$/.test(prijs)) return L.meld('Vul een prijs in, bijvoorbeeld 49,00.');
        L.stap(L.api('/api/lucht/elders/maak', Object.assign(lees('el'), { wijze: $('#elWijze').value, nummer: $('#elNummer').value, datum: $('#elDag').value, tijd: $('#elTijd').value, bestemming: $('#elNStad').value.trim(),
          vertrek: plek('elV'), aankomst: Object.assign(plek('elN'), { minuten: Number($('#elDuur').value) }), stoelen: Number($('#elStoelen').value), prijs: Math.round(Number(prijs) * 100) })).then(function () { L.meld('De aansluiting staat in de verkoop.'); klaar(); }));
      });
    }
    return { html: html, koppel: koppel, afspraken: afspraken, lees: lees, vul: vul };
  };
}(window));
