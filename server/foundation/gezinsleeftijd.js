/* Gezinsleeftijd en bescherming uit de geboortedatum. De leeftijdspas
   wordt actueel berekend; oude profielen zonder datum blijven onbevestigd. */
'use strict';
const { datum: klokDatum } = require('../lib/klok');
const { zelfstandig } = require('../lib/leeftijd');
module.exports = ({  }) => {
// vijf leeftijdsgroepen, zodat de hele onder- en middenlaag zich thuis voelt in
// de app: van de allerkleinsten tot de volwassenen. De groep stuurt welke tips
// en tegels iemand ziet, en of iemand mag solliciteren op vacatures (vanaf 16).
const GROEPEN = ['mini', 'kind', 'tiener', 'jong', 'volw'];
const GROEP_INFO = {
  mini:   { naam: 'Allerkleinsten', bereik: '0 t/m 4 jaar',   emoji: 'rtf-kind', vanaf: 0 },
  kind:   { naam: 'Kind',           bereik: '5 t/m 11 jaar',  emoji: 'diploma', vanaf: 5 },
  tiener: { naam: 'Tiener',         bereik: '12 t/m 15 jaar', emoji: 'sport', vanaf: 12 },
  jong:   { naam: 'Jongvolwassen',  bereik: '16 t/m 21 jaar',  emoji: 'vluchten', vanaf: 16 },
  volw:   { naam: 'Volwassen',      bereik: 'volwassen',      emoji: 'entourage', vanaf: 22 }
};
/* De geboortedatum is de bron van de leeftijdspas. Een eenmaal gekozen
   groep mag niet jarenlang blijven hangen: op een verjaardag rekent iedere
   sessie de groep opnieuw uit (groepVan). Voor oude profielen zonder geboortedatum
   blijft p.groep bestaan, maar zo'n profiel krijgt geen bevestigde leeftijdspas. */
function geboorteInfo(v, vandaag = klokDatum()) {
  const tekst = String(v || '').slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tekst);
  if (!m) return null;
  const jaar = Number(m[1]), maand = Number(m[2]), dag = Number(m[3]);
  const datum = new Date(Date.UTC(jaar, maand - 1, dag));
  if (datum.getUTCFullYear() !== jaar || datum.getUTCMonth() !== maand - 1 || datum.getUTCDate() !== dag) return null;
  const n = require('../kern/tijdzone').huis(vandaag);
  let leeftijd = n.jaar - jaar;
  if (n.maand < maand || (n.maand === maand && n.dagVanMaand < dag)) leeftijd -= 1;
  if (leeftijd < 0 || leeftijd > 120) return null;
  return { datum: tekst, leeftijd };
}
function groepVanLeeftijd(leeftijd) {
  if (leeftijd < 5) return 'mini';
  if (leeftijd < 12) return 'kind';
  if (leeftijd < 16) return 'tiener';
  if (leeftijd < 22) return 'jong';
  return 'volw';
}
/* LEZEN REKENT, SCHRIJVEN LEGT VAST. Elke lezer zette de groep op het profiel. Op de
   dag dat een kind een groep opschuift veranderde zo elke blik op het gezin een
   gegeven dat niemand bewaarde, en in productie weigert de opslag dan het antwoord:
   de rest van het gezin kwam er die dag niet in. Wie iets wil weten vraagt groepVan;
   actualiseerGroep is voor de route die het profiel toch al bewaart. */
function groepVan(p) {
  const info = p ? geboorteInfo(p.geboren) : null;
  return info ? groepVanLeeftijd(info.leeftijd) : schoonGroep(p && p.groep);
}
function actualiseerGroep(p) { const groep = groepVan(p); if (groep) p.groep = groep; }
const magSolliciteren = groep => groep === 'jong' || groep === 'volw';
const groepLeeftijd = groep => (GROEP_INFO[groep] || {}).vanaf; // ondergrens voor de vacature-filter
/* Beschermd profiel (15 jaar of jonger, of rol kind): de open vriendenlaag is
   voor hen gesloten. Ze zijn onvindbaar en onbenaderbaar; alleen een ouder of
   verzorger voegt contacten voor hen toe. Chatten en bellen binnen het gezin
   blijft altijd werken (dat is de aparte gezinslaag). We kennen alleen de
   leeftijdsgroep, niet de exacte leeftijd, dus de hele tienergroep (12 t/m 15)
   valt eronder: liever een 15-jarige te streng dan een 12-jarige te los. */
const isBeschermd = p => !!p && !zelfstandig(p) && (p.rol === 'kind' || ['mini', 'kind', 'tiener'].includes(groepVan(p)));
function schoonGroep(v) { return GROEPEN.includes(v) ? v : null; }
  return { GROEPEN, GROEP_INFO, geboorteInfo, groepVanLeeftijd, groepVan, actualiseerGroep, magSolliciteren, groepLeeftijd, isBeschermd, schoonGroep };
};
