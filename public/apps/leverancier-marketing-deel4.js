/* De rest van het marketingteam op het scherm (server/kern/marketing/studio.js,
   MARKETING.md par. 1.2 en 6.6a). Per voorstel dat wacht een moment (de
   Scheduler) en voor De Salon een beeld (de Graphic Designer); daaronder de
   planning, de Comment & DM-agent, de Trend Spotter, de Audience Researcher en
   de Lead Magnet. Lezen bewaart niets; voorstellen gaan op de balie.
   `finance`, `voorstellen` en `laadBalie` komen uit de andere delen. */
let BEELDEN = [];
const tijdVan = (iso) => String(iso || '').slice(0, 16).replace('T', ' ');
function plannen(v) {
  if (v.status !== 'wacht') return v.moment ? '<p class="ds-meta">Moment: ' + esc(tijdVan(v.moment)) + ' (UTC)</p>' : '';
  const nu = v.beeld ? v.beeld.src : '';
  const beeld = v.uitgang === 'salon'
    ? '<label class="ds-veldlabel">Beeld<select class="ds-invoer beeld"><option value="">Geen beeld</option>' +
      BEELDEN.map((b) => '<option value="' + esc(b.src) + '" data-naam="' + esc(b.naam || '') + '"' + (b.src === nu ? ' selected' : '') + '>' +
        esc(b.naam ? 'Uit De Salon · ' + b.naam : b.bron === 'campagne' ? 'RTG-campagnebeeld' : 'Eigen foto') + ' (' + esc(b.src.split('/').pop()) + ')</option>').join('') + '</select></label>' : '';
  return '<label class="ds-veldlabel">Moment (leeg is nu)<input class="ds-invoer moment" type="datetime-local"></label>' + beeld;
}
function planVan(blok, body) {
  const m = blok.querySelector('.moment');
  if (m && m.value && body.actie === 'goedkeuren') body.moment = new Date(m.value).toISOString();
  const b = blok.querySelector('.beeld');
  if (b) { const o = b.selectedOptions[0]; body.beeld = b.value ? { src: b.value, naam: (o && o.dataset.naam) || null } : null; }
}
function lijstHtml(rijen, leeg) {
  return rijen.length ? rijen.map((r) => '<p class="lees" data-regel>' + r + '</p>').join('') : '<p class="ds-meta">' + esc(leeg) + '</p>';
}
async function lees(knop, pad, teken) {
  knop.disabled = true;
  try { $('#stUit').innerHTML = teken(await api(pad, {})); }
  catch (e) { $('#stUit').textContent = e.message; } finally { knop.disabled = false; }
}
const planning = (r) => lijstHtml(r.items.map((i) => esc(tijdVan(i.wanneer)) + ' &middot; ' + esc(UITGANG[i.kanaal] || i.kanaal) +
  ' &middot; ' + esc(i.wat) + ' <span class="ds-meta">(' + esc(i.stand) + ')</span>'), 'Er staat niets gepland.') + '<p class="ds-meta">' + esc(r.grens) + '</p>';
const trends = (r) => lijstHtml(r.trends.map((t) => esc(t.tag) + ': ' + t.leden + ' leden (de ' + r.venster + ' dagen ervoor: ' + t.vorige + ')'),
  'Geen hashtag die opkomt.') + '<p class="ds-meta">' + esc(r.grens) + '</p>';
const publiek = (r) => '<p>' + r.klanten + ' klanten, ' + r.volgers + ' volgers op De Salon, ' + r.aangemeld + ' aangemeld voor post.</p>' +
  (r.verdeling ? lijstHtml(['Eenmalig: ' + r.verdeling.eenmalig, 'Terugkerend (2 tot 4 keer): ' + r.verdeling.terugkerend,
    'Vast (5 keer of vaker): ' + r.verdeling.vast, 'Actief in de laatste 90 dagen: ' + r.verdeling.actief90], '') : '') +
  '<p class="ds-meta">' + esc(r.grens) + '</p>';
document.addEventListener('DOMContentLoaded', () => {
  if (!$('#stPlanning')) return;
  if (TOKEN) api('/api/supplier/marketing/beeld', {}).then((r) => { BEELDEN = r.beelden || []; }).catch(() => {});
  $('#stPlanning').addEventListener('click', (ev) => lees(ev.currentTarget, '/api/supplier/marketing/planning', planning));
  $('#stTrends').addEventListener('click', (ev) => lees(ev.currentTarget, '/api/supplier/marketing/research/trends', trends));
  $('#stPubliek').addEventListener('click', (ev) => lees(ev.currentTarget, '/api/supplier/marketing/research/publiek', publiek));
  $('#stReacties').addEventListener('click', (ev) => finance(ev.currentTarget, '/api/supplier/marketing/salon/reacties',
    (r) => (r.gemaakt ? voorstellen(r.gemaakt) + ' op de balie' + (r.spoed ? ', waarvan ' + r.spoed + ' met spoed' : '') + '.' : 'Geen reactie zonder antwoord.') +
      (r.overgeslagen ? ' ' + r.overgeslagen + ' overgeslagen omdat er al een antwoord wacht.' : ''), '#stStand'));
  $('#stLead').addEventListener('click', (ev) => finance(ev.currentTarget, '/api/supplier/marketing/leadmagnet',
    () => 'Een aanmeldtekst ligt op de balie. Een lid meldt zich via de link zelf aan.', '#stStand'));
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
  if (!m || !(m.herschreven + m.opzet)) return '';
  return ' Het lokale model herschreef er ' + m.herschreven + '; kijk namen en feiten na voordat u goedkeurt.' +
    (m.opzet ? ' ' + m.opzet + ' hielden de opzet: ' + m.redenen.join(' ') : '');
}
const doorModel = (v) => (v.aangepast && v.aangepast.door === 'lokaal model'
  ? '<p class="ds-meta">Herschreven door het lokale model, op de opzet van de afdeling. Kijk namen en feiten na.</p>' : '');
