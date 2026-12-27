/* WAT U OP EEN KAART TYPTE OF KOOS, EN WAT DAARVAN BLIJFT STAAN.

   De balie ververst vaker dan u klikt: na een besluit op een andere kaart, als een
   afdeling klaar is, als het model een tekst neerlegt. Uw werk staat daarom niet alleen
   in het veld maar ook in WERK, met de versie waar het bij hoort. Komt er een nieuwe
   versie, dan staat hier wat er blijft staan (uwWerkBlijft) en wat de kaart daarover
   zegt (keuzeZin).

   Hoe een kaart eruitziet staat in ./leverancier-marketing-balie.js, wat er met uw werk
   gebeurt als u besluit in ./leverancier-marketing-besluit.js. */
const WERK = new Map(); // id -> wat u typte of koos, met de versie waar het bij hoort

/* DE VELDEN BUITEN DE KAARTEN BLIJVEN OPEN TERWIJL ER IETS ONDERWEG IS. Wat u dan typt, hoort
   bij het volgende stuk. Het antwoord komt daarom alleen in een veld waar nog precies staat wat
   er verstuurd is: het wordt leeg, of krijgt wat de server nu heeft. `true`: dat gold voor elk. */
function verstuurd(...velden) {
  const toen = velden.map((s) => $(s).value);
  return (nu = {}) => velden.filter((s, i) => {
    if ($(s).value !== toen[i]) return true;
    $(s).value = nu[s] || '';
    return false;
  }).length === 0;
}

const werkVan = (v) => { const w = WERK.get(v.id); return w && w.versie === versieVan(v) ? w : {}; };
const tekstVan = (v) => (werkVan(v).concept === undefined ? v.concept : werkVan(v).concept);
const beeldVan = (v) => (werkVan(v).beeld === undefined ? (v.beeld ? v.beeld.src : '') : werkVan(v).beeld);
const beeldAnders = (v) => beeldVan(v) !== (v.beeld ? v.beeld.src : '');
const anders = (v) => tekstVan(v) !== v.concept || beeldAnders(v);
/* Wat u typte bij een tekst die er niet meer is, omdat een ander er intussen aan zat. */
const restVan = (v) => { const w = WERK.get(v.id), t = !w ? '' : v.status === 'wacht' && w.versie === versieVan(v) ? w.oud : w.concept || w.oud; return t && t !== v.concept ? t : ''; };
/* Een moment in uw eigen tijd. Is het intussen voorbij, dan staat het er nog en gaat het zo
   mee: de server weigert het, en u kiest zelf een ander of maakt het veld leeg. Vulden wij dan
   zelf niets in, dan werd wat voor later was stil "meteen". */
const plaatselijk = (iso) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
/* De server noemt een moment in de tijd van de zaak. Staat uw toestel in een andere tijdzone, dan
   komt uw eigen tijd erbij: anders leest u een andere tijd dan u koos, zonder uitleg. */
function metUwTijd(zin, iso) {
  if (!iso || isNaN(new Date(iso))) return zin;
  const [dag, tijd] = plaatselijk(iso).split('T'), hier = dag.split('-').reverse().map(Number).join('-') + ' om ' + tijd + ' uur';
  return zin.includes(hier) ? zin : zin.replace(/\d+-\d+-\d{4} om \d\d:\d\d uur/, '$& (tijd van uw zaak; op uw toestel ' + hier + ')');
}
/* Het moment dat u koos. Leeg maken geldt voor het moment dat er toen stond (`van`): koos een
   ander intussen een nieuw moment, dan ziet u dat eerst. */
const gekozenMoment = (v) => { const w = werkVan(v); return w.moment === '' && v.moment && v.moment !== w.van ? undefined : w.moment; };
const veldMoment = (v) => (gekozenMoment(v) !== undefined ? gekozenMoment(v) : v.moment ? plaatselijk(v.moment) : '');
const momentVan = (v) => { const m = gekozenMoment(v), d = new Date(m); return m === undefined ? v.moment || null : !m ? null : isNaN(d) ? m : d.toISOString(); };
/* De server rekent een moment van minder dan een minuut geleden nog als nu. */
const momentVoorbij = (v) => Date.parse(momentVan(v)) < Date.now() - 60000;

/* U typt of kiest iets in een veld van een kaart. */
function onthoudWerk(v, veld, waarde) {
  const w = werkVan(v);
  WERK.set(v.id, { ...w, oud: restVan(v), versie: versieVan(v), [veld]: waarde,
    van: veld === 'moment' ? v.moment : w.van, bleef: (w.bleef || []).filter((k) => k !== veld) });
}
/* Het momentveld zoals het nu op de kaart staat. Half ingevuld telt niet: dat leest de browser
   als leeg, en leeg is meteen. Wist u het stukje voor stukje, dan meldt de browser het laatste
   stukje niet als wijziging; daarom kijken wij ook na een toets en vlak voor een besluit. */
