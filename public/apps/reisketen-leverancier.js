/* Reisonderdelen in de bestaande leverancierswerkplek. De API projecteert
   uitsluitend eigen opdrachten; een verklaring verandert geen andere bron. */
(function (w) {
  'use strict';
  function n(tag, tekst, klasse) {
    const el = document.createElement(tag);
    if (tekst != null) el.textContent = tekst;
    if (klasse) el.className = klasse;
    return el;
  }
  function mount(host, api) {
    if (!host) return;
    const generatie = (host._reisOpdrachtGeneratie || 0) + 1; host._reisOpdrachtGeneratie = generatie;
    const actueel = () => host.isConnected && host._reisOpdrachtGeneratie === generatie;
    const status = n('p', 'Uw reisopdrachten laden…', 'ds-meta'); status.setAttribute('role', 'status');
    const lijst = n('div', null, 'ds-velden');
    const ververs = n('button', 'Reisopdrachten controleren', 'ds-knop ds-knop--stil'); ververs.type = 'button';
    let bezig = false, onzeker = false, beeld = null;
    host.replaceChildren(n('h3', 'Eigen reisopdrachten', 'ds-titel'),
      n('p', 'Lokale kwalificatieproef. Leg alleen uw eigen acceptatie, weigering of levering vast, met een bronreferentie uit uw administratie.', 'ds-meta'), status, lijst, ververs);
    function slot(v) {
      bezig = v; ververs.disabled = v;
      lijst.querySelectorAll('button').forEach(b => { b.disabled = v || onzeker; });
    }
    /* Wat iemand al intypte, hoort bij de opdracht en niet bij de tekening. */
    const sleutel = vak => vak.dataset.reisref + ' ' + vak.dataset.reisopdracht;
    function concepten() {
      const uit = new Map();
      lijst.querySelectorAll('[data-reisopdracht]').forEach(vak => {
        const veld = vak.querySelector('[name="bewijsRef"]');
        if (veld && (veld.value || veld === document.activeElement)) uit.set(sleutel(vak), { tekst: veld.value, focus: veld === document.activeElement });
      });
      return uit;
    }
    function zetTerug(bewaard) {
      lijst.querySelectorAll('[data-reisopdracht]').forEach(vak => {
        const veld = vak.querySelector('[name="bewijsRef"]'), was = bewaard.get(sleutel(vak));
        if (!veld || !was) return;
        veld.value = was.tekst; if (was.focus) veld.focus();
      });
    }
    /* Een update van de zaak controleert op de achtergrond. Is er niets veranderd,
       dan blijft het scherm staan; loopt er een besluit, dan gaat dat voor. */
    async function laden(stil) {
      if (bezig || (stil && onzeker)) return;
      if (!stil) slot(true);
      try {
        const r = await api('opdrachten', {});
        if (!actueel() || (stil && (bezig || onzeker))) return;
        const nieuw = JSON.stringify(r.reizen || []);
        if (stil && nieuw === beeld) return;
        const bewaard = stil ? concepten() : new Map();
        beeld = nieuw; onzeker = false; lijst.replaceChildren();
        (r.reizen || []).forEach(reis => (reis.opdrachten || []).forEach(p => lijst.appendChild(teken(reis, p))));
        zetTerug(bewaard);
        status.textContent = lijst.children.length ? 'Alleen opdrachten voor uw eigen organisatie.' : 'Er zijn geen reisopdrachten voor uw organisatie.';
      } catch (e) { if (actueel() && !(stil && bezig)) { beeld = null; lijst.replaceChildren(); status.textContent = e.message || 'Controleren lukt nu niet.'; } }
      finally { if (!stil && actueel()) slot(false); }
    }
    host._opdrachtControle = () => laden(true);
    function teken(reis, p) {
      const vak = n('section', null, 'ds-velden'); vak.dataset.reisopdracht = p.id; vak.dataset.reisref = reis.ref;
      vak.append(n('h4', p.wat, 'ds-titel'), n('p', 'Opdrachtgever: ' + reis.verkoper.naam + ' · bron: ' + p.productRef, 'ds-meta'));
      const stand = n('p', p.status, 'ds-meta'); stand.dataset.opdrachtStatus = ''; vak.appendChild(stand);
      if (p.moment) vak.appendChild(n('p', 'Eigen programmamoment: dag ' + p.moment.dag + ' · ' + p.moment.tijd +
        ' lokale bestemmingstijd · ' + p.moment.duurMinuten + ' minuten · daarna ' + p.moment.bufferMinuten + ' minuten overstaptijd.', 'ds-meta'));
      vak.appendChild(n('p', (p.annulering ? 'Verschuldigd na annulering: ' : 'Verschuldigd bij levering: ') + new Intl.NumberFormat(document.documentElement.lang || 'nl', {
        style: 'currency', currency: p.valuta || 'EUR'
      }).format(p.verschuldigdCenten / 100), 'ds-meta'));
      if (p.bewijsRef) vak.appendChild(n('p', 'Bronreferentie: ' + p.bewijsRef, 'ds-meta'));
      const nee = p.annulering;
      if (nee) vak.appendChild(n('p', { vervallen: 'Deze opdracht is geannuleerd voordat u hem aanvaardde.',
        gehouden: 'Deze opdracht is geannuleerd. Het bedrag hierboven blijft staan.', aanvaard: 'Deze opdracht is geannuleerd met de lagere vergoeding.',
        voorgesteld: 'Deze opdracht is geannuleerd. Het reisbureau vraagt u ' + new Intl.NumberFormat(document.documentElement.lang || 'nl', { style: 'currency', currency: 'EUR' })
          .format(nee.verminderingCenten / 100) + ' minder te rekenen.' }[nee.stand], 'ds-meta'));
      const acties = nee ? (nee.stand === 'voorgesteld' ? [['aanvaard-vermindering', 'Aanvaard lagere vergoeding'], ['houd-bedrag', 'Houd vast aan het hele bedrag']] : [])
        : reis.status === 'herstel-vereist' ? [] : p.status === 'aangevraagd'
        ? [['accepteer', 'Accepteer eigen onderdeel'], ['weiger', 'Weiger eigen onderdeel']]
        : p.status === 'bevestigd' ? [['lever', 'Leg eigen levering vast']] : [];
      if (acties.length) {
        const label = n('label', null, 'ds-veldlabel'), bron = n('input', null, 'ds-invoer');
        bron.name = 'bewijsRef'; bron.maxLength = 160;
        label.append(n('span', 'Bronreferentie van dit besluit of deze levering'), bron); vak.appendChild(label);
        acties.forEach(([besluit, tekst]) => {
          const b = n('button', tekst, 'ds-knop ds-knop--stil'); b.type = 'button'; b.dataset.opdrachtBesluit = besluit;
          b.addEventListener('click', async () => {
            if (bezig || onzeker) return;
            if (!bron.value.trim()) { status.textContent = 'Vul eerst de bronreferentie uit uw administratie in.'; bron.focus(); return; }
            slot(true);
            try {
              await api('opdracht/besluit', { ref: reis.ref, versie: reis.versie, onderdeel: p.id,
                besluit, bewijsRef: bron.value.trim(), idem: crypto.randomUUID() });
              if (!actueel()) return;
              slot(false); await laden();
            } catch (e) {
              if (!actueel()) return;
              beeld = null; lijst.replaceChildren();
              onzeker = !e.status || e.status >= 500;
              status.textContent = (e.message || 'De verbinding is onderbroken.') + (onzeker
                ? ' Uitkomst onbekend. Controleer eerst uw opdrachten; er wordt niet opnieuw verstuurd.'
                : ' Controleer de actuele opdracht.');
              slot(false);
            }
          }); vak.appendChild(b);
        });
      }
      return vak;
    }
    ververs.addEventListener('click', () => laden()); laden();
  }
  w.RTGReisketenLeverancier = { mount };
})(window);
