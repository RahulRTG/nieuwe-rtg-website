/* DE KLACHTEN DIE OPENSTAAN -- de rij van de Ledenbalie, bij
   /api/office/service/klachten (server/kern/ledenbalie-klacht.js).

   Een klacht stond tot 30 december 2026 alleen in het dossier van dat ene lid:
   wie hem niet opzocht, zag hem niet. Hier staan ze allemaal, de oudste eerst,
   ook wat een lid zelf indiende en waar een lid het niet mee eens is. Een besluit
   vraagt uitleg, want het lid leest die. Een bezwaar beoordeelt een ander dan
   wie het eerste besluit nam; de server houdt dat tegen, het scherm zegt het.

   Gebruik: RTGKlachtenrij({ api, balieApi, meld, esc }).laad(element). */
window.RTGKlachtenrij = function (o) {
  'use strict';
  const { api, balieApi, meld, esc } = o;

  const euro = n => '\u20AC\u00A0' + Number(n || 0).toFixed(2).replace('.', ',');
  /* Een verblijf dat via RTG is betaald: het geld wacht op dit besluit. */
  function geldvak(k) {
    const g = k.geld;
    if (k.over && k.over.kant === 'host') return '<p class="stil">Klacht van de verhuurder. Het geld van dit verblijf loopt gewoon door: RTG houdt geen borg en trekt niets af bij de gast.</p>';
    if (!g) return '';
    const terugVak = max => '<div class="taakrij"><input class="veld" data-terug type="number" inputmode="decimal" min="0" max="' + max + '" step="0.01" aria-label="Terug naar de gast in euro" placeholder="Terug in euro">' +
      '<button class="knop" type="button" data-klachtgeld="' + esc(k.id) + '">Betaal terug en sluit</button></div>';
    if (!g.vast && g.hooguit) return '<p class="stil">De verhuurder kreeg ' + euro(g.naarHost) + ' al. Geeft u de gast geld terug, dan betaalt RTG dat meteen, hooguit ' + euro(g.hooguit) + ', en houdt het in op de volgende uitbetalingen van de verhuurder.</p>' + terugVak(g.hooguit);
    if (!g.vast) return '<p class="stil">Betaald: ' + euro(g.betaald) + '. Er staat niets meer vast: ' + euro(g.naarHost) + ' ging naar de verhuurder, ' + euro(g.terug) + ' terug naar de gast.</p>';
    return '<p class="stil">' + euro(g.vast) + ' staat vast tot uw besluit. Vul in hoeveel de gast terugkrijgt; de rest is voor de verhuurder, vanaf 1 dag na vertrek. Sluit u de klacht zonder bedrag, dan krijgt de verhuurder alles.</p>' + terugVak(g.vast);
  }

  function regel(k) {
    const id = esc(k.id);
    const kop = '<strong>' + (k.bezwaar ? 'Bezwaar' : 'Klacht') + '</strong> · ' + esc(k.codenaam || 'onbekend') +
      (k.over ? ' · ' + esc(k.over.titel) : ' · ' + esc(k.soort)) + ' · ' + (k.dagen ? k.dagen + (k.dagen === 1 ? ' dag' : ' dagen') : 'vandaag') +
      (k.status === 'in behandeling' ? ' · in behandeling' : '');
    const inhoud = '<p class="stil">' + esc(k.tekst) + '</p>' + (k.bezwaar
      ? '<p class="stil">Eerste besluit: ' + esc(k.bezwaar.eersteUitleg || k.bezwaar.eersteBesluit) + '</p>' +
        '<p class="stil">Het lid is het er niet mee eens: ' + esc(k.bezwaar.tekst) + '</p>' : '');
    const knop = (st, naam, stil) => '<button class="knop' + (stil ? ' stil' : '') + '" type="button" data-klacht="' + id + '" data-stand="' + st + '">' + naam + '</button>';
    return '<div class="betaal-waarschuwing" data-klachtrij="' + id + '">' + kop + inhoud + (k.nietVoorU
      ? '<p class="stil">U nam het eerste besluit. Een andere medewerker bekijkt dit bezwaar.</p>'
      : '<input class="veld" maxlength="500" data-uitleg aria-label="Uitleg voor het lid" placeholder="Uitleg voor het lid">' + geldvak(k) +
        '<div class="taakrij">' + (k.status === 'open' ? knop('in behandeling', 'Ik pak dit op', true) : '') +
          knop('opgelost', 'Opgelost') + knop('gesloten', 'Afwijzen', true) + '</div>') + '</div>';
  }

  async function laad(el) {
    if (!el) return;
    try {
      const d = await api('service/klachten');
      el.innerHTML = d.klachten.length ? d.klachten.map(regel).join('') : '<div class="leeg">Er staan geen klachten open.</div>';
      if ((d.geldTaken || []).length) el.insertAdjacentHTML('beforeend', '<p><strong>Geld dat blijft staan</strong></p>' + d.geldTaken.map(t =>
        '<div class="betaal-waarschuwing" data-geldtaak="' + esc(t.ref) + '"><strong>' + euro(t.bedrag) + '</strong> · ' + esc(t.verblijf) + ' · ' + esc(t.ref) +
        '<p class="stil">' + (t.kant === 'voorschot' ? 'RTG betaalde dit aan de gast en houdt het in op de volgende uitbetalingen van de verhuurder.' + (t.hostWeg ? ' De verhuurder heeft geen account meer; leg het voor aan de afdeling geld.' : '')
          : 'De ' + esc(t.kant) + ' heeft geen account meer, dus RTG kan dit niet overboeken. Leg het voor aan de afdeling geld en noem het nummer.') + '</p></div>').join(''));
      el.querySelectorAll('button[data-klacht]').forEach(b => b.addEventListener('click', async () => {
        const veld = b.closest('[data-klachtrij]').querySelector('[data-uitleg]');
        b.disabled = true;
        try {
          await balieApi('klacht/status', { klachtId: b.dataset.klacht, status: b.dataset.stand, uitleg: veld.value });
          meld('Vastgelegd op uw naam; het lid krijgt bericht.');
          laad(el);
        } catch (e) { b.disabled = false; meld(e.message); }
      }));
      el.querySelectorAll('button[data-klachtgeld]').forEach(b => b.addEventListener('click', async () => {
        const rij = b.closest('[data-klachtrij]'), veld = rij.querySelector('[data-terug]');
        if (veld.value === '') { meld('Vul in hoeveel de gast terugkrijgt.'); veld.focus(); return; }
        b.disabled = true;
        try {
          const d = await api('service/klacht/geld', { klachtId: b.dataset.klachtgeld, terug: veld.value, uitleg: rij.querySelector('[data-uitleg]').value });
          meld(d.zelfRegelen ? 'De gast heeft geen account meer. ' + euro(d.terug) + ' staat hieronder als taak.' : euro(d.terug) + ' terug naar de gast. Beide kanten krijgen bericht.');
          laad(el);
        } catch (e) { b.disabled = false; meld(e.message); }
      }));
    } catch (e) { el.innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; }
  }
  return { laad };
};
