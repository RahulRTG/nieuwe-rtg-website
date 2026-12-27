/* DE BALIE OP HET SCHERM (server/kern/marketing/balie.js en balie-besluit.js).

   U KEURT GOED WAT U ZIET. Daarom:
   - gaat bij elk besluit de versie mee die hier stond. Is er intussen een andere tekst,
     dan gebeurt er niets en ziet u die eerst;
   - wordt wat u typte eerst bewaard. Geeft de server een andere tekst terug (hij rekent
     een factuurtotaal na), dan leest u die voordat u goedkeurt;
   - blijft wat u typte of koos staan als de lijst ververst (WERK), ook op een andere
     kaart dan die waarover u net besloot. Wijzigde een ander de tekst, dan blijven uw
     moment en beeld staan en zegt de kaart dat (uwWerkBlijft, keuzeZin);
   - staat de uitkomst op de kaart en boven de lijst, en verdwijnt ze niet vanzelf.

   Het scherm beslist niets zelf: hoeveel er past, waar een moment kan, welk beeld mag, wat
   in de weg staat en waarheen een stuk nog kan, komt allemaal van de server.
   Wat er bij staat over de klant en over wie het schreef: ./leverancier-marketing-deel4.js.
   Deelt $, esc, api, meld, deel en UITGANG met leverancier-marketing.js. */
let BALIE = new Map(); // id -> het voorstel zoals de server het gaf
let MAAT = {}, PLANBAAR = [], ZELF = [];
let BEELDEN = null; // null: (nog) niet geladen; gekozen beeld blijft dan staan
const WERK = new Map(); // id -> wat u typte of koos, met de versie waar het bij hoort
const UITSLAG = new Map(); // id -> wat er het laatst mee gebeurde
const NET = new Set(); // in dit bezoek behandeld: blijft op zijn plek staan

const BESLIS = '/api/supplier/marketing/balie/beslis';
const versieVan = (v) => v.versie || 1;
const zinVan = (t) => { const s = String(t || '').trim(); return s ? s[0].toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? '' : '.') : ''; };
const rij = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' en ' + a[a.length - 1]);
const naamVan = (v) => (UITGANG[v.uitgang] || v.uitgang) + ', ' + String(v.concept || '').replace(/\s+/g, ' ').trim().slice(0, 40);
const werkVan = (v) => { const w = WERK.get(v.id); return w && w.versie === versieVan(v) ? w : {}; };
const tekstVan = (v) => (werkVan(v).concept === undefined ? v.concept : werkVan(v).concept);
const beeldVan = (v) => (werkVan(v).beeld === undefined ? (v.beeld ? v.beeld.src : '') : werkVan(v).beeld);
const beeldAnders = (v) => beeldVan(v) !== (v.beeld ? v.beeld.src : '');
const anders = (v) => tekstVan(v) !== v.concept || beeldAnders(v);
/* Wat u typte bij een tekst die er niet meer is, omdat een ander er intussen aan zat. */
const restVan = (v) => { const w = WERK.get(v.id), t = !w ? '' : v.status === 'wacht' && w.versie === versieVan(v) ? w.oud : w.concept || w.oud; return t && t !== v.concept ? t : ''; };
/* Een moment in uw eigen tijd. Een moment dat al voorbij is, staat niet meer in het veld. */
const plaatselijk = (iso) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
/* Het moment dat u koos. Leeg maken geldt voor het moment dat er toen stond (`van`): koos een
   ander intussen een nieuw moment, dan ziet u dat eerst. */
const gekozenMoment = (v) => { const w = werkVan(v); return w.moment === '' && v.moment && v.moment !== w.van ? undefined : w.moment; };
const veldMoment = (v) => (gekozenMoment(v) !== undefined ? gekozenMoment(v) : v.moment && Date.parse(v.moment) > Date.now() ? plaatselijk(v.moment) : '');
const momentVan = (v) => { const m = veldMoment(v), d = new Date(m); return !m ? null : isNaN(d) ? m : d.toISOString(); };

