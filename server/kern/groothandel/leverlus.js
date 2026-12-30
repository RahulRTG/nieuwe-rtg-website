'use strict';
/* RONDOM DE ORDERKETEN: wat er gebeurt VOOR een inkooporder de deur uitgaat en NADAT
   hij geleverd is.

   VOORAF: AKKOORD. Bestelt een medewerker boven het bedrag dat de zaak zelf zette, dan
   gaat de bestelling eerst langs de manager. Tot die ja zegt weet de groothandel van
   niets en ligt er geen voorraad vast: zou de bestelling alvast lopen, dan was het
   akkoord een formaliteit (zoals bij een zakelijke rit, ../mobiliteit/zakelijk.js). Het
   bedrag woont in het bestaande beleid van de zaak (../mobiliteit/reisbeleid.js,
   `inkoopVanaf`) en komt hier alleen als getal binnen.

   ACHTERAF: KEUREN. De koper keurt een levering geheel of deels af, met een reden. De
   groothandel erkent dat of niet. RTG rekent deze leveringen niet af, dus een erkende
   afkeuring is een afspraak over het bedrag en geen terugbetaling.

   EN HET EINDE. Een bestelling waar niemand op antwoordt vervalt, en de voorraad is terug. */
const DAG = 86400000, REACTIE_DAGEN = 14, KEUR_DAGEN = 14, HERINNER_DAGEN = 7;

