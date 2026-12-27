'use strict';
const assert = require('node:assert/strict'), crypto = require('node:crypto');
module.exports = async () => {
  // Alleen de bestaande proefklok verzetten, geen echte factuurdatums overschrijven. De factuur draagt de dag van
  // het huis, dus zij wordt eerst geboekt, met een termijn van een dag; daarna is het hier drie dagen later. Langer
  // kan niet: een sessie in Werk OS duurt zeven dagen.
  const nu = await require('./ondernemen')({ DEMO_SUPPLIER: 'KIKUNOI' });
  const f = Object.create(nu, { herstart: { value: () => nu.herstart({ RTG_KLOK: '+3d' }) } });
  try {
    const v = await require('./ondernemen-verkoper')(f), projectId = await f.maakWerk('Herinneringsklant');
    const aangemeld = await f.api('/api/auth/register', { name: 'Test klant', email: 'klant-' + crypto.randomUUID() + '@example.test', password: 'Test-klant-123!',
      phone: '0612345678', geboortedatum: '1985-01-01', tier: 'rtg', pasApp: 'rtg' });
    assert.equal(aangemeld.status, 200, JSON.stringify(aangemeld.body)); const token = aangemeld.body.token;
    const adres = (await f.api('/api/member/rtmail/adres', {}, token)).body.adres;
    const klant = (await f.api('/api/bedrijf/klant', f.eigenaar.context)).body.klanten.find(k => k.naam === 'Herinneringsklant'); assert.ok(klant);
    const contact = { naam: 'Administratie', rol: 'Financiën', email: adres };
    const contactZet = async c => {
      const p = await f.api('/api/bedrijf/klant/contacten/beeld', { ...f.eigenaar.context, klantId: klant.id });
      return f.api('/api/bedrijf/klant/contacten/zet', { ...f.eigenaar.context, klantId: klant.id, versie: p.body.versie, contacten: [c], idem: crypto.randomUUID() });
    };
    assert.equal((await contactZet(contact)).status, 200);
    const factuur = (pad, b = {}) => f.api('/api/bedrijf/ondernemen/factuur/' + pad, { ...f.eigenaar.context, projectId, ...b });
    const regels = { betaaltermijn: 1, regels: [{ omschrijving: 'Workshop', aantal: 1, stukMinor: 12000, btw: 21 }] }, p = await factuur('voorbeeld', regels);
    assert.equal(p.status, 200); assert.equal((await factuur('boek', { ...regels, akkoord: true, bronVersie: p.body.bronVersie, idem: crypto.randomUUID() })).status, 200);
    await f.herstart();
    return { f, v, projectId, contact, contactZet, klantId: klant.id, factuur, klant: { token, adres },
      inbox: async () => (await f.api('/api/member/rtmail/inbox', {}, token)).body.berichten.filter(m => m.soort === 'factuur-herinnering') };
  } catch (e) { await f.sluit(); throw e; }
};
