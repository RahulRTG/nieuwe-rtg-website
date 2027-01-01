'use strict';
/* MIJN MALL, het deel ZENDINGEN: vracht volgen met de volgcode van de vervoerder.

   Zonder account ziet iemand met een geldige code waar de zending is, en meer niet.
   Met een account wordt zij gekoppeld: dan staat zij hier, komt er bericht bij elke
   stap, en kan de ontvanger weigeren of schade melden (server/kern/vracht-ontvanger.js).
   Wie betaalt of vergoedt staat hier nergens: dat is tussen ontvanger en vervoerder.
   `$`, `api`, `esc`, `meld` uit ./mijnmall.js. */
window.RTGVracht = (() => {
  const STAND = { onderweg: 'Onderweg', douane: 'Bij de douane', aangekomen: 'Aangekomen, wordt nog bezorgd', afgeleverd: 'Afgeleverd',
    geweigerd: 'Geweigerd', retour: 'Terug naar de afzender' };
  const MET = { lucht: 'Vliegtuig', zee: 'Zeeschip', binnenvaart: 'Binnenschip', weg: 'Vrachtwagen', spoor: 'Trein' };
  const wanneer = (v) => new Date(v).toLocaleString(document.documentElement.lang || undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  let lid = false;

  function kaart(z) {
    const w = z.weigering, knop = (doe, label) => '<button class="knop stil" type="button" data-doe="' + doe + '">' + label + '</button>';
    const antwoord = (t) => (t ? '<br><b>Antwoord van de vervoerder:</b> ' + esc(t) : '<br>De vervoerder heeft nog niet geantwoord.');
    const beantwoord = (w && w.antwoord) || (z.schade || []).some((s) => s.antwoord);
    return '<div class="kaart" data-zending="' + esc(z.ref) + '"><h3>' + esc(z.inhoud || 'Zending ' + z.ref) + '</h3>' +
      '<p class="meta">' + esc((z.vervoerder ? z.vervoerder + ' · ' : '') + z.ref + ' · ' + z.colli + ' colli') + '</p>' +
      '<p class="oms"><b>' + esc(STAND[z.status] || z.status) + '</b>' +
        (['onderweg', 'douane', 'aangekomen'].includes(z.status) ? ' &middot; verwacht rond ' + esc(z.eta) : '') + '</p>' +
      '<div class="vakjes">' + z.etappes.map((e) => '<span class="vak' + (e.status === 'klaar' ? ' heeft' : '') + '">' +
        esc((MET[e.modaliteit] || e.modaliteit) + ': ' + e.van + ' naar ' + e.naar) + (e.status === 'klaar' ? ' &#10003;' : e.status === 'bezig' ? ' (nu)' : '') + '</span>').join('') + '</div>' +
      (w ? '<p class="oms ruim"><b>Geweigerd:</b> ' + esc(w.reden) + antwoord(w.antwoord) + '</p>' : '') +
      (z.schade || []).map((s) => '<p class="oms ruim"><b>Uw schademelding:</b> ' + esc(s.tekst) + antwoord(s.antwoord) + '</p>').join('') +
      '<details class="ruim"><summary class="meta">Wat er gebeurde</summary>' +
        z.gebeurtenissen.map((g) => '<p class="meta">' + esc(wanneer(g.at)) + ' &middot; ' + esc(g.tekst) + '</p>').join('') + '</details>' +
      (lid ? '<div class="rij">' + (z.magSchade ? knop('schade', 'Schade melden') : '') + (z.magWeigeren ? knop('weiger', 'Zending weigeren') : '') +
        (beantwoord ? '<a class="knop stil" href="/apps/mijnmall.html?klachtover=vracht:' + encodeURIComponent(z.ref) + '#bestellingen">Klacht indienen bij RTG</a>' : '') +
        knop('los', 'Niet meer volgen') + '</div>'
        : '<p class="oms ruim">Met een RTG-account krijgt u bericht bij elke stap en kunt u schade melden of weigeren.</p>') + '</div>';
  }

  const VRAAG = { schade: ['Wat is er kapot of wat ontbreekt?', 'Schade melden', 'tekst'],
    weiger: ['Waarom neemt u de zending niet aan? Zij staat dan stil tot de vervoerder antwoordt.', 'Zending weigeren', 'reden'] };
  function vorm(box, ref, doe) {
    const oud = box.querySelector('form'); if (oud) oud.remove();
    const [uitleg, label, veld] = VRAAG[doe], id = RTGId('vracht');
    box.insertAdjacentHTML('beforeend', '<form class="ruim"><label class="oms" for="' + id + '">' + esc(uitleg) + '</label>' +
      '<div class="rij"><textarea class="veld groei" id="' + id + '" rows="3" maxlength="' + (doe === 'weiger' ? 300 : 600) + '" required></textarea></div>' +
      '<div class="rij"><button class="knop" type="submit">' + label + '</button><button class="knop stil" type="button" data-dicht>Sluiten</button></div></form>');
    const f = box.querySelector('form');
    f.querySelector('[data-dicht]').addEventListener('click', () => f.remove());
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const k = f.querySelector('[type=submit]'); k.disabled = true;
      try { await api('/api/vracht/' + doe, { ref, [veld]: f.querySelector('textarea').value.trim() }); meld('Verstuurd. De vervoerder krijgt bericht.'); await bij(); }
      catch (x) { meld(x.message); k.disabled = false; }
    });
    f.querySelector('textarea').focus();
  }

  function toon(zendingen) {
    $('#zendingenLijst').innerHTML = zendingen.map(kaart).join('') || (lid ? '<div class="leeg">U volgt nu geen zending.</div>' : '');
    document.querySelectorAll('[data-zending] [data-doe]').forEach((k) => k.addEventListener('click', async () => {
      const box = k.closest('[data-zending]'), ref = box.dataset.zending;
      if (k.dataset.doe !== 'los') { vorm(box, ref, k.dataset.doe); return; }
      if (!confirm('Deze zending niet meer volgen? U krijgt dan geen berichten meer.')) return;
      try { await api('/api/vracht/los', { ref }); await bij(); } catch (e) { meld(e.message); }
    }));
  }
  async function laad() {
    try {
      const antwoord = await api('/api/vracht/mijn', {});
      if (!antwoord || !Array.isArray(antwoord.zendingen)) {
        throw new Error('Uw zendingen konden niet worden geladen. Probeer het opnieuw.');
      }
      toon(antwoord.zendingen);
    }
    catch (e) { $('#zendingenLijst').innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; }
  }
  // de zending is ook een regel in de lijst hierboven, met de klachtknop
  const bij = async () => { await laad(); await tekenBestellingen(); };

  async function start(metAccount) {
    lid = metAccount;
    $('#zendingen').innerHTML = '<form class="kaart"><label class="meta" for="vrachtCode">Volgcode</label>' +
      '<div class="rij"><input class="veld groei" id="vrachtCode" autocomplete="off" spellcheck="false" maxlength="100" placeholder="VRT-..." required>' +
      '<button class="knop" type="submit">Volgen</button></div></form><div id="zendingenLijst"></div>';
    $('#zendingen form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const veld = $('#vrachtCode'), k = e.target.querySelector('button'); k.disabled = true;
      try {
        const code = veld.value.trim();
        if (lid) { await api('/api/vracht/koppel', { code }); veld.value = ''; meld('U volgt deze zending. U krijgt bericht bij elke stap.'); await bij(); }
        else toon([(await api('/api/vracht/volg', { code })).zending]);
      } catch (x) { meld(x.message); }
      k.disabled = false;
    });
    if (lid) await laad();
    if (location.hash === '#vracht') $('#vracht').scrollIntoView({ block: 'start' });
  }
  return { start };
})();
