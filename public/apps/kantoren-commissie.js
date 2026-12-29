/* DE COMMISSIE OP HET KANTOOR: wie aanvaardde de verkoopafspraak, wat staat open en
   waar moet een mens beslissen. Hoort bij de geld-regie in kantoren.html; de cijfers
   en de grenzen komen van de server (routes/kantoren/geld/commissie.js). */
window.rtgCommissie = async function (vak, o) {
  'use strict';
  const { api, esc, meld } = o;
  if (!vak) return;
  const eur = c => '€ ' + ((c || 0) / 100).toLocaleString(document.documentElement.lang || undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const opnieuw = () => window.rtgCommissie(vak, o);
  let d, z;
  try { [d, z] = await Promise.all([api('commissie'), api('commercie/zaakabonnementen')]); } catch (e) { vak.textContent = e.message; return; }
  const m = d.matrix, keuzes = d.behandelingen.map(b => '<option value="' + esc(b.id) + '">' + esc(b.naam) + '</option>').join('');
  const stand = c => { const v = z.vastgelegd.find(x => x.code === c); return c + ' · ' + (v ? (v.herkomst === 'organisatie' ? 'loopt via de organisatie' : ({ gratis: 'gratis', business: 'Business', 'business-lite': 'Business Lite' })[v.pas] || v.pas) : 'nog niet vastgelegd'); };
  const zaken = [...new Set([...z.opTerugval.codes, ...z.vastgelegd.map(v => v.code)])].sort();
  vak.innerHTML =
    '<p class="stil">Na akkoord van de zaak: gratis ondernemer ' + m.gratis.gratis + '%. Betaalde ondernemer ' + m.betaald.gratis + '% bij gratis leden en ' + m.betaald.betaald + '% bij betaalde leden.</p>' +
    '<p class="stil">' + (d.afspraken.length ? d.afspraken.length + (d.afspraken.length === 1 ? ' zaak' : ' zaken') + ' met een aanvaarde afspraak. ' : 'Nog geen zaak heeft de verkoopafspraak aanvaard. ') +
      'Nog in te houden: ' + eur(d.open.centen) + ' (' + d.open.aantal + (d.open.aantal === 1 ? ' verkoop' : ' verkopen') + ').</p>' +
    '<div class="rij ds-presentatie-velden-zonder-marge" id="comAbo"><label>Abonnement van een zaak <select id="comZaak">' +
      zaken.map(c => '<option value="' + esc(c) + '">' + esc(stand(c)) + '</option>').join('') + '</select></label>' +
      '<label>wordt <select id="comPas"><option value="gratis">Gratis</option><option value="business-lite">Business Lite (betaald)</option><option value="business">Business (betaald)</option></select></label>' +
      '<button class="knop stil" type="button" id="comAboZet">Leg het abonnement vast</button></div>' +
    d.afspraken.map(a => '<div class="rij ds-presentatie-velden-zonder-marge" data-comzaak="' + esc(a.code) + '"><span><b>' + esc(a.code) + '</b> · ' +
      (a.verkoper ? (a.verkoper === 'gratis' ? 'gratis ondernemer' : 'betaalde ondernemer') : 'abonnement onbekend') + ' · ' + esc(a.land) + ' · aanvaard door ' + esc(a.door) + '</span>' +
      '<label>Btw op de commissie <select><option value="">Nog niet vastgesteld</option>' + keuzes + '</select></label>' +
      '<button class="knop stil" type="button">Leg de btw vast</button></div>').join('') +
    (d.factuurWacht.length ? '<p class="stil">De maandfactuur wacht op de zaak: ' + d.factuurWacht.map(x => esc(x.code) + ' (' + (x.op === 'btw-nummer' ? 'btw-nummer' : 'naam en adres') + ')').join(', ') + '.</p>' : '') +
    (d.uitTeZoeken.length ? '<p><b>Hier moet een mens beslissen</b></p>' : '') +
    d.uitTeZoeken.map(r => '<div class="rij ds-presentatie-velden-zonder-marge" data-comref="' + esc(r.ref) + '" data-comcode="' + esc(r.code) + '"><span><b>' + esc(r.ref) + '</b> · ' + esc(r.code) + ' · ' + eur(r.verkoopCenten) + (r.eigenDeelCenten == null ? '' : ' reis, eigen deel ' + eur(r.eigenDeelCenten)) +
      '<br><span class="stil">' + esc(r.reden) + '</span></span>' +
      (r.koper ? '' : '<button class="knop stil" type="button" data-besluit="gratis">Koper was gratis lid</button><button class="knop stil" type="button" data-besluit="betaald">Koper was betaald lid</button>') +
      '<button class="knop stil" type="button" data-besluit="niet-aanrekenen">Niet aanrekenen</button></div>').join('');
  vak.querySelector('#comAboZet').addEventListener('click', async () => {
    const code = vak.querySelector('#comZaak').value;
    try { await api('commercie/zaakabonnement/zet', { code, pas: vak.querySelector('#comPas').value }); meld('Het abonnement van ' + code + ' ligt vast; het geldt voor verkopen vanaf nu.'); opnieuw(); }
    catch (e) { meld(e.message); }
  });
  for (const a of d.afspraken) {
    const rij = vak.querySelector('[data-comzaak="' + CSS.escape(a.code) + '"]'), keus = rij.querySelector('select');
    keus.value = a.btwProfiel || '';
    rij.querySelector('button').addEventListener('click', async () => {
      if (!keus.value) return meld('Kies eerst een btw-behandeling.');
      try { await api('commissie/btw', { zaak: a.code, profiel: keus.value }); meld('De btw op de commissie van ' + a.code + ' ligt vast.'); opnieuw(); }
      catch (e) { meld(e.message); }
    });
  }
  vak.querySelectorAll('[data-besluit]').forEach(k => k.addEventListener('click', async () => {
    const rij = k.closest('[data-comref]');
    k.disabled = true;
    try { await api('commissie/besluit', { zaak: rij.dataset.comcode, ref: rij.dataset.comref, besluit: k.dataset.besluit }); meld('Besluit vastgelegd.'); opnieuw(); }
    catch (e) { k.disabled = false; meld(e.message); }
  }));
};
