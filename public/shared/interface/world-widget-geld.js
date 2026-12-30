/* De geldwidgets: uw eigen saldo en de stand van uw onderneming. Elk getal komt kant en
   klaar van de server; hier wordt niets geteld, geraden of aangevuld. Wat niet gemeten
   is, staat er niet. */
(function (w, d) {
  'use strict';
  function euro(n, cent) { return new Intl.NumberFormat(d.documentElement.lang || 'nl', { style: 'currency', currency: 'EUR', maximumFractionDigits: cent ? 2 : 0 }).format(n); }
  function saldo(j, h) {
    if (!Number.isFinite(j.saldo)) throw new Error('invalid-balance');
    var n = h.U.el('div', 'wd-money'); n.appendChild(h.copy('span', 'wd-muted', 'balance'));
    var amount = h.text('strong', '', '••••'); amount.translate = false; n.appendChild(amount); h.root.appendChild(n);
    var shown = false, toggle = h.button('show', function () { shown = !shown;
      amount.textContent = shown ? euro(j.saldo / 100, true) : '••••';
      toggle.textContent = h.T(shown ? 'hide' : 'show'); toggle.setAttribute('aria-pressed', String(shown)); }, 'wd-text-button');
    toggle.setAttribute('aria-pressed', 'false'); h.root.appendChild(toggle); h.root.appendChild(h.open());
  }
  function onderneming(j, h) {
    if (j.geen) { h.empty('zaakEmpty'); h.root.appendChild(h.open()); return; }
    if (!Array.isArray(j.cijfers)) throw new Error('invalid-business');
    h.root.appendChild(h.text('p', 'wd-muted', j.naam));
    j.cijfers.slice(0, 3).forEach(function (c) {
      if (!c.gemeten) { h.root.appendChild(h.text('p', 'wd-widget-empty', c.reden)); return; }
      h.row(c.eenheid === 'euro' ? euro(c.waarde) : String(c.waarde), c.label + (!c.vorige ? '' : ' · ' + h.T(c.vorige.procent === null ? 'zaakVorige' : 'zaakGroei')
        .replace('{p}', new Intl.NumberFormat(d.documentElement.lang || 'nl', { signDisplay: 'exceptZero' }).format(c.vorige.procent))
        .replace('{b}', euro(c.vorige.waarde)).replace('{d}', h.date(c.vorige.tot, { day: 'numeric', month: 'long' }))));
    });
    if (j.cijfers[0] && j.cijfers[0].let) h.root.appendChild(h.text('p', 'wd-muted', j.cijfers[0].let));
    var p = j.ploeg, b = j.personeelsbudget, v = j.voorraad;
    if (p && p.gemeten) h.row(h.T('zaakPloeg').replace('{n}', p.ingepland).replace('{t}', p.team),
      h.T(p.open === null ? 'zaakVerzuimOnbekend' : p.open ? 'zaakOpenDienst' : 'zaakPloegRond').replace('{n}', p.open));
    else if (p) h.root.appendChild(h.text('p', 'wd-muted', p.reden));
    if (b && b.gemeten) h.row(euro(b.gebruikt), b.budget ? h.T('zaakBudget').replace('{b}', euro(b.budget)).replace('{p}', new Intl.NumberFormat(d.documentElement.lang || 'nl').format(b.procent)) : h.T('zaakLoon'));
    if (v && v.delen.some(function (x) { return x.laag !== null; })) {
      h.row(h.T(v.laag ? 'zaakLaag' : 'zaakVoorraadGoed').replace('{n}', v.laag),
        v.delen.reduce(function (uit, x) { return uit.concat(x.laagRijen || []); }, []).slice(0, 3).map(function (x) { return x.naam; }).join(', '));
    }
    var open = j.debiteuren;
    if (open) {
      h.row(euro(open.bedrag, true), h.T('zaakOpen').replace('{n}', open.aantal).replace('{v}', open.vervallenAantal));
      if (open.vervallenAantal) {
        h.root.appendChild(h.copy('h4', '', 'zaakLaat'));
        open.posten.filter(function (p) { return p.dagenOver > 0; }).slice(0, 3).forEach(function (p) {
          h.row(euro(p.totaal, true), [p.nummer, h.T('zaakDagen').replace('{n}', p.dagenOver)].filter(Boolean).join(' · ')); });
      }
    }
    h.root.appendChild(h.open());
  }
  w.RTGWidgetGeld = function (soort, j, h) { (soort === 'geld' ? saldo : onderneming)(j, h); };
})(window, document);
