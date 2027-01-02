/* DE GELDCODE: bij je geld kunnen nadat je je RTG-account hebt gewist.

   Het saldo blijft na het wissen in het grootboek staan, op een codenaam die van niemand meer is
   (kern/vergeten/betaalsporen.js). Voor het wissen krijgt het lid daarom een code. Wie hem later in een
   eigen RTG-account invult, zet het geld op zijn saldo.

   WAT WIJ BEWAREN: de hash van de code en de rekening waar hij bij hoort. Geen naam, geen adres,
   geen bankrekening, en de code zelf niet. Kwijt is dus kwijt: wij kunnen niet nagaan van wie hij was.

   DE CODE BLIJFT WERKEN. Komt er later nog geld terug op die rekening, dan haalt dezelfde code ook
   dat op. Per keer gaat alles wat er staat, en precies een keer: eerst ligt vast hoeveel waarheen gaat
   (`bezig`), dan wordt er geboekt op een vaste sleutel, dan telt de beurt op. Valt de server ertussen
   uit, dan maakt de volgende poging DIE beurt af, naar DAT saldo.

   ZEVEN JAAR GELDIG (besluit van de eigenaar, 2 januari 2027), even lang als het grootboek bewaard
   blijft. Daarna weigert hij en blijft het geld staan waar het staat: wat ermee gebeurt is een apart
   besluit. Een beurt die voor die dag begon wordt nog afgemaakt.

   EEN NIEUWE CODE TREKT DE VORIGE IN. Dat speelt als het wissen eerder mislukte. Alleen een code van
   de laatste minuten blijft ernaast gelden: twee schermen tegelijk mogen niemand zijn geld kosten. */
'use strict';
const { maakSleutel } = require('../../db/economische-identiteit');
const COL = 'payGeldcode', VORM = /^RG[0-9A-F]{32}$/, JAREN = 7, NAAST_MS = 10 * 60000;

