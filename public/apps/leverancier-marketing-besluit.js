/* DE BESLUITEN OP DE BALIE: goedkeuren, een aanpassing bewaren, afwijzen, terugnemen,
   hergebruiken en kopieren (server/kern/marketing/balie-besluit.js). Hoe een voorstel
   eruitziet staat in ./leverancier-marketing-balie.js.

   EEN ZIN DIE BLIJFT STAAN. De uitkomst van een besluit staat op de kaart en in
   #balieUitslag boven de lijst; een schermlezer hoort hem daar. Alleen iets kleins als
   "gekopieerd" komt als korte melding. Na een besluit ligt de focus op dezelfde kaart. */

const OUD_STAP = 50;
let OUD_TOT = OUD_STAP, TOON_OUD = false, LAATST = 0;

/* De hele lijst opnieuw. Lukt dat niet, dan blijft staan wat er stond, met de reden erbij. */
async function laadBalie() {
  const beurt = ++LAATST;
  await deel('#balieStand', 'De balie', async () => {
    const d = await api('/api/supplier/marketing/balie', {});
    if (beurt !== LAATST) return; // er is al een latere lijst gevraagd
    const cursor = waarUTypt();
    BALIE = new Map(d.voorstellen.map((v) => [v.id, v]));
    d.voorstellen.forEach(uwWerkBlijft);
    MAAT = d.lengtes || {}; PLANBAAR = d.planbaar || []; ZELF = d.zelf || [];
    for (const id of [...WERK.keys(), ...UITSLAG.keys()]) if (!BALIE.has(id)) { WERK.delete(id); UITSLAG.delete(id); }
    toonOchtend(d.ochtend); toonStart(d.start);
    const j = d.journaal;
    $('#balieStand').textContent = d.open + (d.open === 1 ? ' voorstel wacht' : ' voorstellen wachten') + ' op uw besluit.' +
      (j ? ' Journaal: ' + j.regels + (j.regels === 1 ? ' stap' : ' stappen') + (j.klopt ? ', keten klopt.' : ', KETEN KLOPT NIET.') : '');
    tekenBalie();
    cursor();
  });
  deel('#analyse', 'Wat het opleverde', laadAnalyse); // een eigen deel: het besluit wacht er niet op
}

/* Bovenaan staat wat nog iets van u vraagt of nog moet gebeuren, en wat u net besloot.
   De rest is afgehandeld en staat ingeklapt; van een lange lijst eerst de laatste. */
const nogTeZien = (v) => v.status === 'wacht' || NET.has(v.id) || !!restVan(v) ||
  (v.status === 'goedgekeurd' && !!v.gepland && ['gepland', 'tegengehouden'].includes(v.gepland.stand));
function tekenBalie() {
  const alle = [...BALIE.values()], boven = alle.filter(nogTeZien), oud = alle.length - boven.length;
  $('#balie').innerHTML = (boven.length ? boven.map(kaart).join('')
    : '<div class="ds-status leeg">' + (oud ? 'Er wacht niets op u.' : 'Er ligt nog niets op de balie. Laat hieronder een agent schrijven.') + '</div>') +
    (oud ? '<details class="ds-sectie ds-sectie--open" id="balieOud"' + (TOON_OUD ? ' open' : '') + '><summary>Afgehandeld (' + oud + ')</summary><div></div></details>' : '');
  if (TOON_OUD) vulOud();
  BEZIG.forEach((id) => bezig(id, true));
}
function vulOud() {
  const oud = [...BALIE.values()].filter((v) => !nogTeZien(v)), rest = oud.length - OUD_TOT, bak = $('#balieOud > div');
  if (bak) bak.innerHTML = oud.slice(0, OUD_TOT).map(kaart).join('') + (rest > 0
    ? '<div class="ds-handelingen"><button class="ds-knop ds-knop--stil" type="button" data-ouder data-ds-actie="Oudere tonen">Toon er ' + Math.min(OUD_STAP, rest) + ' ouder</button></div>' : '');
}

