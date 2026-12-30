/* School: "wat als" voor directie en bestuur, de rekenregels.

   Alles komt uit wat de school zelf heeft ingevuld: klassen, roosters, vaste
   docenten, plaatsen en budgetten. Drie afspraken:

   1. GEEN EIGEN NORM. Hoe groot een klas mag zijn en hoeveel lesuren een docent
      geeft, vult de school in. Zonder dat getal komt er geen antwoord op die vraag.
   2. WAT ONTBREEKT STAAT ERBIJ. Een klas zonder rooster telt niet stil mee als
      nul lesuren; de uitkomst noemt haar.
   3. HET IS REKENWERK EN GEEN VOORSPELLING. Er wordt niets bewaard en niets
      gewijzigd. Het besluit blijft bij mensen. */
'use strict';

const minuut = (t) => { const m = /^(\d{1,2})[:.](\d{2})$/.exec(String(t || '').trim()); return m && m[1] < 24 && m[2] < 60 ? m[1] * 60 + Number(m[2]) : null; };
const les = (klas, r) => {
  const van = minuut(r.van), tot = minuut(r.tot);
  return van === null || tot === null || tot <= van ? null
    : { klas: klas.naam, klasCode: klas.code, dag: r.dag, van, tot, tijd: r.van + ' - ' + r.tot, vak: r.vak || null, lokaal: r.lokaal || null };
};
const lessenVan = (klassen) => klassen.flatMap(k => (k.rooster || []).map(r => les(k, r)).filter(Boolean));
const raakt = (a, b) => a.dag === b.dag && a.van < b.tot && b.van < a.tot;
const uren = (lessen) => Math.round(lessen.reduce((n, l) => n + l.tot - l.van, 0) / 6) / 10;
const lokaalNaam = (t) => String(t || '').trim().toLowerCase();
const teamVan = (k) => (k.leraren || (k.leraarId ? [{ id: k.leraarId, naam: k.leraar }] : [])).map(x => x.id);
const toon = (l) => ({ klas: l.klas, dag: l.dag, tijd: l.tijd, vak: l.vak, lokaal: l.lokaal });

/* Klassen zonder bruikbaar rooster: daarover valt niet te rekenen. */
const zonderRooster = (klassen) => klassen.filter(k => !lessenVan([k]).length).map(k => k.naam);

/* Meer of minder leerlingen. Elke klas schaalt gelijk mee; of dat zo loopt weet
   niemand, dus het antwoord zegt dat erbij. */
function leerlingen(klassen, { procent, maxPerKlas, urenPerDocent }) {
  const rijen = klassen.map(k => { const nu = (k.leerlingen || []).length; return { klas: k.naam, nu, dan: Math.max(0, Math.round(nu * (1 + procent / 100))) }; });
  const nu = rijen.reduce((n, r) => n + r.nu, 0), dan = Math.max(0, Math.round(nu * (1 + procent / 100)));
  const uit = { leerlingen: { nu, dan }, klassen: rijen, teVol: null, klassenNodig: null, extraLesuren: null, extraDocenten: null };
  if (!maxPerKlas) return uit;
  for (const r of rijen) r.teVol = r.dan > maxPerKlas;
  uit.teVol = rijen.filter(r => r.teVol).length;
  uit.klassenNodig = Math.ceil(dan / maxPerKlas);
  uit.extraKlassen = Math.max(0, uit.klassenNodig - klassen.length);
  const met = klassen.filter(k => lessenVan([k]).length);
  if (met.length) {
    uit.lesurenPerKlas = Math.round(uren(lessenVan(met)) / met.length * 10) / 10;
    uit.extraLesuren = Math.round(uit.extraKlassen * uit.lesurenPerKlas * 10) / 10;
    if (urenPerDocent) uit.extraDocenten = Math.ceil(uit.extraLesuren / urenPerDocent * 10) / 10;
  }
  return uit;
}

