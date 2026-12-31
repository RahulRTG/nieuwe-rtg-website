/* Kantoren, deel "rtgfactuur": een factuur van RTG aan een zaak als voldaan afboeken.
   Het werk staat in kern/facturatie/kantoorontvangst.js. Hier staat wie het mag: een mens
   op naam (kluisAuth), en niet voor een zaak waar die zelf werkt. */
'use strict';

module.exports = (ctx) => {
  const { app, kluisAuth, veilig, afdelingen, kern } = ctx;
  const tekst = (v, n) => String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n);
  const euro = c => '€ ' + (c / 100).toFixed(2).replace('.', ',');

  app.post('/api/office/pay/rtgfactuur/open', kluisAuth, (req, res) => veilig(res, () =>
    ({ ok: true, facturen: kern.facturatie.rtgFacturen() })));

  app.post('/api/office/pay/rtgfactuur', kluisAuth, (req, res) => veilig(res, async () => {
    const b = req.body || {}, m = /^user-(\d+)$/.exec(String(req.officeKey || ''));
    if (!m) return { status: 403, error: 'Log in met uw eigen RTG-account. Dit komt op uw naam.' };
    const eigen = zaak => (kern.accounts.staffPositions(Number(m[1])) || []).some(s => s.supplier_code === zaak)
      ? { status: 403, error: 'U werkt zelf bij deze zaak. Een collega boekt deze factuur af.' } : null;
    const reden = tekst(b.reden, 300);
    if (reden.length < 3) return { status: 400, error: 'Schrijf kort waarom u dit afboekt.' };
    const r = await kern.facturatie.boekRtg({ factuurId: b.factuurId, wat: b.wat, centen: b.centen, datum: b.datum,
      kenmerk: tekst(b.kenmerk, 120), reden, actor: kern.codenaamVan(req.officeKey), mag: eigen });
    if (r.error || r.herhaald) return r;
    const af = b.wat === 'voldaan';
    afdelingen.audit(req.officeKey, 'RTG-factuur ' + r.nummer + ' aan ' + r.zaak + (af ? ' afgeboekt als voldaan: ' : ' weer opengezet: ') + euro(r.centen) + ' (' + reden + ')');
    kern.notifySupplier(r.zaak, { icon: 'betalen', title: af ? 'Factuur van RTG voldaan' : 'Factuur van RTG staat weer open', alleenVoor: { staffId: null },
      body: af ? 'RTG heeft uw betaling van ' + euro(r.centen) + ' op factuur ' + r.nummer + ' ontvangen.'
        : 'Op factuur ' + r.nummer + ' staat weer ' + euro(r.centen) + ' open. RTG heeft de eerdere afboeking teruggedraaid.' });
    return r;
  }));
};
