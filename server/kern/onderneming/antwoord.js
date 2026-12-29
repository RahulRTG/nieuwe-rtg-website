/* RAHUL OVER UW ONDERNEMING: een vraag naar de stand, beantwoord uit het dagbeeld.

   Dezelfde cijfers als de widget en het scherm Onderneming, want hij krijgt hetzelfde
   dagbeeld en telt zelf niets. Werkt zonder taalmodel, en gaat er ook voor als er wel een
   aanstaat: een bedrag hoort uit de boeken te komen en niet uit een taalmodel.

   ALLEEN VRAGEN. "Hoe is mijn omzet?" krijgt een antwoord; "maak een factuur" niet, dat
   blijft bij de laag die opdrachten doet. Wat niet gemeten is, noemt hij niet als getal;
   vroeg u er precies naar, dan zegt hij waarom het er niet is.

   Puur: geen opslag, geen sessie. */
'use strict';

const VRAAG = /^(hoe|wat|hoeveel|welke|waarom|heb|hebben|is|zijn|staat|staan|loopt|toon|laat|geef|vertel)\b/i;
const DOEN = /\b(kan|moet|mag|zal|wil) (ik|je|u|we|wij)\b|^(hoe|wat) (maak|stuur|zet|boek|betaal|wijzig|verander|voeg|vul|start|begin|open|verkoop|koop)\b|\b(maak|stuur|bestel|annuleer|verwijder|herinner|betaal|zet|boek)\b/i;
const ZAAK = /\b(mijn|onze|ons|m'n) (eigen )?(onderneming|bedrijf|zaak|restaurant|winkel|hotel|praktijk|salon)\b/i;

const euro = (n) => {
  const [heel, cent] = Math.abs(n).toFixed(Number.isInteger(n) ? 0 : 2).split('.');
  return (n < 0 ? '-' : '') + '€ ' + heel.replace(/\B(?=(\d{3})+$)/g, '.') + (cent ? ',' + cent : '');
};
const pct = (n) => String(Math.abs(n)).replace('.', ',') + '%';
const tel = (n, een, meer) => n + ' ' + (n === 1 ? een : meer);
const cijfer = (b, id) => (b.cijfers || []).find(c => c.id === id && c.gemeten);

function omzet(b) {
  const c = cijfer(b, 'omzet');
  if (!c) return null;
  const v = c.vorige;
  return 'Uw omzet deze maand is ' + euro(c.waarde) + (!v ? '.' : v.procent === null
    ? '. In dezelfde dagen van vorige maand was dat ' + euro(v.waarde) + '.'
    : v.procent === 0 ? ', gelijk aan dezelfde dagen van vorige maand.'
      : ', ' + pct(v.procent) + (v.procent > 0 ? ' hoger' : ' lager') + ' dan in dezelfde dagen van vorige maand (' + euro(v.waarde) + ').') +
    (c.let ? ' ' + c.let : '');
}

function facturen(b, precies) {
  const d = b.debiteuren;
  if (!d) return null;
  if (!d.aantal) return precies ? 'Er staan geen facturen open.' : null;
  const laat = precies ? d.posten.filter(p => p.dagenOver > 0).slice(0, 3) : [];
  return 'Er ' + (d.aantal === 1 ? 'staat ' : 'staan ') + tel(d.aantal, 'factuur', 'facturen') + ' open, samen ' + euro(d.bedrag) +
    (d.vervallenAantal ? '; ' + d.vervallenAantal + (d.vervallenAantal === 1 ? ' is' : ' zijn') + ' te laat, samen ' + euro(d.vervallenBedrag) : '; niets is te laat') + '.' +
    (laat.length ? ' Het langst te laat: ' + laat.map(p => (p.nummer ? p.nummer + ', ' : '') + euro(p.totaal) + ', ' + tel(p.dagenOver, 'dag', 'dagen')).join('; ') + '.' : '');
}

function ploeg(b, precies) {
  const p = b.ploeg;
  if (!p) return precies ? 'Er staat nog niemand in uw team.' : null;
  if (!p.gemeten) return precies ? p.reden : null;
  return 'Vandaag zijn ' + p.ingepland + ' van ' + tel(p.team, 'medewerker', 'medewerkers') + ' ingepland' +
    (p.open === null ? '. Of er iemand is uitgevallen, kan ik nu niet lezen.' : p.open ? '; ' + tel(p.open, 'dienst staat', 'diensten staan') + ' open door afwezigheid.' : '.');
}

function budgetzin(b, precies) {
  const p = b.personeelsbudget;
  if (!p) return null;
  if (!p.gemeten) return precies ? p.reden + (p.budget ? ' Uw personeelsbudget is ' + euro(p.budget) + '.' : '') : null;
  if (!p.budget) return precies ? 'Uw personeelskosten zijn deze maand ' + euro(p.gebruikt) + '. U heeft nog geen personeelsbudget ingesteld; dat kan op het scherm Onderneming. ' + p.grondslag : null;
  return 'Van uw personeelsbudget van ' + euro(p.budget) + ' is ' + euro(p.gebruikt) + ' gebruikt, ' + pct(p.procent) +
    (p.over < 0 ? '. Dat is ' + euro(-p.over) + ' te veel.' : '.') + (precies ? ' ' + p.grondslag : '');
}

function voorraadzin(b, precies) {
  const v = b.voorraad;
  if (!v || !v.delen.some(d => d.laag !== null)) return precies ? 'Van uw zaak is geen voorraad met een bestelpunt bekend.' : null;
  const namen = v.delen.flatMap(d => d.laagRijen || []).slice(0, 3).map(r => r.naam);
  if (!v.laag) return precies ? 'Uw voorraad is op peil.' : null;
  return tel(v.laag, 'product zit', 'producten zitten') + ' onder het bestelpunt' + (namen.length ? ', waaronder ' + namen.join(', ') : '') + '.';
}

const DELEN = [
  { id: 'omzet', past: /\bomzet\b/i, zeg: omzet },
  { id: 'facturen', past: /\b(openstaande|verlopen|onbetaalde|te late) facturen\b|\bdebiteuren\b/i, zeg: facturen },
  { id: 'budget', past: /\b(personeelsbudget|personeelskosten|loonkosten)\b/i, zeg: budgetzin },
  { id: 'ploeg', past: /\bbezetting\b|\bpersoneel\b.*\b(ingepland|vandaag)\b|\bopen diensten\b/i, zeg: ploeg },
  { id: 'voorraad', past: /\b(mijn|onze|lage) voorraad\b|\bvoorraad\b.*\b(laag|op peil)\b/i, zeg: voorraadzin }
];

/* Waar de vraag over gaat: 'alles', een lijst onderwerpen, of null als het geen vraag
   naar de stand van de onderneming is. */
function onderwerpVan(vraag) {
  const q = String(vraag || '').trim().replace(/^rahul[, ]+/i, '');
  if (!VRAAG.test(q) || DOEN.test(q)) return null;
  const delen = DELEN.filter(d => d.past.test(q));
  if (delen.length) return { delen, zaak: ZAAK.test(q) };
  return ZAAK.test(q) && /\b(hoe|stand|overzicht|cijfers)\b/i.test(q) ? { delen: null, zaak: true } : null;
}

/* `haalBeeld()` geeft het dagbeeld, of null als er geen onderneming is. Wordt pas gevraagd
   als de vraag erover gaat. Geen onderneming en ook niet met zoveel woorden naar "mijn
   bedrijf" gevraagd: null, dan is de vraag voor iemand anders. */
function ondernemingAntwoord(vraag, haalBeeld) {
  const o = onderwerpVan(vraag);
  if (!o) return null;
  const b = haalBeeld();
  if (!b) return o.zaak ? 'Er staat nog geen onderneming op uw naam. Op het scherm Onderneming kunt u er een beginnen.' : null;
  const los = (b.cijfers || []).find(c => c.id === 'nog-geen-zaak');
  if (los) return b.naam + ': ' + los.reden;
  const zinnen = (o.delen || DELEN).map(d => d.zeg(b, !!o.delen)).filter(Boolean);
  return zinnen.length ? b.naam + '. ' + zinnen.join(' ') : null;
}

/* Voor een lid: alleen de eigen onderneming, en de eerste als er meer zijn, net als in de
   widget. */
const vanLid = ({ ondernemingVanEigenaar, ondernemingDagbeeld }) => (key, vraag) => ondernemingAntwoord(vraag, () => {
  const o = ondernemingVanEigenaar(key)[0];
  return o ? ondernemingDagbeeld(o) : null;
});

module.exports = { ondernemingAntwoord, onderwerpVan, vanLid };