module.exports = ({ db, d, save, crypto, nu, bewerkCollectie, accounts, keyVanCodenaam, boekAsync, saldoVan, saldiKijk, rekLid, vrijgavePoort }) => {
  const kaal = s => String(s == null ? '' : s).toUpperCase().replace(/[^0-9A-Z]/g, '');
  const bearer = require('../bearercode')({ crypto, namespace: 'pay-geldcode', normaal: kaal });
  const iso = () => new Date(nu()).toISOString();
  const geldigTot = () => { const t = new Date(nu()); t.setUTCFullYear(t.getUTCFullYear() + JAREN); return t.toISOString(); };
  const verlopen = r => !(nu() < Date.parse(r.tot));   // zonder leesbare datum geldt hij niet
  const teLaat = { status: 410, error: 'Deze geldcode is verlopen: hij was ' + JAREN + ' jaar geldig. Neem contact op met RTG.' };
  const nietGevonden = { status: 404, error: 'Deze geldcode kennen wij niet. Kijk of hij goed is overgenomen.' };

  function transactie(werk) {
    if (typeof bewerkCollectie === 'function') return bewerkCollectie(COL, werk);
    if (process.env.NODE_ENV === 'production') throw new Error('Geldcodes vragen in productie een collectietransactie.');
    const r = werk(d()[COL] || (d()[COL] = {}));
    save();
    return r;
  }

  /* Een codenaam waar nog geld op staat of waar een code bij hoort, mag nooit naar een nieuw lid:
     dat kreeg dan het saldo van een ander. */
  if (accounts && typeof accounts.opCodenaamKeuze === 'function')
    accounts.opCodenaamKeuze(naam => Object.hasOwn(saldiKijk() || {}, rekLid(naam)) ||
      Object.values(db.data[COL] || {}).some(r => r && r.codenaam === naam));

  const nieuw = () => { const k = crypto.randomBytes(16).toString('hex').toUpperCase(); return 'RG-' + k.match(/.{4}/g).join('-'); };
  const geldig = code => VORM.test(kaal(code));

  /* Wat er voor dit lid nog staat of kan komen: zijn saldo, en opladingen zonder uitsluitsel. */
  function stand(codenaam) {
    const centen = codenaam ? Math.max(0, saldoVan(rekLid(codenaam))) : 0;
    const open = Object.values(db.data.betaalWaarheid || {}).some(w => w && w.soort === 'pay-oplaad' && !w.afgehandeldAt &&
      w.context && w.context.codenaam === codenaam && w.providerId && !['GEWEIGERD', 'GEANNULEERD'].includes(w.status));
    return { centen, open: !!codenaam && open, nodig: centen > 0 || (!!codenaam && open) };
  }

  // vlak voor het wissen; de code is dan al bij het lid
  async function leg(codenaam, code) {
    if (!codenaam || !geldig(code)) throw new Error('geldcode: geen rekening of geen geldige code');
    await transactie(bron => {
      const h = bearer.hash(code);
      if (bron[h]) return;
      for (const [oud, r] of Object.entries(bron))
        if (r && r.codenaam === codenaam && !r.bezig && !(nu() - Date.parse(r.at) < NAAST_MS)) delete bron[oud];
      bron[h] = { codenaam, at: iso(), tot: geldigTot(), beurt: 0, bezig: null };
    });
  }

  async function geldcodeVerzilver({ codenaam, code }) {
    if (!codenaam || !geldig(code)) return nietGevonden;
    const h = bearer.hash(code), rij = Object.hasOwn(db.data[COL] || {}, h) ? db.data[COL][h] : await transactie(bron => bron[h] && { ...bron[h] });
    if (!rij) return nietGevonden;
    let lid;
    try { lid = await keyVanCodenaam(rij.codenaam); }
    catch (e) { return { status: 503, error: 'Wij konden de code nu niet nakijken. Probeer het straks opnieuw.' }; }
    if (lid) return { status: 409, error: 'Het account bij deze code bestaat nog. Het geld staat daar gewoon op het saldo.' };

    const van = rekLid(rij.codenaam);
    const stap = await transactie(bron => {
      const r = bron[h];
      if (!r) return { fout: nietGevonden };
      if (!r.bezig) {
        if (verlopen(r)) return { fout: teLaat };
        const centen = saldoVan(van);
        if (!(centen > 0)) return { fout: { status: 409, error: 'Er staat nu niets op deze code. Misschien is het geld al opgehaald.' } };
        const dicht = vrijgavePoort && vrijgavePoort.intern ? vrijgavePoort.intern() : null;
        if (dicht) return { fout: dicht };
        r.bezig = { naar: codenaam, centen, at: iso() };
      }
      return { bezig: { ...r.bezig }, beurt: r.beurt };
    });
    if (stap.fout) return stap.fout;

    const { naar, centen } = stap.bezig;
    const b = await boekAsync({ van, naar: rekLid(naar), centen, soort: 'geldcode', oms: 'Opgehaald met geldcode', ref: 'RG-' + h.slice(0, 16) + '/' + stap.beurt,
      economischeSleutel: maakSleutel('pay-handeling', ['geldcode', h, String(stap.beurt)]) });
    const geweigerd = b && b.error && b.status >= 400 && b.status < 500;
    if (!b || (b.error && !geweigerd)) return { status: 503, error: 'Het ophalen is nog niet bevestigd. Probeer het opnieuw met dezelfde code.' };
    await transactie(bron => {
      const r = bron[h];
      if (r && r.bezig && r.beurt === stap.beurt) { r.bezig = null; if (!geweigerd) { r.beurt += 1; r.laatstAt = iso(); } }
    });
    if (geweigerd) return b;
    if (naar !== codenaam) return { status: 409, error: 'Deze code is net op een ander account gebruikt.' };
    return { ok: true, centen, saldo: saldoVan(rekLid(codenaam)) };
  }

  return { geldcodeVerzilver, geldcode: Object.freeze({ nieuw, geldig, geldigTot, stand, leg }) };
};