/* Docenten vallen uit. Het rooster zegt niet welke docent welke les geeft, dus
   een klas met een ander vast teamlid telt als "deels" en niet als zonder docent.
   Wie op dat uur zelf geen klas heeft, KAN misschien; of iemand bevoegd en
   beschikbaar is, weet dit rooster niet. */
function uitval(klassen, docenten, weg) {
  const over = docenten.filter(d => !weg.includes(d.id));
  const lessenBij = new Map(over.map(d => [d.id, lessenVan(klassen.filter(k => teamVan(k).includes(d.id)))]));
  const zonder = [], deels = [];
  for (const k of klassen) {
    const team = teamVan(k);
    if (!team.some(id => weg.includes(id))) continue;
    (team.some(id => over.some(d => d.id === id)) ? deels : zonder).push(k);
  }
  const vrijBij = (l) => over.filter(d => !lessenBij.get(d.id).some(x => raakt(x, l)));
  const rijen = lessenVan(zonder).map(l => ({ l, vrij: vrijBij(l) }));
  /* Twee lessen op hetzelfde uur kunnen niet allebei naar dezelfde collega: de
     les met de minste keus gaat voor. Dat is een eerste verdeling, geen rooster. */
  const ingezet = [], opvang = new Map();
  for (const r of rijen.slice().sort((a, b) => a.vrij.length - b.vrij.length)) {
    const d = r.vrij.find(x => !ingezet.some(i => i.id === x.id && raakt(i.l, r.l)));
    if (d) ingezet.push({ id: d.id, l: r.l });
    opvang.set(r, !!d);
  }
  const lessen = rijen.map(r => Object.assign(toon(r.l), { vrij: r.vrij.map(d => d.naam), opTeVangen: opvang.get(r) }));
  return { zonderDocent: zonder.map(k => k.naam), deels: deels.map(k => k.naam),
    lesuren: uren(lessenVan(zonder)), lessen, nietOpTeVangen: lessen.filter(l => !l.opTeVangen).length };
}

const lokalenVan = (klassen) => [...new Map(lessenVan(klassen).filter(l => l.lokaal).map(l => [lokaalNaam(l.lokaal), l.lokaal.trim()])).values()]
  .sort((a, b) => a.localeCompare(b, 'nl', { numeric: true }));

/* Een of meer lokalen dicht. We zoeken per les een ander lokaal dat uit de
   roosters bekend en op dat uur leeg is, en vergeven het maar een keer. */
function lokaalDicht(klassen, dicht) {
  const toe = dicht.map(lokaalNaam), alle = lessenVan(klassen);
  const open = lokalenVan(klassen).filter(n => !toe.includes(lokaalNaam(n)));
  const bezet = alle.filter(l => l.lokaal && !toe.includes(lokaalNaam(l.lokaal))).map(l => Object.assign({}, l));
  const lessen = alle.filter(l => toe.includes(lokaalNaam(l.lokaal))).map(l => {
    const naar = open.find(n => !bezet.some(b => lokaalNaam(b.lokaal) === lokaalNaam(n) && raakt(b, l))) || null;
    if (naar) bezet.push(Object.assign({}, l, { lokaal: naar }));
    return Object.assign(toon(l), { naar });
  });
  return { lessen, verplaatsbaar: lessen.filter(l => l.naar).length, zonderPlek: lessen.filter(l => !l.naar).length,
    zonderLokaal: alle.filter(l => !l.lokaal).length };
}

function budget(budgetten, procent) {
  const rijen = budgetten.map(b => { const dan = Math.max(0, Math.round(b.centen * (1 + procent / 100)));
    return { naam: b.naam, nu: b.centen, dan, besteed: b.besteed || 0, over: dan - (b.besteed || 0) }; });
  const som = (veld) => rijen.reduce((n, r) => n + r[veld], 0);
  return { budgetten: rijen, totaal: { nu: som('nu'), dan: som('dan'), besteed: som('besteed') }, tekort: rijen.filter(r => r.over < 0).length };
}

module.exports = { leerlingen, uitval, lokaalDicht, budget, lokalenVan, zonderRooster, lessenVan };