/* Een handeling op een kaart. `doe` geeft de zin terug die blijft staan, en of de kaart hem
   zelf ook moet dragen; wat de server al bij het voorstel bewaart (waar het heen ging, waarom
   een uitgang weigerde) staat daar vanzelf. Eerst de verse lijst, dan de zin en de focus. */
async function handel(blok, doe) {
  const v = BALIE.get(blok.dataset.voorstel);
  if (!v || blok.getAttribute('aria-busy') === 'true') return;
  BEZIG.add(v.id); bezig(v.id, true);
  $('#balieUitslag').textContent = '';
  NET.add(v.id);
  let zin = '', opKaart = true;
  /* Weigerde de server, dan kan ook de lijst met beelden verouderd zijn. */
  try { [zin, opKaart] = await doe(v); } catch (e) { zin = zinVan(e.message); if (e.status) await laadBeelden(); }
  if (opKaart) UITSLAG.set(v.id, zin); else UITSLAG.delete(v.id);
  BEZIG.delete(v.id);
  await laadBalie();
  bezig(v.id, false);
  $('#balieUitslag').textContent = zin;
  naarKaart(v.id);
}
const naarKaart = (id) => { const k = document.getElementById('v' + id); if (k) k.focus(); };

/* Wat u typte of koos eerst bewaren. Maakt de server er iets anders van (een factuurtotaal is
   nagerekend, tekens zijn weggelaten), dan staat er een `zin` bij: u leest dat voordat u goedkeurt. */
async function bewaar(v) {
  const tekst = tekstVan(v), moment = momentVan(v), b = { id: v.id, actie: 'aanpassen', versie: versieVan(v), concept: tekst };
  if (beeldAnders(v)) b.beeld = beeldVan(v) ? { src: beeldVan(v) } : null;
  if (PLANBAAR.includes(v.uitgang)) b.moment = moment;
  const nu = (await api(BESLIS, b)).voorstel;
  WERK.delete(v.id);
  return { nu, zin: nu.concept === tekst.trim() ? '' : 'Bewaard, maar anders dan u het typte: ' + (v.soort === 'factuur' ? 'het totaal is nagerekend.' : 'sommige tekens zijn weggelaten.') };
}

const DOE = {
  async aanpassen(v) {
    if (!anders(v) && momentVan(v) === (v.moment || null)) return ['Er is niets gewijzigd.', true];
    return [(await bewaar(v)).zin || 'De aanpassing is bewaard. Er is nog niets naar buiten.', true];
  },
  async goedkeuren(v) {
    const moment = momentVan(v), b = anders(v) ? await bewaar(v) : { nu: v, zin: '' };
    if (b.zin) return [b.zin + ' Er is nog niets naar buiten: lees het na en keur het dan goed.', true];
    const n = (await api(BESLIS, { id: v.id, actie: 'goedkeuren', versie: versieVan(b.nu), ...(PLANBAAR.includes(v.uitgang) ? { moment } : {}) })).voorstel;
    WERK.delete(v.id);
    return [n.status === 'wacht' ? 'Niet uitgevoerd. ' + zinVan(n.uitgangReden) + ' Het voorstel wacht weer op u.'
      : n.uitgevoerd || n.gepland ? 'Goedgekeurd. ' + zinVan(n.uitkomst) : 'Goedgekeurd. Kopieer de tekst en ' + (n.uitgang === 'extern' ? 'plaats' : 'verstuur') + ' hem zelf.', false];
  },
  async afwijzen(v) {
    await api(BESLIS, { id: v.id, actie: 'afwijzen' });
    WERK.delete(v.id);
    return ['Afgewezen. Er is niets naar buiten gegaan.', false];
  },
  async terugnemen(v) {
    await api(BESLIS, { id: v.id, actie: 'terugnemen' });
    return ['Terug in de wachtrij' + (v.gepland ? '; de post staat niet meer in de planning.' : '.'), true];
  },
  async hergebruik(v) {
    const r = await api('/api/supplier/marketing/hergebruik', { id: v.id }), n = r.voorstellen.length;
    const waar = (o) => ' ' + (UITGANG[o.uitgang] || o.uitgang).split(' (')[0] + (o.formaat ? ', ' + o.formaat.split(',')[0] : '');
    return [n + (n === 1 ? ' nieuw voorstel ligt' : ' nieuwe voorstellen liggen') + ' op de balie; er is nog niets verstuurd.' +
      r.overgeslagen.map((o) => waar(o) + ' overgeslagen: ' + zinVan(o.reden)).join('') +
      (r.letOp || []).map((o) => waar(o) + ': ' + zinVan(o.reden)).join(''), false];
  }
};
function beslis(blok, actie) {
  const m = blok.querySelector('.moment');
  /* Een half ingevuld moment leest de browser als leeg, en leeg is meteen. */
  const half = !!m && m.validity.badInput && ['goedkeuren', 'aanpassen'].includes(actie);
  return half ? handel(blok, async () => ['Het moment was niet compleet. Er is niets gedaan: vul datum en tijd in, of laat het veld leeg.', true]) : handel(blok, DOE[actie]);
}

