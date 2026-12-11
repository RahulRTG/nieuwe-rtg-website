/* Dossier in het bestaande Samenwerken-scherm. Geen eigen stijllaag. */
(function () {
  'use strict';
  const pending = new Map();
  function render(dossiers, uitnodigingen, canEdit, esc) {
    const veld = (naam, label, waarde, type) => '<label>' + label + '<input name="' + naam + '" type="' + (type || 'text') + '" value="' + esc(waarde || '') + '" required></label>';
    const tekst = (naam, label, waarde) => '<label>' + label + '<textarea name="' + naam + '" required>' + esc(waarde || '') + '</textarea></label>';
    const form = (d, actie, inhoud, knop) => '<form data-swd-form="' + actie + '" data-id="' + esc(d.id) + '" data-revisie="' + d.revisie + '">' + inhoud + '<button class="obtn primary" type="submit">' + knop + '</button><p role="status" data-swd-status></p></form>';
    let html = '<section class="card"><h2 class="tt-h">Productiedossiers</h2><p class="ds">Afspraken, opleveringen en facturen blijven onderscheiden. Een externe publicatie is hier een eigen verklaring.</p>';
    if (canEdit) for (const i of uitnodigingen || []) html += '<article class="mitem"><h3>Uitnodiging: ' + esc(i.titel) + '</h3>' + form(i, 'deelname', '<label>Keuze<select name="keuze"><option value="aanvaarden">Deelnemen</option><option value="afwijzen">Afwijzen</option></select></label>', 'Antwoord bevestigen') + '</article>';
    if (!dossiers.length) html += '<p>Aanvaard eerst een samenwerkingsvoorstel. Daarna legt u samen de productieafspraak vast.</p>';
    for (const d of dossiers) {
      const v = d.afspraak, l = d.leveringen.filter(x => v && x.versie === v.nummer).slice(-1)[0];
      const hidden = '<input type="hidden" name="versie" value="' + (v ? v.nummer : 0) + '"><input type="hidden" name="levering" value="' + (l ? l.nr : 0) + '">';
      const kies = (naam, label, huidig) => '<label>' + label + '<select name="' + naam + '">' + d.deelnemers.map(p => '<option value="' + esc(p.code) + '"' + (p.code === huidig ? ' selected' : '') + '>' + esc(p.naam) + '</option>').join('') + '</select></label>';
      html += '<details class="mitem"><summary>' + esc(d.titel || d.id) + ' · ' + esc(d.fase) + '</summary><p>Deelnemers: ' + d.deelnemers.map(p => esc(p.naam)).join(', ') + '</p>';
      if (v) html += '<h3>Afspraakversie ' + v.nummer + '</h3><p>' + esc(v.doel) + '</p><p>' + esc(v.afspraak) + '</p><p>Vergoeding: € ' + (v.bedragCenten / 100).toFixed(2) + '. Gebruik: ' + esc(v.gebruik.join(', ')) + '. Kanalen: ' + esc(v.kanalen) + '. Gebied: ' + esc(v.gebied) + '.</p><p>Credits: ' + esc(v.credits) + '</p><p>Bronverklaring: ' + esc(v.bronverklaring) + '</p><p>Akkoord: ' + v.akkoorden.length + ' van ' + d.deelnemers.length + ' partijen.</p><p>' + esc(v.exclusiviteit) + (v.tot ? ' Einddatum: ' + esc(v.tot) : ' Geen einddatum afgesproken.') + '</p>';
      html += '<p>Financieel: ' + esc(d.financieel.status) + '. ' + esc(d.financieel.reden || d.financieel.zegtNiet || '') + '</p><p>' + esc(d.gebruik.redenen.join(' ')) + '</p>';
      if (l) html += '<h3>Oplevering ' + l.nr + '</h3><p>' + esc(l.beschrijving) + '</p><a target="_blank" rel="noopener noreferrer" href="' + esc(l.bron) + '">Open aangeleverd werk</a><p>' + esc(l.besluit ? l.besluit.actie + ': ' + l.besluit.toelichting : 'Wacht op beoordeling') + '</p>';
      if (canEdit && d.vermogens.uitnodigen) html += form(d, 'uitnodigen', veld('code', 'Zaakcode extra deelnemer', ''), 'Uitnodigen') + (d.team.length ? '<p>Uitnodigingen: ' + d.team.map(p => esc(p.code + ': ' + p.status)).join(', ') + '</p>' : '');
      if (canEdit && d.vermogens.afspraak) html += '<details><summary>' + (v ? 'Nieuwe afspraakversie voorstellen' : 'Afspraak opstellen') + '</summary>' + form(d, 'afspraak',
        veld('doel', 'Gewenst resultaat', v && v.doel) + tekst('afspraak', 'Werk, planning, revisies en acceptatiecriteria', v && v.afspraak) +
        kies('uitvoerder', 'Verantwoordelijke uitvoerder / facturerende partij', v ? v.uitvoerder : d.deelnemers[0].code) + kies('beoordelaar', 'Beoordelaar / betalende partij', v ? v.beoordelaar : d.deelnemers[1].code) +
        veld('bedrag', 'Afgesproken totaal inclusief btw in euro (0 voor onbetaald)', v ? String(v.bedragCenten / 100) : '0', 'text') +
        veld('gebruik', 'Gebruik, gescheiden door komma: prive, portfolio, publicatie, commercieel, bewerking', v ? v.gebruik.join(', ') : 'prive') +
        veld('kanalen', 'Toegestane kanalen', v && v.kanalen) + veld('gebied', 'Gebied', v && v.gebied) +
        '<label>Einddatum gebruik, optioneel<input name="tot" type="date" value="' + esc(v && v.tot ? v.tot.slice(0, 10) : '') + '"></label>' +
        tekst('credits', 'Credits per bijdrage', v && v.credits) + tekst('bronverklaring', 'Bronnen en benodigde toestemmingen', v && v.bronverklaring) +
        veld('exclusiviteit', 'Exclusiviteit', v ? v.exclusiviteit : 'Geen exclusiviteit overeengekomen.'), 'Versie voorstellen') + '</details>';
      if (canEdit && d.vermogens.akkoord) html += form(d, 'akkoord', hidden + '<input type="hidden" name="hash" value="' + esc(v.hash) + '"><label><input name="bevestig" type="checkbox" required> Ik aanvaard deze volledige afspraakversie en verklaar dat mijn bijdrage de benodigde toestemmingen heeft.</label>', 'Deze versie aanvaarden');
      if (canEdit && d.vermogens.opleveren) html += form(d, 'opleveren', hidden + tekst('beschrijving', 'Wat is opgeleverd?', '') + veld('bron', 'HTTPS-verwijzing naar het werk', '', 'url'), 'Ter beoordeling opleveren');
      if (canEdit && d.vermogens.beoordelen) html += form(d, 'beoordelen', hidden + '<label>Besluit<select name="keuze"><option value="aanvaarden">Aanvaarden</option><option value="herzien">Herziening vragen</option></select></label>' + tekst('toelichting', 'Onderbouwing', ''), 'Beoordeling vastleggen');
      if (canEdit && d.vermogens.publicatie) html += form(d, 'publicatie', hidden + veld('bron', 'HTTPS-adres van de geplaatste uitvoering', '', 'url') + veld('kanaal', 'Kanaal', '') + '<label>Gebruik<select name="gebruik">' + v.gebruik.map(x => '<option>' + esc(x) + '</option>').join('') + '</select></label><label><input type="checkbox" name="bevestig" required> Ik verklaar dat deze uitvoering daar staat en binnen de afspraak valt. RTG plaatst hier niets namens mij.</label>', 'Plaatsing registreren');
      if (canEdit && d.vermogens.factuur) html += form(d, 'factureren', hidden + '<label><input type="checkbox" name="bevestig" required> Maak de factuur voor het afgesproken bedrag. Dit verplaatst geen geld.</label>', 'Factuur maken');
      if (canEdit && d.vermogens.intrekken) html += '<details><summary>Uitvoering blokkeren / betwisten</summary>' + form(d, 'intrekken', hidden + tekst('reden', 'Reden; externe kopieën en financiële verplichtingen blijven afzonderlijk te beoordelen', ''), 'Blokkeren') + '</details>';
      if (d.publicaties.length) html += '<h3>Geregistreerde plaatsingen</h3>' + d.publicaties.map(p => '<p>' + esc(p.kanaal + ' · ' + p.herkomst) + ' · <a target="_blank" rel="noopener noreferrer" href="' + esc(p.bron) + '">Bekijk plaatsing</a></p>').join('');
      if (canEdit) html += '<button class="obtn" type="button" data-swd-export="' + esc(d.id) + '">Dossier downloaden</button>';
      html += '<p class="ds">' + esc(d.gebruik.zegtNiet) + '</p></details>';
    }
    return html + '</section>';
  }
  function bind(el, API, herlaad, toast) {
    el.querySelectorAll('[data-swd-form]').forEach(form => form.addEventListener('submit', async e => {
      e.preventDefault(); const data = Object.fromEntries(new FormData(form));
      Object.assign(data, { id: form.dataset.id, actie: form.dataset.swdForm, revisie: Number(form.dataset.revisie) });
      for (const k of ['versie', 'levering']) if (k in data) data[k] = Number(data[k]);
      if ('bedrag' in data) { data.bedragCenten = Math.round(Number(data.bedrag.replace(',', '.')) * 100); delete data.bedrag; }
      if (data.actie === 'afspraak') data.gebruik = data.gebruik.split(',').map(x => x.trim()).filter(Boolean);
      data.bevestig = data.bevestig === 'on';
      const sig = JSON.stringify(data), key = data.id + ':' + data.actie;
      if (!pending.has(key) || pending.get(key).sig !== sig) pending.set(key, { sig, id: crypto.randomUUID() });
      data.idempotencyKey = pending.get(key).id;
      const knop = form.querySelector('button[type="submit"]'), status = form.querySelector('[data-swd-status]');
      knop.disabled = true; status.textContent = 'Bezig met vastleggen…';
      try { await API.call('/supplier/samenwerking/uitvoering', data); pending.delete(key); await herlaad(); }
      catch (err) { status.textContent = err.message; knop.disabled = false; }
    }));
    el.querySelectorAll('[data-swd-export]').forEach(b => b.addEventListener('click', async () => {
      try {
        const r = await API.call('/supplier/samenwerking/afschrift', { id: b.dataset.swdExport });
        const url = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' }));
        const a = document.createElement('a'); a.href = url; a.download = 'rtg-samenwerking.json'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (e) { toast(e.message); }
    }));
  }
  window.RTGSamenwerkingDossier = { render, bind };
})();
