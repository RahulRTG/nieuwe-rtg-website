(function () {
  'use strict';
  const K = window.RTGWerk, C = window.RTGWerkModuleContext, e = K.esc;
  const geld = (n, p) => window.RTGWorkOndernemenUI.geld(n, p.geld);
  const veld = (naam, tekst, waarde = '') => '<label>' + tekst + '<input class="veld" type="number" min="0" step="0.01" name="' + naam + '" value="' + e(waarde) + '" required></label>';
  function begin(p, stap) { return '<form data-on-aanpassing="' + stap + '" data-project="' + e(p.id) + '" data-versie="' + p.versie + '">'; }
  function eind(tekst) {
    return '<label>Reden of vastgelegd klantakkoord<textarea class="veld" name="toelichting" maxlength="500" required></textarea></label>' +
      '<label><input name="akkoord" type="checkbox" required> Ik heb de gegevens gecontroleerd en bevestig deze handeling.</label>' +
      '<button class="knop" type="submit">' + tekst + '</button><p role="status" data-on-aanpassing-uit></p></form>';
  }
  function budget(p) {
    const b = p.budget; if (!b) return '';
    if (!b.ondersteund) return '<p>Projectbudgetten zijn hier op EUR aangesloten.</p>';
    return '<details><summary>Budget en kostenverwachting</summary><dl class="ds-on-cijfers">' + [
      ['Vastgesteld budget', b.bedragMinor], ['Goedgekeurde of betaald genoteerde uitgaven', b.goedgekeurdeUitgavenMinor],
      ['Uitgaven in afwachting', b.wachtendeUitgavenMinor], ['Nog niet gedekte leveranciersafspraken', b.ongedekteVerplichtingenMinor],
      ['Bekende kostenbasis', b.bekendeBasisMinor], ['Verwacht totaal op actuele bronnen', b.totaalVerwachtMinor], ['Budgetruimte', b.ruimteMinor]
    ].map(([label, n]) => '<div><dt>' + e(label) + '</dt><dd>' + e(geld(n, p)) + '</dd></div>').join('') + '</dl><p>' + e(b.let) + '</p>' +
      (b.verwachting && !b.verwachtingActueel ? '<p>De kosten zijn gewijzigd. Controleer en bevestig uw aanvullende verwachting opnieuw.</p>' : '') +
      (p.afspraak.magWijzigen && !['afgerond', 'geannuleerd'].includes(p.stand) ? begin(p, 'budget') + '<input type="hidden" name="kostenBron" value="' + e(b.kostenBron) + '">' +
        veld('budget', 'Budget in EUR', b.bedragMinor === null ? '' : b.bedragMinor / 100) +
        veld('resterend', 'Nog te verwachten kosten bovenop de bekende basis in EUR', b.verwachting ? b.verwachting.resterendMinor / 100 : '') +
        eind('Budget en verwachting bevestigen') : '') +
      '<h4>Budgethistorie</h4>' + (b.historie.length ? '<ol>' + b.historie.map(h => '<li>' + e(geld(h.van.budgetMinor, p)) + ' → ' + e(geld(h.budgetMinor, p)) +
        ' · ' + e(h.verwachting.reden) + ' · ' + e(h.verwachting.at) + '</li>').join('') + '</ol>' : '<p>Nog geen vastgelegde budgetwijzigingen.</p>') + '</details>';
  }
  function afspraak(p) {
    const a = p.afspraak; if (!a) return '';
    const open = a.wijzigingen.find(r => r.stand === 'voorstel');
    return '<details><summary>Afspraak en meerwerk</summary><p>Geldende afspraak: ' + e(a.voorstel || 'Nog geen voorstel') + '</p>' +
      '<p>Een nieuw voorstel verandert de geaccepteerde afspraak pas na vastlegging van klantakkoord. U legt dit akkoord handmatig vast.</p>' +
      (open ? '<p>Open voorstel: ' + e(open.naar.voorstel) + ' · nieuw totaal ' + e(geld(open.naar.bedragMinor, p)) + '.</p>' +
        (a.magWijzigen ? begin(p, 'besluit') + '<input type="hidden" name="wijzigingId" value="' + e(open.id) + '">' +
          '<label>Besluit<select class="veld" name="besluit"><option value="wijziging-afwijzen">Voorstel afwijzen of intrekken</option>' +
          (a.wijzigbaar && open.voorstelVersie === p.versie ? '<option value="wijziging-akkoord">Klantakkoord vastleggen</option>' : '') + '</select></label>' + eind('Wijzigingsbesluit bevestigen') : '') :
        (a.magWijzigen && a.wijzigbaar ? begin(p, 'wijziging-voorstel') +
          '<label>Volledige nieuwe afspraak<textarea class="veld" name="omschrijving" maxlength="500" required>' + e(a.voorstel) + '</textarea></label>' +
          veld('bedrag', 'Nieuw totaalbedrag in ' + e(p.geld.valuta), p.geld.afgesprokenMinor / 10 ** p.geld.decimalen) + eind('Wijzigingsvoorstel vastleggen') :
          '<p>Wijzigen is beschikbaar bij bevestigd of ingepland werk, vóór factuur of betaalverzoek, met financiële goedkeuringsrechten.</p>')) +
      '<h4>Afspraakhistorie</h4>' + (a.wijzigingen.length ? '<ol>' + a.wijzigingen.map(h => '<li>' + e(h.stand) + ' · ' + e(h.van.voorstel) + ' (' + e(geld(h.van.bedragMinor, p)) + ') → ' +
        e(h.naar.voorstel) + ' (' + e(geld(h.naar.bedragMinor, p)) + ') · ' + e(h.reden) + (h.besluit ? ' · ' + e(h.besluit.toelichting) : '') + '</li>').join('') + '</ol>' : '<p>Nog geen wijzigingsvoorstellen.</p>') + '</details>';
  }
  document.getElementById('mLijst').addEventListener('submit', async ev => {
    const f = ev.target; if (!f.matches('[data-on-aanpassing]')) return;
    ev.preventDefault(); if (f.dataset.bezig) return;
    const geldig = C.binding(), v = Object.fromEntries(new FormData(f)), uit = f.querySelector('[data-on-aanpassing-uit]');
    const stap = f.dataset.onAanpassing === 'besluit' ? v.besluit : f.dataset.onAanpassing;
    const p = f.closest('[data-on-project]'), dec = Number(p.dataset.decimalen);
    const b = { projectId: f.dataset.project, versie: Number(f.dataset.versie), stap, toelichting: v.toelichting,
      akkoord: f.elements.akkoord.checked, ...(stap === 'budget' ? { budgetMinor: Math.round(Number(v.budget) * 100),
        resterendMinor: Math.round(Number(v.resterend) * 100), kostenBron: v.kostenBron } :
        stap === 'wijziging-voorstel' ? { omschrijving: v.omschrijving, bedragMinor: Math.round(Number(v.bedrag) * 10 ** dec) } : { wijzigingId: v.wijzigingId }) };
    const afdruk = JSON.stringify(b);
    if (f._afdruk !== afdruk) { f._idem = crypto.randomUUID(); f._afdruk = afdruk; }
    f.dataset.bezig = '1';
    try {
      const r = await K.api('/api/bedrijf/praktijk/stap', { ...b, idem: f._idem });
      if (!geldig() || !r.isActueel() || !f.isConnected) return;
      if (!r.body.ok) throw new Error(r.body.error || 'De wijziging is niet verwerkt.');
      K.meld('Wijziging vastgelegd.'); await window.RTGWerkModules.laad();
    } catch (err) { if (geldig() && f.isConnected) uit.textContent = err.message; }
    finally { delete f.dataset.bezig; }
  });
  window.RTGWorkAanpassing = { budget, afspraak };
})();
