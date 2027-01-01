/* ============================================================================
   VOLTOOIPROEF: DE ZORGTAB IN DE APP (tab:zorg, /apps/app.html via #tab=zorg).

   GEEN EIGEN ADRES, WEL EEN ECHTE NAVIGATIESTAP. De zorgtab is een stand van
   de ledenapp; app-main-12a.js kent het adres `#tab=zorg` als sprong naar die
   stand, en de tabbalk heeft de knop `#tabZorg`. Het contract noemt die stap
   (`via`) en de delen die de tab tekenen (app-main-13, -14 en -15); gekoppeld
   wordt op hun routes en niet op de hele schil.

   De belofte van de tab: het lid ziet het zorgaanbod, boekt een behandeling en
   betaalt hem in een beweging (app-main-14 doet boeken en betalen achter
   elkaar), deelt zijn medische context apart en alleen met die ene kliniek
   (en stopt dat zelf), boekt een pakket, en annuleert wat hij niet meer wil.

   DE WERELD. De ouder van een gezin met een eigenaar-account dat RTG heeft
   gezien (het delen van medische context vraagt de paspoortdeur), met een kind
   van tien (../voltooigezin.js). Een ander lid is de kruisproef.

   ECHT GELD. Betalen loopt via RTG Pay naar de zaak van de aanbieder
   (kern/care/leden.js); een pakket in twee delen, behandeling en verblijf, naar
   verhouding van de losse prijzen (kern/care/pakketbetaal.js). De proef leest op
   /api/pay/overzicht wat er afging (../voltooizorggeld.js). De ouder heeft een
   RTG Pass: Care boekt niet met een gratis account.
   ========================================================================== */
'use strict';
const { nieuwLid, inloggen, gebondenToestel } = require('../voltooiwereld');
const { geldVan, vulWallet, pakketRegel } = require('../voltooizorggeld');
const { GEZINSWERELD, accountGezin } = require('../voltooigezin');

const CARE = '/api/care';
const MIJN = '/api/care/mijn';
const BOEK = '/api/care/boek';
const BETAAL = '/api/care/betaal';
const ANNULEER = '/api/care/annuleer';
const INTAKE_DEEL = '/api/care/intake/deel';
const INTAKE_STOP = '/api/care/intake/stop';
const PAKKETTEN = '/api/care/pakketten';
const PAKKET_BOEK = '/api/care/pakket/boek';
const PAKKET_BETAAL = '/api/care/pakket/betaal';
const PAKKET_MIJN = '/api/care/pakket/mijn';