/* Het klembord is niet overal toegestaan; dan wordt de tekst geselecteerd en kopieert u hem zelf. */
async function kopieer(blok) {
  try { await navigator.clipboard.writeText(BALIE.get(blok.dataset.voorstel).concept); meld('De tekst is gekopieerd.'); }
  catch (e) {
    const keuze = getSelection(), stuk = document.createRange();
    stuk.selectNodeContents(blok.querySelector('.tekst'));
    keuze.removeAllRanges(); keuze.addRange(stuk);
    meld('Kopiëren lukte hier niet vanzelf. De tekst is geselecteerd; kopieer hem met uw toetsenbord of het menu.');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const balie = $('#balie');
  if (!balie) return;
  balie.addEventListener('click', (ev) => {
    const k = ev.target.closest('button'), blok = k && k.closest('[data-voorstel]');
    if (!k) return;
    if (k.dataset.ouder !== undefined) {
      const eerste = OUD_TOT;
      OUD_TOT += OUD_STAP; vulOud();
      const nieuw = document.querySelectorAll('#balieOud [data-voorstel]')[eerste];
      if (nieuw) naarKaart(nieuw.dataset.voorstel);
      return;
    }
    if (k.dataset.actie) beslis(blok, k.dataset.actie);
    else if (k.dataset.kopieer !== undefined) kopieer(blok);
  });
  /* Wat u typt of kiest blijft staan tot u besluit, ook als de lijst intussen ververst. */
  balie.addEventListener('input', (ev) => {
    const veld = ['concept', 'moment', 'beeld'].find((n) => ev.target.classList.contains(n)), blok = ev.target.closest('[data-voorstel]');
    const v = veld && blok && BALIE.get(blok.dataset.voorstel);
    if (!v) return;
    const w = werkVan(v), zin = blok.querySelector('.keuzezin');
    WERK.set(v.id, { ...w, oud: restVan(v), versie: versieVan(v), [veld]: ev.target.value, van: veld === 'moment' ? v.moment : w.van, bleef: (w.bleef || []).filter((k) => k !== veld) });
    blok.querySelector('.teller').textContent = teller(v);
    if (zin) zin.textContent = keuzeZin(v);
    if (veld === 'beeld') blok.querySelector('.ds-veldbeeld').outerHTML = voorbeeld(ev.target.value);
  });
  balie.addEventListener('toggle', (ev) => {
    if (ev.target.id !== 'balieOud' || TOON_OUD === ev.target.open) return;
    TOON_OUD = ev.target.open;
    if (TOON_OUD) vulOud();
  }, true);
});
