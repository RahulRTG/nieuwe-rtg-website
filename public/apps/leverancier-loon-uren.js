/* Uren nakijken: de kaart van de manager. Hoort bij leverancier-loon.js, dat de gegevens
   ophaalt en de klik doorgeeft. Een knop draagt de eindtijd die er stond (`data-gezien`);
   de server weigert als de medewerker hem intussen aanpaste (routes/staff/klok-herstel.js). */
(function(){
  'use strict';
  function kaart(uren, weg, open, { T, esc, op, lokaal }){
    const wacht = [], openstaand = [], nee = [];
    for (const r of uren.concat(weg)){
      const naam = r.name + (weg.includes(r) ? ' (' + T('hl.weg', 'uit dienst') + ')' : ''), ander = !!r.doorAnder;
      (r.teKeuren || []).forEach(e => wacht.push({ ...e, naam, ander }));
      (r.afgewezen || []).forEach(e => nee.push({ ...e, naam, ander }));
      if (r.openDienst) openstaand.push({ ...r.openDienst, staffId: r.id, naam, ander });
    }
    const ANDER = '<span class="sub">' + T('hl.ander', 'Een andere manager kijkt uw uren na.') + '</span>';
    const reden = '<label>' + T('hl.reden', 'Waarom? De medewerker leest dit.') + '<input class="st-in" id="hlReden" maxlength="200"></label>';
    const rijen = wacht.map(e =>
      '<div class="st-row"><span>' + esc(e.naam) + '<span class="sub">' + op(e.in) + ' ' + T('hl.tot', 'tot') + ' ' + op(e.out) + '</span></span>' +
      (e.ander ? ANDER : '<span class="acts"><button class="obtn primary" data-hlgoed="' + esc(e.id) + '" data-gezien="' + esc(e.out) + '">' + T('hl.goed', 'Klopt') + '</button>' +
      '<button class="obtn" data-hlopen="' + esc(e.id) + '">' + T('hl.anders', 'Klopt niet') + '</button></span>') + '</div>' +
      (open === e.id ? '<div class="st-form"><label>' + T('hl.eind', 'Andere eindtijd') + '<input class="st-in" type="datetime-local" id="hlUit" value="' + lokaal(e.out) + '"></label>' +
        reden + '<button class="obtn primary" data-hlanders="' + esc(e.id) + '" data-gezien="' + esc(e.out) + '">' + T('hl.pasaan', 'Met deze eindtijd goedkeuren') + '</button>' +
        '<button class="obtn" data-hlnee="' + esc(e.id) + '" data-gezien="' + esc(e.out) + '">' + T('hl.afwijs', 'Afwijzen') + '</button></div>' : '')).join('');
    // afgekeurd en nog geen nieuwe eindtijd: telt niet mee voor het loon tot de medewerker of de manager er een geeft
    const af = nee.map(e =>
      '<div class="st-row"><span>' + esc(e.naam) + '<span class="sub">' + op(e.in) + ' ' + T('hl.tot', 'tot') + ' ' + op(e.out) + ' · ' + T('hl.afgekeurd', 'afgekeurd') + (e.reden ? ': ' + esc(e.reden) : '') + '</span></span>' +
      (e.ander ? ANDER : '<button class="obtn" data-hlopen="' + esc(e.id) + '">' + T('hl.stelvast', 'Eindtijd vaststellen') + '</button>') + '</div>' +
      (open === e.id ? '<div class="st-form"><label>' + T('hl.eindtijd', 'Eindtijd') + '<input class="st-in" type="datetime-local" id="hlUit" value="' + lokaal(e.out) + '"></label>' +
        reden + '<button class="obtn primary" data-hlanders="' + esc(e.id) + '" data-gezien="' + esc(e.out) + '">' + T('hl.pasaan', 'Met deze eindtijd goedkeuren') + '</button></div>' : '')).join('');
    const los = openstaand.map(e =>
      '<div class="st-row"><span>' + esc(e.naam) + '<span class="sub">' + T('hl.sinds', 'ingeklokt sinds') + ' ' + op(e.in) + '</span></span>' +
      (e.ander ? ANDER : '<button class="obtn" data-hlopen="' + esc(e.id) + '">' + T('hl.sluit', 'Dienst afsluiten') + '</button>') + '</div>' +
      (open === e.id ? '<div class="st-form"><label>' + T('hl.eindtijd', 'Eindtijd') + '<input class="st-in" type="datetime-local" id="hlUit" value="' + lokaal(new Date()) + '"></label>' +
        '<button class="obtn primary" data-hlsluit="' + esc(e.id) + '" data-wie="' + e.staffId + '">' + T('hl.legvast', 'Leg vast') + '</button></div>' : '')).join('');
    return '<div class="tkc" id="hrUren"><h3>' + T('hl.kop', 'Uren nakijken') + (wacht.length ? ' (' + wacht.length + ')' : '') + '</h3>' +
      '<div class="tkc-who">' + T('hl.uitleg', 'Wie vergat uit te klokken, geeft zelf een eindtijd door. Uren tellen pas mee voor het loon als u ze hebt nagekeken.') + '</div>' +
      (rijen || '<div class="tkc-who">' + T('hl.leeg', 'Er wacht niets op u.') + '</div>') + af + los +
      (open === 'bij' ? '<div class="st-form h-mt50"><label>' + T('hl.wie', 'Medewerker') + '<select class="st-in" id="hlWie">' +
          uren.filter(r => !r.doorAnder).map(r => '<option value="' + r.id + '">' + esc(r.name) + '</option>').join('') + '</select></label>' +
          '<label>' + T('hl.begin', 'Begin') + '<input class="st-in" type="datetime-local" id="hlIn"></label>' +
          '<label>' + T('hl.eindtijd', 'Eindtijd') + '<input class="st-in" type="datetime-local" id="hlUit"></label>' +
          '<button class="obtn primary" id="hlBijZet">' + T('hl.legvast', 'Leg vast') + '</button></div>'
        : '<button class="obtn ghost h-mt50" data-hlopen="bij">' + T('hl.bij', 'Vergeten dienst toevoegen') + '</button>') + '</div>';
  }

  window.RTGLoonUren = { kaart };
})();
