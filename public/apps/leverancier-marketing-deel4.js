/* Het marketingscherm, deel vier: DE PLANNING, DE TRENDS, HET PUBLIEK EN DE AANMELDTEKST
   (server/kern/marketing/studio.js, MARKETING.md par. 1.2 en 6.6a), HET BEELD waaruit de
   balie kiest, DE STARTGIDS, en wat er bij een voorstel staat over de klant en over wie
   het schreef. Lezen bewaart niets; voorstellen gaan op de balie. */

/* Het beeld dat deze zaak nu mag gebruiken (server/kern/marketing/beeld.js). Lukt het laden
   niet, dan blijft BEELDEN leeg (null): gekozen beeld blijft staan en de kaart zegt het. */
async function laadBeelden() {
  try { BEELDEN = (await api('/api/supplier/marketing/beeld', {})).beelden || []; } catch (e) { BEELDEN = null; }
}

const lijstHtml = (rijen, leeg) => (rijen.length ? rijen.map((r) => '<p class="lees" data-regel>' + r + '</p>').join('') : '<p class="ds-meta">' + esc(leeg) + '</p>');
/* De tijd staat er zoals de zaak hem kent: de server zet hem in haar eigen tijdzone. */
const planning = (r) => lijstHtml(r.items.map((i) => esc(i.tijd) + ' &middot; ' + esc(UITGANG[i.kanaal] || i.kanaal) +
  ' &middot; ' + esc(i.wat) + ' <span class="ds-meta">(' + esc(i.stand) + ')</span>'), 'Er staat niets gepland.') + leesRegel(r.grens);
const trends = (r) => lijstHtml(r.trends.map((t) => esc(t.tag) + ': ' + t.leden + ' leden (de ' + r.venster + ' dagen ervoor: ' + t.vorige + ')'),
  'Geen hashtag die opkomt.') + leesRegel(r.grens);
const publiek = (r) => '<p>' + r.klanten + ' klanten, ' + r.volgers + ' volgers op De Salon, ' + esc(r.aangemeldTekst) + '.</p>' +
  (r.verdeling ? lijstHtml(['Eenmalig: ' + r.verdeling.eenmalig, 'Terugkerend (2 tot 4 keer): ' + r.verdeling.terugkerend,
    'Vast (5 keer of vaker): ' + r.verdeling.vast, 'Actief in de laatste 90 dagen: ' + r.verdeling.actief90], '') : '') + leesRegel(r.grens);

document.addEventListener('DOMContentLoaded', () => {
  if (!$('#stPlanning')) return;
  $('#stPlanning').addEventListener('click', (ev) => toonLezing(ev.currentTarget, 'planning', '#stUit', planning));
  $('#stTrends').addEventListener('click', (ev) => toonLezing(ev.currentTarget, 'research/trends', '#stUit', trends));
  $('#stPubliek').addEventListener('click', (ev) => toonLezing(ev.currentTarget, 'research/publiek', '#stUit', publiek));
  $('#stLead').addEventListener('click', (ev) => laat(ev.currentTarget, 'leadmagnet', '#stStand',
    () => 'Een aanmeldtekst ligt op de balie. Een lid meldt zich via de link zelf aan.'));
});

/* Zo begint u (server/kern/marketing/start.js): vier stappen, alleen zolang er een openstaat.
   Gedaan of nog niet staat er in woorden; geen score, geen percentage. */
function toonStart(st) {
  const sec = $('#startSectie');
  if (!st || st.klaar) { sec.hidden = true; return; }
  sec.hidden = false;
  const n = st.stappen.filter((s) => s.klaar).length;
  $('#startStand').textContent = n + ' van de ' + st.stappen.length + ' stappen gedaan. Dit blok verdwijnt als ze alle vier gedaan zijn.';
  $('#startStappen').innerHTML = st.stappen.map((s) => '<li><p><strong>' + esc(s.titel) + '</strong> &middot; ' +
    (s.klaar ? 'gedaan' : 'nog te doen') + '</p><p class="ds-meta">' + esc(s.uitleg) + '</p>' +
    (s.id === st.volgende ? '<p><a class="ds-knop" href="#' + esc(s.naar) + '">Naar deze stap</a></p>' : '') + '</li>').join('');
}

/* Het lokale model bij de afdelingen (server/kern/marketing/proza.js): wat het herschreef en waarom de rest bleef. */
function modelZin(m) {
  if (!m) return '';
  return (m.herschreven ? ' Het lokale model herschreef er ' + m.herschreven + '; kijk namen en feiten na voordat u goedkeurt.' : '') +
    (m.gelaten ? ' ' + m.gelaten + (m.gelaten === 1 ? ' was' : ' waren') + ' intussen al aangepast of behandeld; daar bleef het model van af.' : '') +
    (m.opzet ? ' ' + m.opzet + (m.opzet === 1 ? ' hield' : ' hielden') + ' de opzet: ' + m.redenen.join(' ') : '');
}

/* ---- bij een voorstel op de balie (./leverancier-marketing-balie.js) ---- */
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
/* Er is een nieuwe versie van een kaart waarop u bezig was. Herschreef het MODEL hem, dan gaat
   wat u typte of koos voor: het blijft in het veld staan, en de tekst van het model staat
   eronder. Paste een MENS hem aan, dan hoort wat u typte bij de oude tekst (restVan in
   ./leverancier-marketing-balie.js). Uw moment en uw beeld horen bij geen tekst: die blijven
   staan. Vielen ze stil weg, dan stond wat voor later was meteen op De Salon. */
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
    bleef.includes('beeld') && w.beeld && BEELDEN && !BEELDEN.some((b) => b.src === w.beeld) && 'Dat beeld mag niet meer; kies een ander.'
  ].filter(Boolean).join(' ');
}
/* Wie schreef het: bewaard bij het voorstel, dus ook morgen nog te zien. Een afboeking en
   een factuur zijn boekhouding; daar schrijft nooit een model aan mee. */
function herkomst(v) {
  const w = v.bron && v.bron.werkwijze, a = v.aangepast && v.aangepast.door;
  const t = (w === 'lokaal model' ? 'Geschreven door het lokale model, op de opzet van de agent. Kijk namen en feiten na.'
    : w === 'opzet' && !v.factuur ? 'Een vaste opzet; er schreef geen model mee.' : '') + (a && a !== 'lokaal model' ? ' Aangepast door ' + a + '.' : '');
  return leesRegel(t.trim());
}
/* Support: de vraag (gastchat, postvak of ticket) en de spoedvlag bij het antwoordconcept. */
function gastVraag(v) {
  const g = v.gastlijn;
  if (!g) return '';
  return (g.spoed && g.spoed.length ? leesRegel('Spoed: ' + g.spoed.join(', ')) : '') +
    leesRegel((g.gast || 'Afzender') + (g.afdeling ? ' · ' + g.afdeling : '') + ' schreef:') +
    '<p class="lees">' + esc(g.vraag || '').replace(/\n/g, '<br>') + '</p>';
}
/* Pipeline, Delivery, Outreach en de Salon-reactie: waarover het gaat, en van wie. */
const BIJ = { offerte: 'Offerte', klus: 'Klus', aanvraag: 'Mall-vraag', kans: 'Werk OS-kans', project: 'Werk OS-project', reactie: 'Salon-reactie' };
function klantRegel(v) {
  const veld = Object.keys(BIJ).find((k) => v[k]), o = veld && v[veld];
  return o ? leesRegel(BIJ[veld] + ' van ' + (o.klant || '') + (o.omschrijving ? ': ' + o.omschrijving : '')) : '';
}
