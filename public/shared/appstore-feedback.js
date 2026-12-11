(function () {
  'use strict';
  async function open(vak, c) {
    const { api, esc, sleutel, uitgever, versies, meld } = c;
    vak.hidden = false;
    const prefix = uitgever || '/api/appstore';
    try {
      const d = await api(prefix + '/feedback', { sleutel });
      vak.innerHTML = '<h3>Van melding naar verbetering</h3><p class="sub">Alleen de tekst die je hier deelt gaat naar de uitgever. RTG deelt geen accountgegevens of andere dossiers.</p>' +
        (d.meldingen.length ? d.meldingen.map(f => '<article class="scheiding-s" data-melding="' + esc(f.id) + '">' +
          '<h4>' + esc(f.titel) + '</h4><p>' + esc(f.stand) + (f.oplossing && f.oplossing.versie ? ' · versie ' + esc(f.oplossing.versie) : '') + '</p>' +
          f.berichten.map(b => '<p><b>' + esc(b.van) + '</b> · ' + esc(b.tekst) + '</p>').join('') +
          '<label>Reactie<textarea class="veld vol-tekst" data-reactie maxlength="4000"></textarea></label>' +
          (uitgever ? '<label>Oplossing<select class="veld" data-versie><option value="">Onderzoek loopt</option>' +
            '<option value="afwijzen">Onderbouwd afwijzen</option>' + (versies || []).filter(v => v.status === 'gepubliceerd').map(v =>
              '<option value="' + esc(v.id) + '">Gepubliceerde versie ' + esc(v.versie) + '</option>').join('') + '</select></label>' +
            (f.stand !== 'bevestigd' ? '<button class="knop" type="button" data-antwoord>Antwoord delen</button>' : '')
            : '<div class="rij">' + (f.stand === 'wacht-op-melder' ? '<button class="knop" type="button" data-terug="ja">Uitkomst bevestigen</button>' : '') +
              '<button class="knop stil" type="button" data-terug="nee">' + (f.stand === 'bevestigd' ? 'Heropenen' : 'Aanvullen') + '</button>' +
              '<button class="knop stil" type="button" data-hulp>' + (f.serviceId ? 'RTG-zaak volgen' : 'Vraag RTG om hulp') + '</button></div><div data-service></div>') + '</article>').join('') : '<p>Er zijn nog geen meldingen.</p>') +
        (!uitgever && c.kanMelden !== false ? '<form data-nieuw><h4>Deel een probleem of verbetervoorstel</h4>' +
          '<label>Titel<input class="veld vol" name="titel" required minlength="3" maxlength="120"></label>' +
          '<label>Wat verwachtte je, wat gebeurde er en hoe is het te controleren?<textarea class="veld vol-tekst" name="inhoud" required minlength="10" maxlength="4000"></textarea></label>' +
          '<label><input type="checkbox" name="delen" required> Ik deel deze tekst met de uitgever.</label><button class="knop" type="submit">Melding delen</button></form>' : '');
      const voer = async (pad, data) => {
        try { const r = await api(pad, { sleutel, ...data }); meld(r.serviceId ? 'RTG Service: ' + r.serviceId : 'Opgeslagen.'); await open(vak, c); }
        catch (e) { meld(e.message); }
      };
      const form = vak.querySelector('[data-nieuw]');
      if (form) {
        const verzoekId = crypto.randomUUID();
        form.addEventListener('submit', e => { e.preventDefault(); voer(prefix + '/feedback/meld', {
          titel: form.elements.titel.value, inhoud: form.elements.inhoud.value, delen: form.elements.delen.checked, verzoekId }); });
      }
      for (const f of d.meldingen) {
        const box = [...vak.querySelectorAll('[data-melding]')].find(x => x.dataset.melding === f.id);
        const data = () => ({ id: f.id, revisie: f.revisie, inhoud: box.querySelector('[data-reactie]').value });
        const antwoord = box.querySelector('[data-antwoord]');
        if (antwoord) antwoord.addEventListener('click', () => {
          const keuze = box.querySelector('[data-versie]').value;
          voer(prefix + '/feedback/antwoord', { ...data(), versieId: keuze === 'afwijzen' ? null : keuze || null, afwijzen: keuze === 'afwijzen' });
        });
        box.querySelectorAll('[data-terug]').forEach(b => b.addEventListener('click', () => voer(prefix + '/feedback/terug', { ...data(), akkoord: b.dataset.terug === 'ja' })));
        const hulp = box.querySelector('[data-hulp]');
        if (hulp) hulp.addEventListener('click', async () => {
          try {
            const r = await api(prefix + '/feedback/hulp', { sleutel, id: f.id });
            const d = await api('/api/service/zaak', { id: r.serviceId });
            const z = d.zaak, plek = box.querySelector('[data-service]');
            plek.innerHTML = '<h4>RTG Service · ' + esc(z.id) + '</h4><p>' + esc(z.standNaam || z.stand) + '</p>' +
              z.tijdlijn.filter(b => b.tekst).map(b => '<p>' + esc(b.tekst) + '</p>').join('') +
              '<p>Deze zaak volgt de afhandeling bij RTG. De productmelding hierboven houdt haar eigen uitkomst.</p>';
          } catch (e) { meld(e.message); }
        });
      }
    } catch (e) { vak.textContent = e.message; }
  }
  window.RTGAppstoreFeedback = { open };
})();