function standVan(v) {
  if (v.status === 'wacht') return v.poging ? 'Wacht op u; de vorige poging lukte niet' : 'Wacht op u';
  if (v.status === 'afgewezen') return 'Afgewezen';
  if (v.uitgevoerd) return v.klaargezet ? 'Goedgekeurd en klaargezet' : 'Goedgekeurd';
  if (v.gepland) return v.gepland.stand === 'gepland' ? 'Ingepland' : 'Niet geplaatst';
  return !ZELF.includes(v.uitgang) ? 'Goedgekeurd, niet uitgevoerd' : v.uitgang === 'extern' ? 'Klaar om zelf te plaatsen' : 'Klaar om zelf te versturen';
}
/* Hoeveel er past, met de naam die de server onder geleend beeld zet meegeteld. */
function teller(v) {
  const src = beeldVan(v), b = src && ((BEELDEN || []).find((x) => x.src === src) || (v.beeld && v.beeld.src === src ? v.beeld : null));
  const n = tekstVan(v).trim().length + (b && b.naam ? ('\n\nBeeld: Uit De Salon · ' + b.naam).length : 0), max = MAAT[v.uitgang] || 4000;
  if (!MAAT[v.uitgang] && n < 3500) return '';
  return n + ' van hooguit ' + max + ' tekens' + (b && b.naam ? ', met de naam onder het beeld meegeteld' : '') + (n > max ? ': ' + (n - max) + ' te veel.' : '.');
}
const voorbeeld = (src) => '<img class="ds-veldbeeld" alt="Het gekozen beeld"' + (src ? ' src="' + esc(src) + '"' : ' hidden') + '>';
function beeldVeld(v) {
  if (v.uitgang !== 'salon') return '';
  const nu = beeldVan(v);
  if (!BEELDEN) return '<p class="ds-meta">De lijst met beelden is nu niet te laden. ' + (nu ? 'Het gekozen beeld blijft staan.' : 'Goedkeuren kan, zonder beeld.') + '</p>' + voorbeeld(nu);
  const nr = {}, keuze = (src, naam) => '<option value="' + esc(src) + '"' + (src === nu ? ' selected' : '') + '>' + esc(naam) + '</option>';
  return '<label class="ds-veldlabel">Beeld<select class="ds-invoer beeld">' + keuze('', 'Geen beeld') +
    (nu && !BEELDEN.some((b) => b.src === nu) ? keuze(nu, 'Dit beeld mag niet meer; kies een ander') : '') +
    BEELDEN.map((b) => { const wat = b.naam ? 'Uit De Salon · ' + b.naam : b.bron === 'campagne' ? 'RTG-campagnebeeld' : 'Eigen foto'; nr[wat] = (nr[wat] || 0) + 1; return keuze(b.src, wat + ' ' + nr[wat]); }).join('') +
    '</select></label>' + voorbeeld(nu);
}
/* Een moment alleen waar de uitgang zelf op dat moment plaatst. */
const momentVeld = (v) => (!PLANBAAR.includes(v.uitgang) ? ''
  : '<label class="ds-veldlabel">Moment (leeg is meteen na goedkeuren)<input class="ds-invoer moment" type="datetime-local" aria-describedby="k' + esc(v.id) + '" value="' + esc(veldMoment(v)) + '"></label>' +
    '<p class="ds-meta keuzezin" id="k' + esc(v.id) + '">' + esc(keuzeZin(v)) + '</p>');

