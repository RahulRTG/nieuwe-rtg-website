'use strict';
/* MIJN MALL, het deel LEVERING van een winkelbestelling: de bezorgcode voor de koerier, of
   bij post de volgcode en de vraag of het pakket er is. De regels staan in
   server/kern/modebezorg/lus.js. `$`, `api`, `esc` en `meld` uit ./mijnmall.js;
   `tekenBestellingen` uit ./mijnmall-mijn.js. */
function leveringBlok(r) {
  const l = r.levering; if (!l) return '';
  const rij = (tekst, knoppen) => '<div class="rij"><span class="groei meta">' + esc(tekst) + '</span>' + (knoppen || '') + '</div>';
  const knop = (doe, label, stil) => '<button class="knop' + (stil ? ' stil' : '') + '" type="button" data-levering="' + esc(r.id) + '" data-doe="' + doe + '">' + label + '</button>';
  if (r.stand === 'klaar') return rij('Past het niet? U kunt het terugsturen.', '<a class="knop stil" href="/apps/commerce.html#retour-sec">Terugsturen</a>');
  if (r.stand !== 'loopt' || r.kanBetalen) return '';
  if (l.wijze !== 'post') return rij('De koerier vraagt aan de deur om uw bezorgcode.', knop('code', 'Toon een nieuwe code'));
  const z = l.zending;
  if (!z) return rij('De winkel maakt uw pakket klaar. U krijgt bericht als het is verstuurd.');
  const waar = 'Verstuurd met ' + z.vervoerder + (z.volgcode ? ', volgcode ' + z.volgcode : '') + '.';
  return l.nietOntvangen ? rij(waar + ' U meldde dat het er niet is. De winkel zoekt het uit.', knop('goed', 'Het is er toch'))
    : rij(waar, knop('goed', 'Ontvangen') + knop('niet', 'Niet aangekomen', true));
}

function hangLevering() {
  $('#bestellingen').querySelectorAll('[data-levering]').forEach((k) => k.addEventListener('click', async () => {
    const ref = k.dataset.levering, doe = k.dataset.doe;
    if (doe === 'niet' && !confirm('Is het pakket niet aangekomen? De winkel krijgt dan bericht.')) return;
    k.disabled = true;
    try {
      if (doe === 'code') { const c = await api('/api/mode/bezorg/code', { ref }); k.previousElementSibling.textContent = 'Uw bezorgcode is ' + c.bezorgcode + '. Geef hem pas als u het pakket in handen hebt.'; k.disabled = false; return; }
      await api('/api/mode/bezorg/ontvangst', { ref, goed: doe === 'goed' });
      meld(doe === 'goed' ? 'Uw bestelling staat op ontvangen.' : 'De winkel weet dat uw pakket er niet is.');
    } catch (e) { meld(e.message); }
    tekenBestellingen();
  }));
}
