'use strict';
const T = require('../tijdzone');
const postenVan = require('./posten'), { hash } = require('./betaalregeling-beeld');
const fout = (error, status = 400) => ({ error, status });
module.exports = ({ vind, save, nu, inBundel }) => {
  function beeld(f) {
    const datum = T.datumIn(nu());   // de Nederlandse dag, net als de vervaldag en als de marketingbalie hem leest
    const alle = postenVan([f], f.verkoper.code, 'inkomend');
    const historie = f.herinneringen || [];
    const herbeoordelen = alle.some(p => p.regelingStand === 'herbeoordelen');
    const posten = alle.filter(p => p.soort !== 'terugbetaling' && p.kasBedrag > 0 && p.vervaldatum < datum && T.datumVan(p.vervaldatum, 'UTC') === p.vervaldatum)
      .map(p => ({ termijn: p.termijn || null, datum: p.vervaldatum, bedragMinor: Math.round(p.kasBedrag * 100) }));
    const bedragMinor = posten.reduce((som, p) => som + p.bedragMinor, 0);
    const reden = herbeoordelen ? 'Beoordeel eerst de gewijzigde betaalafspraak.' :
      !bedragMinor ? 'Er staat geen onbetwist vervallen bedrag open.' :
      historie.some(h => h.datum === datum) ? 'Voor deze factuur is vandaag al een herinnering vastgelegd.' :
      historie.length >= 200 ? 'Het bewaarlimiet van 200 herinneringen is bereikt.' : null;
    return { datum, bedragMinor, posten, historie, mogelijk: !reden, reden,
      let: 'Alleen onbetwiste vervallen bedragen volgens de factuur en betaalopgaven. Een herinnering is geen bankbewijs of incassomaatregel.' };
  }
  function voorbereiding(b) {
    const f = vind(b.factuurId);
    if (!f || f.documentSoort === 'creditnota') return fout('Geen oorspronkelijke factuur gevonden.', 404);
    if (!b.actor || !b.verkoperCode || f.verkoper.code !== b.verkoperCode) return fout('Deze factuur hoort niet bij deze bevoegde persoon en verkoper.', 403);
    const d = beeld(f); if (!d.mogelijk) return fout(d.reden, 409);
    if (!b.van || !b.naar || !b.contactVersie || typeof b.reden !== 'string' || !b.reden.trim() || b.reden.length > 500)
      return fout('Een gecontroleerde afzender, klantcontact en toelichting zijn nodig.');
    const extra = b.toelichting == null ? '' : b.toelichting;
    if (typeof extra !== 'string' || extra.length > 2000) return fout('De toelichting aan de klant mag maximaal 2000 tekens bevatten.');
    const geld = n => 'EUR ' + (n / 100).toFixed(2);
    const plan = { factuurId: f.id, nummer: f.nummer, actor: b.actor, datum: d.datum,
      van: b.van, naar: b.naar, bedragMinor: d.bedragMinor, posten: d.posten, reden: b.reden.trim(),
      onderwerp: 'Betalingsherinnering ' + f.nummer,
      tekst: ['Beste klant,', '', 'Volgens de administratie van ' + f.verkoper.naam + ' staat voor factuur ' + f.nummer +
        ' een onbetwist vervallen bedrag van ' + geld(d.bedragMinor) + ' open.',
        ...d.posten.map(p => (p.termijn ? 'Termijn ' + p.termijn : 'Factuur') + ', vervallen op ' + p.datum + ': ' + geld(p.bedragMinor) + '.'),
        '', 'Heeft u al betaald of klopt deze opgave niet? Laat het ons weten, zodat wij de administratie kunnen controleren.',
        ...(extra.trim() ? ['', extra.trim()] : []), '', 'Met vriendelijke groet,', f.verkoper.naam].join('\n') };
    if (plan.onderwerp.length > 160 || plan.tekst.length > 8000) return fout('De herinnering is te lang voor RTMail.');
    return { ok: true, plan, bronVersie: hash({ f, plan, contactVersie: b.contactVersie }), let: d.let };
  }
  function verstuur(b, bezorg) {
    if (typeof inBundel !== 'function' || !inBundel({ duurzaam: true })) return fout('Verzending vereist een duurzame opslagbundel.', 503);
    const p = voorbereiding(b); if (p.error) return p;
    if (!Object.hasOwn(b, 'akkoord') || b.akkoord !== true || b.bronVersie !== p.bronVersie) return fout('Controleer en bevestig het actuele herinneringsvoorbeeld.', 409);
    if (typeof bezorg !== 'function') return fout('RTMail is niet beschikbaar.', 503);
    const sleutel = 'factuurherinnering:' + hash({ id: p.plan.factuurId, dag: p.plan.datum });
    const m = bezorg({ van: p.plan.van, naar: p.plan.naar, onderwerp: p.plan.onderwerp, tekst: p.plan.tekst,
      soort: 'factuur-herinnering', bron: 'lid' }, sleutel);
    if (!m?.ok || !m.id) return m?.error ? m : fout('RTMail heeft geen ontvangst bevestigd.', 503);
    const f = vind(b.factuurId);
    const ontvangst = { id: m.id, berichtId: m.id, at: m.at, datum: p.plan.datum, actor: b.actor,
      van: m.van, naar: m.naar, bedragMinor: p.plan.bedragMinor, posten: p.plan.posten,
      reden: p.plan.reden, bronVersie: p.bronVersie, kanaal: 'rtmail', stand: 'intern-vastgelegd' };
    (f.herinneringen || (f.herinneringen = [])).push(ontvangst);
    save();
    return { ok: true, herinnering: ontvangst,
      let: 'Vastgelegd in RTMail. Dit bevestigt geen lezing, betaling of bezorging via externe e-mail.' };
  }
  return { herinnering: beeld, herinneringVoorbeeld: voorbereiding, herinneringInBundel: verstuur };
};