function leesMoment(blok) {
  const k = blok.querySelector('.moment'), v = BALIE.get(blok.dataset.voorstel);
  if (k && v && !k.validity.badInput && k.value !== veldMoment(v)) onthoudWerk(v, 'moment', k.value);
}
/* De kaart telt mee terwijl u typt of kiest. */
function bijhouden(ev) {
  const veld = ['concept', 'moment', 'beeld'].find((n) => ev.target.classList.contains(n)), blok = ev.target.closest('[data-voorstel]');
  const v = veld && blok && BALIE.get(blok.dataset.voorstel);
  if (!v) return;
  if (veld === 'moment') leesMoment(blok); else onthoudWerk(v, veld, ev.target.value);
  blok.querySelector('.teller').textContent = teller(v);
  const zin = blok.querySelector('.keuzezin');
  if (zin) zin.textContent = keuzeZin(v);
  if (veld === 'beeld') blok.querySelector('.ds-veldbeeld').outerHTML = voorbeeld(ev.target.value);
}

/* Er is een nieuwe versie van een kaart waarop u bezig was. Herschreef het MODEL hem, dan gaat
   wat u typte of koos voor: het blijft in het veld staan, en de tekst van het model staat
   eronder. Paste een MENS hem aan, dan hoort wat u typte bij de oude tekst (restVan). Uw
   moment en uw beeld horen bij geen tekst: die blijven staan. Vielen ze stil weg, dan stond
   wat voor later was meteen op De Salon. */
function uwWerkBlijft(v) {
  const w = WERK.get(v.id), n = versieVan(v);
  if (!w || v.status !== 'wacht' || w.versie === n) return;
  if (w.versie === n - 1 && v.aangepast && v.aangepast.door === 'lokaal model') {
    WERK.set(v.id, { ...w, versie: n, naast: w.concept !== undefined });
    return;
  }
  const bleef = ['moment', 'beeld'].filter((k) => w[k] !== undefined);
  WERK.set(v.id, { versie: n, oud: w.concept || w.oud, van: w.van, bleef, ...Object.fromEntries(bleef.map((k) => [k, w[k]])) });
}
/* Wat u over het moment en het beeld moet weten voordat u goedkeurt; het staat onder die velden. */
function keuzeZin(v) {
  const w = werkVan(v), anderMoment = w.moment !== undefined && gekozenMoment(v) === undefined;
  const bleef = (w.bleef || []).filter((k) => k !== 'moment' || !anderMoment);
  return [
    bleef.length && 'Uw keuze voor ' + rij(bleef.map((k) => 'het ' + k)) + ' is blijven staan bij de nieuwe tekst.',
    bleef.includes('moment') && !w.moment && 'Het moment is leeg: goedkeuren plaatst meteen.',
    anderMoment && 'Intussen is er een ander moment gekozen; dat staat nu in het veld.',
    momentVoorbij(v) && 'Dit moment is al voorbij. Kies een later moment, of maak het veld leeg om meteen te plaatsen.',
    bleef.includes('beeld') && w.beeld && BEELDEN && !BEELDEN.some((b) => b.src === w.beeld) && 'Dat beeld mag niet meer; kies een ander.'
  ].filter(Boolean).join(' ');
}

/* Zolang een besluit loopt ligt de kaart stil, ook de velden: wat u dan nog zou typen, hoort
   bij een tekst die net wordt bewaard en zou verdwijnen. Ververst de lijst intussen, dan blijft
   die kaart stil (tekenBalie in ./leverancier-marketing-besluit.js). */
const BEZIG = new Set(), blokVan = (id) => document.querySelector('#balie [data-voorstel="' + id + '"]');
function bezig(id, ja) {
  const blok = blokVan(id);
  if (!blok) return;
  blok.setAttribute('aria-busy', ja ? 'true' : 'false');
  blok.querySelectorAll('button, textarea, select, input').forEach((k) => { k.disabled = ja; });
}
/* De lijst kan verversen terwijl u op een kaart typt: het model legt zijn teksten een voor
   een neer, en een afdeling die klaar is haalt de lijst op. Uw cursor blijft dan staan. */
function waarUTypt() {
  const hier = document.activeElement, blok = hier && hier.closest('#balie [data-voorstel]');
  const veld = blok && ['concept', 'moment', 'beeld'].find((n) => hier.classList.contains(n));
  const van = veld === 'concept' && [hier.selectionStart, hier.selectionEnd];
  return () => {
    const nu = veld && blokVan(blok.dataset.voorstel), k = nu && nu.querySelector('.' + veld);
    if (!k) return;
    k.focus({ preventScroll: true });
    if (van) k.setSelectionRange(...van);
  };
}