async function loop(w, stap) {
  const merk = Date.now().toString(36);
  const ouder = await accountGezin(w, 'tabzorg', { kind: true, tier: 'rtg' }); // Care boekt alleen met een pas (kern/care/leden.js)
  const vreemd = await nieuwLid(w, 'tabzorgvreemd');
  let tok = ouder.token;
  let toestel = await gebondenToestel(w, tok);
  const geld = geldVan(w, () => toestel, () => tok);
  await vulWallet(w, tok, toestel, (await geld.overzicht()).codenaam, 300000);
  const ov = async (t) => ((await w.post(CARE, {}, t || tok)).data) || {};
  const mijn = async (t) => (((await w.post(MIJN, {}, t || tok)).data) || {}).boekingen || [];
  const aanbod = (await ov()).aanbieders || [];
  const a = aanbod.find((x) => (x.behandelingen || []).some((b) => (b.tijden || []).length >= 3)) || {};
  const beh = (a.behandelingen || []).find((b) => (b.tijden || []).length >= 3) || {};
  const dag = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const slot = (i, d) => ({ aanbiederId: a.id, behandelingId: beh.id, datum: dag(d || 10), tijd: (beh.tijden || [])[i] });
  /* Zoals app-main-14.js: boeken en meteen betalen. */
  const boekEnBetaal = async (s, t) => {
    const r = await w.post(BOEK, s, t || tok);
    const ref = r.data && r.data.boeking && r.data.boeking.ref;
    const p = ref ? await w.post(BETAAL, { ref }, t || tok) : { status: 0 };
    return { boek: r, betaal: p, ref };
  };
  const MEDISCH = 'Allergisch voor noten; lichte astma ' + merk;
  let eerste = null, intake = null;

  /* ---------------- voltooibaar ---------------- */
  await stap('voltooibaar', 'de zorgtab toont het aanbod met behandelaars en tijden, en nog geen eigen afspraken', async () => {
    const m = await mijn();
    return { klopt: aanbod.length > 0 && !!beh.id && (beh.tijden || []).length >= 3 && m.length === 0,
      ziet: aanbod.length + ' aanbieder(s), ' + beh.naam + ' met ' + (beh.tijden || []).length + ' tijden, ' + m.length + ' afspraken' };
  });

  await stap('voltooibaar', 'het lid kiest een tijd en boekt: de afspraak staat er geboekt en betaald', async () => {
    const r = await boekEnBetaal(slot(0));
    eerste = r.ref;
    const b = (await mijn()).find((x) => x.ref === r.ref) || {};
    const z = await geld.regels();
    const centen = Math.round(Number(b.prijs) * 100);
    return { klopt: r.boek.status === 200 && r.betaal.status === 200 && b.status === 'geboekt' && b.paid === true && z.length === 1 && z[0].centen === -centen,
      ziet: 'boeken ' + r.boek.status + ', betalen ' + r.betaal.status + ', ' + b.status + '; RTG Pay: ' + z.length + ' zorgregel van ' + (z[0] && z[0].centen) + ' centen aan ' + (z[0] && z[0].tegen) };
  });

  await stap('voltooibaar', 'het lid deelt medische context met alleen deze kliniek, ziet tot wanneer, en stopt het zelf', async () => {
    const d = await w.post(INTAKE_DEEL, { aanbiederId: a.id, medisch: MEDISCH }, tok);
    intake = d.data && d.data.intake;
    const zichtbaar = ((await ov()).intakes || []).some((x) => intake && x.id === intake.id);
    const ander = (aanbod.find((x) => x.id !== a.id) || {}).intakeActief;
    const s = await w.post(INTAKE_STOP, { id: intake && intake.id }, tok);
    const weg = !((await ov()).intakes || []).some((x) => intake && x.id === intake.id);
    return { klopt: d.status === 200 && !!(intake && intake.vervaltOp) && zichtbaar && !ander && s.status === 200 && weg,
      ziet: 'delen ' + d.status + ' tot ' + (intake && intake.vervaltOp) + ', zichtbaar ' + zichtbaar + ', stoppen ' + s.status + ', daarna weg ' + weg };
  });

  await stap('voltooibaar', 'het lid boekt een pakket en betaalt het: twee betalingen (behandeling en verblijf) die samen precies de pakketprijs zijn', async () => {
    const pk = ((((await w.post(PAKKETTEN, {}, tok)).data) || {}).pakketten || []).find((x) => (x.tijden || []).length) ||
      ((((await w.post(PAKKETTEN, {}, tok)).data) || {}).pakketten || [])[0] || {};
    const tijd = (pk.tijden || [])[0] || (beh.tijden || [])[2];
    const r = await w.post(PAKKET_BOEK, { pakketId: pk.id, datum: dag(15), tijd }, tok);
    const ref = r.data && r.data.pakket && r.data.pakket.ref;
    const p = await w.post(PAKKET_BETAAL, { ref }, tok);
    const m = (((await w.post(PAKKET_MIJN, {}, tok)).data) || {}).pakketten || [];
    const mijnPk = m.find((x) => x.ref === ref) || {};
    const z = await geld.regels(pakketRegel);
    const som = z.reduce((t, g) => t + g.centen, 0);
    // De omschrijving noemt bewust geen behandelsoort. Bind de zichtbare
    // geldregels aan de opgeslagen verdeling en de twee echte grootboekregels.
    const pb = (w.collectie('carePakketBoekingen') || []).find((x) => x.ref === ref) || {};
    const v = pb.verdeling || {}, betalingen = pb.betalingen || {};
    const grootboek = (w.collectie('payBoekingen') || []).filter((x) => x.ref === ref);
    const deelKlopt = (deel, code, centen) => {
      const betaling = betalingen[deel] || {};
      const g = grootboek.find((x) => x.id === betaling.boeking);
      const zicht = z.find((x) => x.id === betaling.boeking);
      return Number.isSafeInteger(centen) && centen > 0 && betaling.centen === centen && !!g && !!zicht &&
        g.soort === 'zorg' && g.van === 'lid:' + pb.codenaam && g.naar === 'partner:' + code && g.centen === centen &&
        zicht.centen === -centen && zicht.tegen === 'zaak ' + code;
    };
    const verdeeld = v.totaalCenten === Math.round(Number(mijnPk.prijs) * 100) &&
      v.zorgCenten + v.hotelCenten === v.totaalCenten && v.zorgCode !== v.hotelCode &&
      deelKlopt('zorg', v.zorgCode, v.zorgCenten) && deelKlopt('hotel', v.hotelCode, v.hotelCenten);
    return { klopt: r.status === 200 && p.status === 200 && mijnPk.paid === true && pb.paid === true &&
      z.length === 2 && grootboek.length === 2 && verdeeld && som === -v.totaalCenten,
      ziet: 'pakket ' + (pk.naam || pk.id) + ': boeken ' + r.status + ', betalen ' + p.status + ', betaald ' + mijnPk.paid +
        '; RTG Pay: ' + z.length + ' regels, grootboek ' + grootboek.length + ', verdeling klopt ' + verdeeld +
        ', samen ' + som + ' centen, pakketprijs ' + mijnPk.prijs + ' euro' };
  });

  await stap('voltooibaar', 'het lid annuleert een afspraak: hij verdwijnt en het tijdslot komt vrij voor een ander', async () => {
    const r = await boekEnBetaal(slot(1));
    const x = await w.post(ANNULEER, { ref: r.ref }, tok);
    const weg = !(await mijn()).some((y) => y.ref === r.ref);
    const vrij = await w.post(BOEK, slot(1), vreemd.token);
    return { klopt: x.status === 200 && weg && vrij.status === 200, ziet: 'annuleren ' + x.status + ', weg ' + weg + ', een ander boekt het slot ' + vrij.status };
  });

  /* Bevoegdheid. */
  await stap('bevoegd', 'bevoegdheid: zonder account geen aanbod met eigen stand, geen boeking en geen betaling (401)', async () => {
    const o = await w.post(CARE, {}), b = await w.post(BOEK, slot(2)), p = await w.post(BETAAL, { ref: eerste });
    return { klopt: o.status === 401 && b.status === 401 && p.status === 401, ziet: 'aanbod ' + o.status + ', boeken ' + b.status + ', betalen ' + p.status };
  });

  await stap('bevoegd', 'bevoegdheid: een ander lid ziet de afspraak niet, annuleert hem niet en stopt geen deling van het lid', async () => {
    const z = (await mijn(vreemd.token)).some((x) => x.ref === eerste);
    const x = await w.post(ANNULEER, { ref: eerste }, vreemd.token);
    const d = await w.post(INTAKE_DEEL, { aanbiederId: a.id, medisch: 'Nieuwe deling ' + merk }, tok);
    const s = await w.post(INTAKE_STOP, { id: d.data && d.data.intake && d.data.intake.id }, vreemd.token);
    const nog = ((await ov()).intakes || []).length;
    return { klopt: !z && x.status === 404 && s.status === 404 && nog === 1 && (await mijn()).some((y) => y.ref === eerste),
      ziet: 'ander lid ziet hem ' + z + ', annuleren ' + x.status + ', deling stoppen ' + s.status + ', deling staat nog: ' + nog };
  });

  await stap('bevoegd', 'bevoegdheid: het kind van het gezin boekt geen zorg met zijn gezinssessie', async () => {
    const b = await w.post(BOEK, slot(2), ouder.kind.token);
    const o = await w.post(MIJN, { code: ouder.kind.code, token: ouder.kind.token });
    return { klopt: b.status === 401 && o.status === 401, ziet: 'boeken met het kindertoken ' + b.status + ', afspraken met code+token ' + o.status };
  });

  /* ---------------- persistent ---------------- */
  await w.herstart();
  await stap('persistent', 'na een nette herstart staat de eerste afspraak betaald en de nieuwe deling actief', async () => {
    const b = (await mijn()).find((x) => x.ref === eerste) || {};
    const i = (await ov()).intakes || [];
    return { klopt: b.paid === true && b.status === 'geboekt' && i.length === 1, ziet: 'afspraak ' + b.status + ', ' + i.length + ' deling' };
  });

  /* De medische context van een intake (art. 9 AVG) staat per veld versleuteld,
     gebonden aan de rij (kern/care/intakesleutel.js) -- ook zonder RTG_ENC_KEY. */
  await stap('persistent', 'een read-only lezer vindt de boeking in de opslag, en de medische context nergens leesbaar', async () => {
    const r = w.vindInOpslag(eerste);
    const kaal = w.opslag('store.db', 'SELECT key FROM kv WHERE deleted = 0 AND val LIKE ?', '%Nieuwe deling ' + merk + '%');
    const ontsleuteld = w.vindInOpslag('Nieuwe deling ' + merk);
    return { klopt: r.length > 0 && kaal.length === 0 && ontsleuteld.length === 0,
      ziet: 'boeking in ' + r.length + ' vindplaats(en); medische context leesbaar: ' + kaal.length + ' (ook met de opslagsleutel: ' + ontsleuteld.length + ')' };
  });

  await stap('persistent', 'na de herstart logt het lid opnieuw in en ziet in een nieuwe sessie dezelfde afspraak', async () => {
    tok = await inloggen(w, ouder);
    toestel = await gebondenToestel(w, tok);
    const b = (await mijn()).find((x) => x.ref === eerste) || {};
    const z = await geld.regels(pakketRegel);
    return { klopt: b.paid === true && z.length === 2, ziet: 'nieuwe sessie: ' + b.status + ', RTG Pay ' + z.length + ' pakketregels' };
  });

  /* ---------------- herstelbaar ---------------- */
  await stap('herstelbaar', 'een dubbele tik op Boeken op hetzelfde tijdslot geeft een afspraak; de tweede hoort dat het slot bezet is', async () => {
    const [x, y] = await w.dubbel(BOEK, slot(2), tok);
    const st = [x.status, y.status].sort().join();
    const n = (await mijn()).filter((b) => b.datum === slot(2).datum && b.tijd === slot(2).tijd).length;
    return { klopt: st === '200,409' && n === 1, ziet: 'tikken ' + x.status + '/' + y.status + ', ' + n + ' afspraak op dat slot' };
  });

  await stap('herstelbaar', 'een dubbele tik op Betalen betaalt een keer', async () => {
    const b = (await mijn()).find((z) => z.datum === slot(2).datum && z.tijd === slot(2).tijd) || {};
    const voor = (await geld.regels()).length;
    const [x, y] = await w.dubbel(BETAAL, { ref: b.ref }, tok);
    const na = (await mijn()).find((z) => z.ref === b.ref) || {};
    const erbij = (await geld.regels()).length - voor;
    return { klopt: [x.status, y.status].sort().join() === '200,409' && na.paid === true && erbij === 1, ziet: 'tikken ' + x.status + '/' + y.status + ', ' + na.status + ', RTG Pay +' + erbij + ' zorgregel' };
  });

  await stap('herstelbaar', 'een afgebroken annulering en daarna opnieuw: geannuleerd, en een keer', async () => {
    const r = await boekEnBetaal(slot(0, 12));
    const half = await w.afgebroken(ANNULEER, { ref: r.ref }, tok);
    const opnieuw = await w.post(ANNULEER, { ref: r.ref }, tok);
    const weg = !(await mijn()).some((y) => y.ref === r.ref);
    return { klopt: (opnieuw.status === 200 || opnieuw.status === 409) && weg,
      ziet: 'afgebroken (' + (half.afgebroken ? 'client gaf op' : 'status ' + half.status) + '), opnieuw ' + opnieuw.status + ', weg ' + weg };
  });

  await stap('herstelbaar', 'een crash direct na boeken en betalen verliest de afspraak niet', async () => {
    const voor = (await geld.regels()).length;
    const r = await boekEnBetaal(slot(1, 13));
    await w.crash();
    const b = (await mijn()).find((y) => y.ref === r.ref) || {};
    const nog = await w.post(BETAAL, { ref: r.ref }, tok);
    const erbij = (await geld.regels()).length - voor;
    return { klopt: r.betaal.status === 200 && b.paid === true && nog.status === 409 && erbij === 1,
      ziet: 'betalen ' + r.betaal.status + ', na SIGKILL ' + b.status + ', nog eens betalen ' + nog.status + ', RTG Pay +' + erbij + ' zorgregel' };
  });
}

module.exports = {
  functie: 'tab:zorg',
  ingang: '/apps/app.html',
  persona: 'gezin',
  omgeving: Object.assign({ RTG_SIMULATIEBANK: '1' }, GEZINSWERELD),
  belofte: 'het lid ziet het zorgaanbod, boekt en betaalt een behandeling of pakket, deelt medische context apart met een kliniek en stopt dat zelf, en annuleert wat hij niet meer wil -- een ander lid of een kind kan er niets mee',
  grens: 'De proef loopt over de routes die de zorgtab (app-main-13, -14 en -15) aanroept, niet door de app zelf; de tab bereik je via #tab=zorg of de knop in de tabbalk. Betalen loopt via RTG Pay tegen de simulatiebank (geen echte bank), met een vooraf gevulde wallet; een geweigerde bijlading staat in ./foundationzorg.js. De ouder heeft een RTG Pass: Care boekt niet met een gratis account. Wat de kliniek met een gedeelde intake ziet, toetst test/care-intake-versleuteld.test.js. Er is geen Redis of PostgreSQL in de wereld.',
  loop
};
