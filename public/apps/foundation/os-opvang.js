/* Het tabblad Opvang van os.html (server: kern/rtfos/opvang.js en kern/beschermzaak/).

   De keten bestond op de server en had geen scherm. Hier staat per zaak EEN volgende stap:
   veiligheid, toestemming voor een aanbieder, aanvragen, en na de aankomst het vervolg.
   Er staat nergens een naam: een zaak heeft een codenaam. De omschrijving opent u apart, en
   dat wordt genoteerd. api, doe, raam, esc, melding en STAD komen uit os.html. */
/* global api, doe, raam, esc, melding, STAD, tekenTab, $ */
'use strict';
const OPVANGSOORT = { nachtopvang: 'Nachtopvang', crisisopvang: 'Crisisopvang', begeleid_wonen: 'Begeleid wonen' };
const OPVANGSTAND = { aangevraagd: 'wacht op de aanbieder', geaccepteerd: 'plek toegezegd', aangekomen: 'aangekomen', vervolg: 'vervolg gepland',
  geweigerd: 'geweigerd', vervallen: 'vervallen', ingetrokken: 'ingetrokken', teruggenomen: 'plek weggevallen', afgerond: 'afgerond' };
const OPVANGLOOPT = ['aangevraagd', 'geaccepteerd', 'aangekomen', 'vervolg'];
const opvangTijd = t => (t ? new Date(t).toLocaleString(document.documentElement.lang || 'nl', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const opvangKeuze = (klas, naam, opties) => '<select class="veld ' + klas + '" aria-label="' + esc(naam) + '"><option value="">' + esc(naam) + '</option>' +
  opties.map(([w, n]) => '<option value="' + esc(w) + '">' + esc(n) + '</option>').join('') + '</select>';
const opvangVeld = (klas, naam, max) => '<input class="veld ' + klas + '" maxlength="' + max + '" placeholder="' + esc(naam) + '" aria-label="' + esc(naam) + '">';

async function tabOpvang() {
  const [o, z, p] = await Promise.all([api('opvang/voorzieningen', { stad: STAD.id }), api('bescherming/zaken', { stad: STAD.id }), api('partners', { stad: STAD.id })]);
  const partners = (p.partners || []).filter(x => x.status === 'actief');
  const mag = partners.filter(x => (x.bevoegdheden || []).includes('opvang')), kan = partners.filter(x => !(x.bevoegdheden || []).includes('opvang'));
  const zaken = z.zaken.filter(x => x.aanleiding === 'dakloos' && x.stand !== 'gesloten');
  const van = id => o.reserveringen.filter(r => r.zaakId === id);
  raam('<div class="kaart"><div class="sec">' + zaken.length + ' mensen zonder slaapplek</div>' +
      (zaken.map(x => opvangZaak(x, van(x.id), o, mag)).join('') || '<div class="leeg">Er staat nu niemand open.</div>') +
      '<div class="rij ruimte">' + opvangVeld('oWat', 'Wat is er nodig? Geen naam, geen adres.', 300) + '<button class="knop" id="oNieuw">Zaak openen</button></div></div>' +
    '<div class="kaart"><div class="sec">Opvangplekken</div>' +
      (o.voorzieningen.map(v => '<div class="lijnrij"><span class="naam">' + esc(v.naam) + '</span><span class="pil">' + esc(OPVANGSOORT[v.soort] || v.soort) + '</span>' +
        '<span class="pil ' + (v.capaciteitVers && v.capaciteit.beschikbaar ? 'goed' : 'let') + '">' + (v.capaciteitVers ? esc(v.capaciteit.beschikbaar) + ' vrij tot ' + esc(opvangTijd(v.capaciteit.geldigTot)) : 'aantal niet bekend') + '</span></div>').join('') ||
        '<div class="leeg">Nog geen opvangplekken.</div>') +
      (mag.length ? '<div class="rij ruimte">' + opvangKeuze('oPartner', 'Aanbieder', mag.map(x => [x.id, x.naam])) + opvangVeld('oNaam', 'Naam van de plek', 120) +
        opvangKeuze('oSoort', 'Soort', Object.entries(OPVANGSOORT)) + '<button class="knop" id="oPlek">Toevoegen</button></div>' : '') +
      (kan.length ? '<div class="rij ruimte">' + opvangKeuze('oMag', 'Partner die opvang biedt', kan.map(x => [x.id, x.naam])) + '<button class="knop stil" id="oMagDoe">Opvang toestaan</button></div>' : '') +
      '<div class="uitleg">De aanbieder houdt zelf bij hoeveel plekken er vrij zijn, en alleen de aanbieder zegt een plek toe.</div></div>');
  const T = $('#tabIn'), w = k => { const e = T.querySelector('.' + k); return e ? e.value : ''; };
  $('#oNieuw').addEventListener('click', () => doe('bescherming/open', { stad: STAD.id, aanleiding: 'dakloos', wat: w('oWat') }, tekenTab));
  if ($('#oPlek')) $('#oPlek').addEventListener('click', () => doe('opvang/voorziening/maak', { partnerId: w('oPartner'), naam: w('oNaam'), soort: w('oSoort') }, tekenTab));
  if ($('#oMagDoe')) $('#oMagDoe').addEventListener('click', () => { const x = kan.find(y => y.id === w('oMag'));
    if (x) doe('partner/zet', { id: x.id, bevoegdheden: (x.bevoegdheden || []).concat('opvang') }, tekenTab); });
  T.querySelectorAll('[data-ostap]').forEach(b => b.addEventListener('click', () => opvangStap(b, zaken, o)));
}

const opvangKnop = (stap, tekst, id, stil) => '<button class="knop' + (stil ? ' stil' : '') + '" data-ostap="' + stap + '" data-id="' + esc(id) + '">' + esc(tekst) + '</button>';
function opvangZaak(z, res, o, mag) {
  const r = res.find(x => OPVANGLOOPT.includes(x.status)), laatst = r || res[res.length - 1];
  let stap;
  if (r) stap = opvangLoopt(r);
  else if (z.stand === 'veiligheid') stap = opvangKeuze('oVeilig', 'Nu veilig?', [['ja', 'Ja'], ['nee', 'Nee']]) + opvangKeuze('oMee', 'Kan iemand meekijken?', [['nee', 'Nee'], ['ja', 'Ja']]) + opvangKnop('veiligheid', 'Vastleggen', z.id);
  else if (!z.toestemmingStaat || !['stabilisatie', 'overdracht'].includes(z.stand)) stap = mag.length
    ? opvangKeuze('oOntvanger', 'Toestemming voor', mag.map(x => [x.naam, x.naam])) + opvangVeld('oJa', 'Waar zei deze mens ja tegen?', 300) + opvangKnop('toestemming', 'Toestemming vastleggen', z.id)
    : '<span class="uitleg">Er is nog geen partner die opvang biedt.</span>';
  else stap = opvangKeuze('oWaar', 'Waar?', o.voorzieningen.filter(v => v.actief).map(v => [v.id, v.naam])) +
    opvangKeuze('oGeld', 'Financiering', [['niet_vereist', 'Geen besluit nodig'], ['besluit_bevestigd', 'Besluit is er'], ['nood_voor_besluit', 'Nood, besluit volgt']]) +
    opvangVeld('oNood', 'Bij nood: waarom kan dit niet wachten?', 240) + opvangKnop('aanvraag', 'Plek aanvragen', z.id) + opvangKnop('opnieuw', 'Andere aanbieder', z.id, true);
  return '<div class="lijnrij" data-ozaak="' + esc(z.id) + '"><span class="naam"><b>' + esc(z.codenaam) + '</b></span>' +
    '<span class="pil ' + (r ? 'goed' : 'let') + '">' + esc(laatst ? OPVANGSTAND[laatst.status] : 'nog geen plek aangevraagd') + '</span>' +
    (laatst && (laatst.weigering || laatst.stop) ? '<div class="sub">' + esc((laatst.weigering || laatst.stop).reden) + '</div>' : '') +
    '<div class="rij breed">' + stap + '</div>' +
    '<div class="rij breed">' + opvangKnop('lees', 'Omschrijving lezen (wordt genoteerd)', z.id, true) + (r ? '' : opvangVeld('oEind', 'Hoe is het afgelopen?', 300) + '<input class="veld oDagen" type="number" min="1" max="365" placeholder="Dagen bewaren" aria-label="Dagen bewaren">' + opvangVeld('oWaarom', 'Waarom zo lang?', 200) + opvangKnop('sluit', 'Zaak sluiten', z.id, true)) + '</div></div>';
}
function opvangLoopt(r) {
  const intrek = opvangVeld('oReden', 'Reden voor de aanbieder', 240) + opvangKnop('intrek', 'Aanvraag intrekken', r.id, true);
  if (r.status === 'aangevraagd') return '<span class="uitleg">Aangevraagd ' + esc(opvangTijd(r.aangevraagdOp)) + '. Na een dag zonder antwoord vervalt de aanvraag.</span>' + intrek;
  if (r.status === 'geaccepteerd') return '<span class="uitleg">De plek staat klaar tot ' + esc(opvangTijd(r.geldigTot)) + '.</span>' + intrek;
  return (r.vervolgplan ? '<span class="uitleg">Volgende stap op ' + esc(r.vervolgplan.op) + ': ' + esc(r.vervolgplan.volgendeActie) + '</span>' : '') +
    opvangVeld('oDoel', 'Doel', 240) + opvangVeld('oActie', 'Volgende stap', 240) + '<input class="veld oOp" type="date" aria-label="Datum van de volgende stap">' + opvangKnop('vervolg', 'Vervolg vastleggen', r.id) +
    opvangVeld('oUitkomst', 'Hoe liep het af?', 240) + opvangKnop('afronden', 'Afronden', r.id, true);
}

async function opvangStap(b, zaken, o) {
  const id = b.dataset.id, rij = b.closest('[data-ozaak]'), z = zaken.find(x => x.id === rij.dataset.ozaak);
  const w = k => { const e = rij.querySelector('.' + k); return e ? e.value : ''; }, stap = b.dataset.ostap;
  const naar = s => api('bescherming/stand', { id, naar: s });
  b.disabled = true;
  try {
    if (stap === 'lees') { const r = await api('bescherming/lees', { id }); b.disabled = false; return melding(z.codenaam + ': ' + r.zaak.wat + (r.zaak.veiligheid && !r.zaak.veiligheid.nuVeilig ? ' Nu NIET veilig.' : ''), true); }
    if (stap === 'veiligheid') {
      if (w('oVeilig') || w('oMee')) await api('bescherming/veiligheid', { id, nuVeilig: w('oVeilig') ? w('oVeilig') === 'ja' : undefined, kanMeekijken: w('oMee') ? w('oMee') === 'ja' : undefined });
      await naar('minimaal'); // de mens kan de vraag zelf al bij de voordeur hebben beantwoord
    }
    if (stap === 'toestemming') {
      if (z.stand === 'minimaal') { await naar('toestemming'); z.stand = 'toestemming'; }
      await api('bescherming/toestemming', { id, ontvanger: w('oOntvanger'), tekst: w('oJa') });
      if (z.stand === 'toestemming') await naar('stabilisatie');
    }
    if (stap === 'opnieuw') await naar('toestemming');
    if (stap === 'aanvraag') await api('opvang/aanvraag', { zaakId: id, voorzieningId: w('oWaar'), financiering: w('oGeld'), noodreden: w('oNood'),
      idempotentie: 'scherm-' + id + '-' + o.reserveringen.filter(r => r.zaakId === id).length });
    if (stap === 'intrek') await api('opvang/intrek', { id, reden: w('oReden') });
    if (stap === 'vervolg') await api('opvang/vervolgplan', { id, doel: w('oDoel'), volgendeActie: w('oActie'), op: w('oOp') });
    if (stap === 'afronden') await api('opvang/afronden', { id, uitkomst: w('oUitkomst') });
    if (stap === 'sluit') await api('bescherming/sluit', { id, uitkomst: w('oEind'), bewaarDagen: w('oDagen'), bewaarWaarom: w('oWaarom') });
    await tekenTab();
  } catch (e) { b.disabled = false; melding(e.message, false); }
}
