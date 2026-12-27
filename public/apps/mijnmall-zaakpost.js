'use strict';
/* MIJN MALL, het deel POST VAN ZAKEN (MARKETING.md par. 3.2). Afgesplitst van
   ./mijnmall-mijn.js, dat op de bestandsgrens liep. tekenBestellingen() daar
   roept tekenZaakpost() aan met wat het lid bestelde; `$`, `api`, `esc` en
   `meld` komen uit ./mijnmall.js. */

/* ---------- post van zaken ----------
   De aanmelding waar de draaiboeken van een zaak aan hangen (MARKETING.md par.
   3.2): alleen wie zich hier aanmeldt, krijgt post van die zaak. De lijst toont
   de zaken waar u iets bestelde en de zaken waarvoor u al aangemeld bent; de
   knop staat altijd uit tot u hem zelf aanzet. Aanmelden vraagt een pas,
   afmelden niet: zonder pas staan hier alleen de zaken die u nu nog post sturen. */
/* Een zaak blijft in de lijst staan zolang het scherm open is. Een aanmeldlink
   van een zaak (?postvan=) zet haar erbij; de knop blijft uit tot u hem aanzet. */
const zaakpostGezien = new Map();
const POSTVAN = new URLSearchParams(location.search).get('postvan');
async function tekenZaakpost(bestellingen) {
  let mijn;
  let ook = null;
  let mag = true;
  try { const r = await api('/api/member/zaakpost', POSTVAN ? { ook: POSTVAN } : {}); mijn = r.zaken || []; ook = r.ook; mag = r.magAanmelden !== false; }
  catch (e) { $('#zaakpost').innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; return; }
  const aan = new Set(mijn.map((z) => z.zaak));
  if (!mag) { zaakpostGezien.clear(); ook = null; bestellingen = []; }
  const zaken = new Map(zaakpostGezien);
  if (ook) zaken.set(ook.zaak, ook.naam);
  for (const z of mijn) zaken.set(z.zaak, z.naam || z.zaak);
  for (const r of bestellingen) if (r.aanbiederCode && !zaken.has(r.aanbiederCode)) zaken.set(r.aanbiederCode, r.aanbieder || r.aanbiederCode);
  zaken.forEach((naam, code) => zaakpostGezien.set(code, naam));
  if (!zaken.size) {
    $('#zaakpost').innerHTML = '<div class="leeg">' + (mag ? 'Zodra u bij een zaak iets bestelt, kunt u zich hier aanmelden voor haar post.'
      : 'U krijgt van geen enkele zaak post. Aanmelden kan met een pas.') + '</div>';
    return;
  }
  $('#zaakpost').innerHTML = [...zaken.entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1]))).map(([code, naam]) =>
    '<div class="rij" data-zaakpost="' + esc(code) + '"><span class="groei">' + esc(naam) + '</span>' +
      '<button class="knop stil" type="button" aria-pressed="' + (aan.has(code) ? 'true' : 'false') + '" data-zaak="' + esc(code) + '">' +
        (aan.has(code) ? 'Aangemeld · afmelden' : 'Post ontvangen') + '</button></div>').join('');
  $('#zaakpost').querySelectorAll('button[data-zaak]').forEach((k) => k.addEventListener('click', async () => {
    const nieuw = k.getAttribute('aria-pressed') !== 'true';
    k.disabled = true;
    try {
      await api('/api/member/zaakpost/zet', { zaak: k.dataset.zaak, aan: nieuw });
      meld(nieuw ? 'U krijgt voortaan post van deze zaak.' : 'U bent afgemeld; deze zaak mailt u niet meer.');
      await tekenZaakpost(bestellingen);
      // de lijst is opnieuw opgebouwd: het toetsenbord staat weer op dezelfde zaak
      const weer = [...$('#zaakpost').querySelectorAll('button[data-zaak]')].find((b) => b.dataset.zaak === k.dataset.zaak);
      if (weer) weer.focus();
    } catch (e) { meld(e.message); k.disabled = false; }
  }));
}