module.exports = (ctx) => {
  const { save, schoon, nu, findSupplier, defaults, klantSoortVan, orders, notifySupplier, sseToSupplier, sseToOffice, bijGeleverd } = ctx;
  const huisklok = require('../../lib/klok').nu;
  const rond = n => Math.round(n * 100) / 100;
  let beleid = null;
  const van = (koper, ref) => orders().find(o => o.ref === ref && o.klant.soort === klantSoortVan(koper) && o.klant.id === koper.id);
  const fout = (status, error) => ({ status, error });
  const seinKoper = (o, body) => { notifySupplier(o.klant.id, { icon: '\u{1F4E6}', title: 'Inkoop ' + o.groothandelNaam, body }); sseToSupplier(o.klant.id, 'sync', { scope: 'inkoop' }); };
  const seinVerkoper = (o, titel, body) => { notifySupplier(o.groothandelCode, { icon: '\u{1F4E6}', title: titel, body }); sseToSupplier(o.groothandelCode, 'sync', { scope: 'groothandel' }); };

  /* ---- de voorraad: heen en terug zijn elkaars omgekeerde ---- */
  function telBij(o, regels, teken) {
    const s = findSupplier(o.groothandelCode); if (!s) return;
    const g = defaults(s);
    for (const r of regels) { const p = g.producten.find(x => x.id === r.productId); if (p && typeof p.voorraad === 'number') p.voorraad += teken * r.aantal; }
  }
  const tekort = o => { const s = findSupplier(o.groothandelCode), g = s ? defaults(s) : { producten: [] }, som = new Map();
    for (const r of o.regels) som.set(r.productId, (som.get(r.productId) || 0) + r.aantal);
    for (const [pid, n] of som) { const p = g.producten.find(x => x.id === pid && x.actief); if (!p) return 'Een product uit deze bestelling is er niet meer.';
      if (typeof p.voorraad === 'number' && p.voorraad < n) return 'Van ' + p.naam + ' ligt er nog ' + p.voorraad + '.'; }
    return null; };

  function meldNieuw(o) {
    notifySupplier(o.groothandelCode, { icon: '\u{1F4E6}', title: 'Nieuwe bestelling', body: o.klant.naam + ' · ' + o.regels.length + ' regel(s) · € ' + o.subtotaal + (o.bron === 'ai' ? ' (AI-bijbestelling)' : '') });
    sseToSupplier(o.groothandelCode, 'sync', { scope: 'groothandel' });
    sseToOffice('sync', { scope: 'groothandel' });
  }

  /* ---- akkoord ---- */
  // is het beleid onleesbaar, dan vraagt elke bestelling akkoord: liever een tik te veel dan stil door
  const drempelVan = code => { try { return Math.max(0, Number(beleid && beleid.lees(code)) || 0); } catch (e) { return 1; } };
  const drempelZet = (code, centen, door) => (beleid ? beleid.zet(code, { inkoopVanaf: centen }, door) : { status: 409, error: 'Het beleid is nu niet beschikbaar.' });
  function akkoordNodig(koper, subtotaal, aanvrager) {
    if (koper.soort === 'lid' || !aanvrager || aanvrager.manager) return null;
    const drempel = drempelVan(koper.id);
    return drempel && Math.round(subtotaal * 100) >= drempel ? { status: 'wacht', drempel, door: schoon(aanvrager.name, 60) || 'medewerker', sinds: nu() } : null;
  }
  const meldWacht = o => seinKoper(o, 'Bestelling van € ' + o.subtotaal + ' door ' + o.akkoord.door + ' wacht op akkoord van een manager.');
  function besluit(koper, ref, ja, actor, toelichting) {
    const o = van(koper, ref);
    if (!o || !o.akkoord) return fout(404, 'Bestelling niet gevonden.');
    if (o.akkoord.status === (ja ? 'akkoord' : 'geweigerd')) return { ok: true, herhaald: true };
    if (o.status !== 'wacht-akkoord') return fout(409, 'Deze bestelling wacht niet meer op akkoord.');
    if (ja) { const mis = tekort(o); if (mis) return fout(409, mis + ' De bestelling kan zo niet weg.'); telBij(o, o.regels, -1); }
    Object.assign(o.akkoord, { status: ja ? 'akkoord' : 'geweigerd', besluitDoor: schoon(actor && actor.name, 60) || 'manager', at: nu(), toelichting: schoon(toelichting, 200) || null });
    o.status = ja ? 'aangevraagd' : 'geannuleerd';
    o.stappen.push({ status: o.status, at: nu() });
    save();
    seinKoper(o, 'De bestelling van ' + o.akkoord.door + ' (€ ' + o.subtotaal + ') is ' + (ja ? 'goedgekeurd en verstuurd.' : 'niet goedgekeurd en gaat niet door.'));
    if (ja) meldNieuw(o);
    return { ok: true };
  }

  /* ---- keuren ---- */
  function keur(koper, ref, body, actor) {
    const o = van(koper, ref);
    if (!o) return fout(404, 'Bestelling niet gevonden.');
    if (o.keuring) return { ok: true, herhaald: true, keuring: o.keuring };
    if (o.status !== 'geleverd') return fout(409, 'Keuren kan zodra de bestelling geleverd is.');
    const op = Date.parse((o.stappen.filter(s => s.status === 'geleverd').pop() || o).at);
    if (huisklok() - op > KEUR_DAGEN * DAG) return fout(409, 'Een levering afkeuren kan tot ' + KEUR_DAGEN + ' dagen na de levering.');
    const reden = schoon(body && body.reden, 300);
    if (!reden || reden.length < 3) return fout(400, 'Schrijf kort wat er mis is; de groothandel leest dit.');
    const gevraagd = Array.isArray(body.regels) ? body.regels : o.regels.map((r, i) => ({ regel: i, aantal: r.aantal }));
    const regels = [];
    for (const v of gevraagd) { const r = o.regels[Number(v && v.regel)], n = Math.round(Number(v && v.aantal) || 0);
      if (!r || n <= 0 || regels.some(x => x.regel === Number(v.regel))) continue;
      if (n > r.aantal) return fout(400, 'Van ' + r.naam + ' zijn er ' + r.aantal + ' geleverd.');
      regels.push({ ...r, regel: Number(v.regel), aantal: n }); }
    if (!regels.length) return fout(400, 'Kies wat u afkeurt.');
    o.keuring = { status: 'gemeld', regels, bedrag: rond(regels.reduce((n, r) => n + r.prijs * r.aantal, 0)), reden, at: nu(), door: schoon(actor && actor.name, 60) || null };
    save();
    seinVerkoper(o, 'Levering afgekeurd', o.klant.naam + ' keurt ' + regels.length + ' regel(s) af (€ ' + o.keuring.bedrag + '). Bekijk de reden en reageer.');
    return { ok: true, keuring: o.keuring };
  }
  function reageer(groothandelCode, ref, body, actor) {
    const o = orders().find(x => x.ref === ref && x.groothandelCode === groothandelCode), k = o && o.keuring;
    if (!k) return fout(404, 'Afkeuring niet gevonden.');
    const stand = body && body.erkend === true ? 'erkend' : 'betwist';
    if (k.status !== 'gemeld') return k.status === stand ? { ok: true, herhaald: true, keuring: k } : fout(409, 'U heeft hier al op gereageerd.');
    const antwoord = schoon(body && body.antwoord, 300);
    if (stand === 'betwist' && antwoord.length < 3) return fout(400, 'Schrijf kort waarom u het niet erkent; de koper leest dit.');
    Object.assign(k, { status: stand, antwoord: antwoord || null, besluitAt: nu(), besluitDoor: schoon(actor && actor.name, 60) || null });
    if (stand === 'erkend') {
      if (body.terugInVoorraad === true) { k.terugInVoorraad = true; telBij(o, k.regels, 1); }
      // wat is afgekeurd, gaat bij de koper weer uit de keukenvoorraad
      try { if (o.ontvangst && o.ontvangst.geboekt && bijGeleverd) bijGeleverd({ ...o, regels: k.regels.map(r => ({ ...r, aantal: -r.aantal })) }); } catch (e) { k.keukenFout = true; }
    }
    save();
    seinKoper(o, stand === 'erkend' ? 'De groothandel erkent uw afkeuring van € ' + k.bedrag + '. Verreken dit samen; RTG rekent deze levering niet af.'
      : 'De groothandel erkent uw afkeuring niet. Lees de reactie bij uw bestelling.');
    return { ok: true, keuring: k };
  }

  /* ---- het einde als niemand reageert ---- */
  function loopAf() {
    const oud = (at, dagen) => huisklok() - Date.parse(at) > dagen * DAG;
    let n = 0;
    for (const o of orders()) {
      const k = o.keuring;
      if (k && k.status === 'gemeld' && !k.herinnerd && oud(k.at, HERINNER_DAGEN)) {
        k.herinnerd = nu(); n++;
        seinVerkoper(o, 'Afkeuring wacht op uw reactie', o.klant.naam + ' keurde een levering af (€ ' + k.bedrag + ').');
        seinKoper(o, 'De groothandel reageerde nog niet op uw afkeuring. Wij hebben ze herinnerd; bel ze gerust zelf.');
      }
      if (!['aangevraagd', 'wacht-akkoord'].includes(o.status) || !oud(o.stappen[o.stappen.length - 1].at, REACTIE_DAGEN)) continue;
      const lag = o.status === 'aangevraagd';
      o.status = 'vervallen'; o.stappen.push({ status: 'vervallen', at: nu() }); n++;
      if (lag) { telBij(o, o.regels, 1); seinVerkoper(o, 'Bestelling vervallen', 'U reageerde niet op de bestelling van ' + o.klant.naam + ' (€ ' + o.subtotaal + '). De voorraad is weer vrij.'); }
      ctx.notifKlant(o, lag ? 'De groothandel reageerde niet; uw bestelling is vervallen.' : 'Niemand gaf akkoord; de bestelling is vervallen.');
    }
    if (n) save();
    return n;
  }

  return { akkoordNodig, meldWacht, meldNieuw, besluit, keur, reageer, loopAf, telBij, drempelVan, drempelZet, koppelBeleid: f => { beleid = f; } };
};