function kaart(v) {
  const wacht = v.status === 'wacht', open = wacht && !v.bronDicht, rest = restVan(v), k = 'v' + v.id;
  const zin = (t) => (t ? '<p class="lees">' + esc(t) + '</p>' : '');
  const knop = (soort, extra, tekst) => '<button class="ds-knop ds-knop--' + soort + '" type="button" ' + extra + ' aria-label="' + esc(tekst + ': ' + naamVan(v)) + '" data-ds-actie="' + esc(tekst) + '">' + esc(tekst) + '</button>';
  /* De server keek de bewaarde tekst na; over wat u net typte zegt hij pas iets als het bewaard is. */
  const treffers = open && anders(v) ? '<p class="ds-meta">Uw wijziging is nog niet bewaard.</p>' : (v.treffers || []).map((t) => '<p class="ds-meta">' + (t.bron === 'uitgang' ? 'Past niet: ' : 'Raakt een regel: ') + esc(t.regel || t.id || '') +
    (t.gevonden && t.gevonden.length ? ' (&ldquo;' + [].concat(t.gevonden).map(esc).join('&rdquo;, &ldquo;') + '&rdquo;)' : '') + '</p>').join('');
  const knoppen = [
    open && knop('primair', 'data-actie="goedkeuren"', 'Goedkeuren') + knop('stil', 'data-actie="aanpassen"', 'Aanpassing bewaren'),
    wacht && knop('stil', 'data-actie="afwijzen"', 'Afwijzen'),
    v.verwijzing && v.verwijzing.soort === 'concept' && '<a class="ds-knop ds-knop--primair" aria-label="' + esc('Open het concept: ' + naamVan(v)) + '" href="/apps/leverancier-rtmail.html#concept-' + esc(v.verwijzing.id) + '">Open het concept</a>',
    v.terug && ZELF.includes(v.uitgang) && knop('primair', 'data-kopieer', 'Kopieer de tekst'),
    (v.herbruik || []).length && knop('stil', 'data-actie="hergebruik"', 'Hergebruik voor ' + rij(v.herbruik.map((u) => (UITGANG[u] || u).split(' (')[0]))),
    v.terug && knop('stil', 'data-actie="terugnemen"', 'Terug naar de wachtrij')
  ].filter(Boolean).join('');
  return '<div class="ds-sectie ds-sectie--open" role="group" aria-labelledby="' + k + '" data-voorstel="' + esc(v.id) + '">' +
    '<p class="ds-meta" id="' + k + '" tabindex="-1">' + esc(standVan(v)) + ' &middot; ' + esc(UITGANG[v.uitgang] || v.uitgang) +
      (v.bron && v.bron.agent ? ' &middot; ' + esc(v.bron.agent === 'handmatig' ? 'eigen tekst' : v.bron.agent) : '') + (v.formaat ? ' &middot; ' + esc(v.formaat) : '') + '</p>' +
    zin(UITSLAG.get(v.id)) + zin(v.status === 'afgewezen' ? '' : zinVan(v.uitgangReden || v.uitkomst)) +
    (v.bronDicht ? '' : gastVraag(v) + klantRegel(v)) +
    (open ? '<label class="ds-veldlabel">Concept<textarea class="ds-invoer ds-invoer--tekst concept" rows="6" aria-describedby="' + k + 't">' + esc(tekstVan(v)) + '</textarea></label>' +
        '<p class="ds-meta teller" id="' + k + 't">' + esc(teller(v)) + '</p>'
      : '<p class="lees tekst">' + esc(v.concept).replace(/\n/g, '<br>') + '</p>') +
    (rest ? '<p class="ds-meta">Wat u typte op de vorige tekst is niet bewaard: ' + esc(rest) + '</p>' : '') +
    (open && werkVan(v).naast && anders(v) ? '<p class="ds-meta">Terwijl u typte schreef het lokale model: ' + esc(v.concept) + ' Uw tekst gaat voor zodra u hem bewaart of goedkeurt.</p>' : '') +
    (v.regel && wacht ? '<p class="ds-meta">Draaiboek: goedkeuren verstuurt via RTMAIL aan wie dan aangemeld is en met de aankopen tot en met gisteren in de regel valt.</p>' : '') +
    (v.bronDicht ? '' : herkomst(v)) + (open ? beeldVeld(v) + momentVeld(v) : '') + treffers +
    (knoppen ? '<div class="ds-handelingen">' + knoppen + '</div>' : '') + '</div>';
}
