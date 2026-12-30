/* DE CLAIM OP EEN KASCODE (kern/pay/kas-claim.js): afrekenen (`kas`) en een
   bedrag vastzetten (`vooraf`) als hervatbare saga, in de vorm van
   ./tegoed-claim.js.

     1. CLAIMEN in de collectietransactie van ./kasbak.js (./kas-bezit.js): de
        code gaat van `open` naar `claimend`, `gebruik` wordt 1 (max_gebruik is
        1), met een claim-id, de zaak, het bedrag en een lease. Een tweede kassa
        -- in dit proces of een ander -- leest die claim en krijgt 409.
     2. UITVOEREN: bijladen, de samenstelling bevriezen, en de delen boeken met
        een economische sleutel per deel (./kas-boek.js). Bij `vooraf` is het
        een reservering met een id dat uit de claim volgt, dus een hervatting
        zet geen tweede reservering.
     3. AFRONDEN in dezelfde collectie: `betaald` of `vooraf`, met de uitkomst.
        Een herhaling met dezelfde idem-sleutel krijgt die uitkomst terug.

   EEN CRASH TUSSEN 1 EN 3 is geen dubbele betaling: de claim blijft staan en
   wie er na de lease langskomt -- dezelfde kassa met dezelfde sleutel, of een
   andere -- maakt DIE claim af naar DIE zaak en DAT bedrag. Een andere kassa
   krijgt daarna 409: het geld ging naar de zaak van de claim.

   Een weigering (4xx, na het terugdraaien) geeft de code terug aan het lid,
   zoals de kassa altijd deed: te weinig saldo verbrandt geen code. */
'use strict';

const maakBezit = require('./kas-bezit');
const { LEASE_MS, NIET } = maakBezit;

module.exports = ({ bak, crypto, nu, stelSamen, zorgSaldo, rekPartner, betaalDelen, eersteGeboekt, weigering, waarde, schoon, vrijgavePoort }) => {
  const { afdruk } = bak;
  const { claimen, opClaim, alKlaar, geefVrij, kijk, vanBon, zonderBon, verwerkt } = maakBezit({ bak, crypto, nu, schoon, vrijgavePoort });

  async function bijladen(r, centen) {
    const z = await zorgSaldo({ codenaam: r.codenaam, centen, idem: 'kas-claim:' + r.claim.id });
    if (!z.error) return z;
    /* Staat opladen dicht (de vrijgavepoort noemt dan zijn `capability`) of is de bank niet gebeld (`nietGestart`), dan is er niets geboekt en blijft er ook niets
       hangen: anders zou dezelfde code later alsnog betalen voor een verkoop die al is teruggedraaid. */
    if (weigering(z) || z.capability || z.nietGestart) await geefVrij(r);
    return { fout: z };
  }

  const boeking = c => ({ ref: 'KC/' + c.id, delen: c.delen, naar: rekPartner(c.supplierCode), soort: 'kassa' });
  async function kas(r) {
    const c = r.claim;
    if (!c.delen) {
      const s = stelSamen({ codenaam: r.codenaam, centen: c.centen, genre: c.genre, ontvanger: c.supplierCode, soort: 'kassa' });
      if (s.error) { if (weigering(s)) await geefVrij(r); return s; }
      const eigen = s.delen.find(x => x.eigen);
      const z = eigen ? await bijladen(r, eigen.centen) : { bijgeladen: 0 };
      if (z.fout) return z.fout;
      const delen = s.delen.map(x => ({ rek: x.rek, centen: x.centen, klasse: x.klasse || null }));
      const vast = await opClaim(r, 'delen', x => { if (!x.claim.delen) { x.claim.delen = delen; x.claim.bijgeladen = z.bijgeladen || 0; }
        return { delen: x.claim.delen, bijgeladen: x.claim.bijgeladen }; });
      if (!vast) return (await alKlaar(r)) || NIET;
      c.delen = vast.delen; c.bijgeladen = vast.bijgeladen;
    }
    const b = await betaalDelen({ ...boeking(c), genre: c.genre, oms: c.oms || 'Kassa', terug: c.terug,
      markeer: (tot, fout) => opClaim(r, 'terug', x => { x.claim.terug = { tot, fout }; return true; }) });
    if (b.weetNiet) return { status: 503, code: 'KASCLAIM_HERVATBAAR',
      error: 'De betaling is niet bevestigd. De code blijft vastgehouden; probeer het met dezelfde sleutel opnieuw.' };
    if (b.geweigerd) { await geefVrij(r); return b.geweigerd; }
    return { ok: true, centen: c.centen, van: r.codenaam, delen: b.delen, bijgeladen: c.bijgeladen || 0 };
  }

  /* De reservering ligt pas vast met de rest van het verzoek, en de claim al eerder. Ging het verzoek daarna verloren, dan
     staat er dus een uitkomst zonder reservering: wie opnieuw langskomt, krijgt haar hier alsnog. */
  async function vooraf(r, urenGeldig) {
    const c = r.claim, resId = 'RS' + afdruk('kas-vooraf|' + c.id).slice(0, 10).toUpperCase();
    let res = waarde.reservering(resId), z = {};
    if (!res) {
      z = await bijladen(r, c.centen);
      if (z.fout) return z.fout;
      const uren = Math.min(24, Math.max(1, Math.round(Number(urenGeldig) || 4)));
      const n = waarde.reserveer({ rek: 'lid:' + r.codenaam, centen: c.centen,
        doel: c.oms || 'Vooraf vastgezet', ref: c.supplierCode, msGeldig: uren * 3600000 }, { id: resId });
      if (n.error) { if (weigering(n)) await geefVrij(r); return n; }
      res = n.reservering;
    }
    return { ok: true, reservering: res.id, maxCenten: c.centen, tot: res.tot, van: r.codenaam, bijgeladen: z.bijgeladen || 0 };
  }

  /* `stappen.voor(r, u)` draait voor het afronden en mag bij een hervatting
     opnieuw draaien (de kostenboeking heeft een eigen sleutel); `stappen.na`
     draait alleen bij wie de claim afrondt: de vergoedingenrij, het oormerk en
     het seintje gebeuren zo hoogstens een keer. Een nieuwe ronde van hetzelfde
     verzoek (`eigen`) is diezelfde, en ./kassa.js weet of het al vastligt. */
  async function neem(args, stappen = {}) {
    const s1 = await claimen(args);
    if (s1.fout) return s1.fout;
    if (!s1.klaar) return maakAf(s1, args, stappen);
    // laadde de vorige ronde bij, dan ging het afvinken van die oplading met haar verloren (./autoladen.js, alBijgeladen)
    if (s1.eigen && s1.r.claim.bijgeladen) await bijladen(s1.r, 0);
    const weer = s1.r.claim.soort === 'vooraf' ? await vooraf(s1.r, args.urenGeldig) : {};
    if (weer.error) return weer;
    return Object.assign({}, s1.klaar, weer, s1.eigen ? await naKlaar(s1.r, s1.klaar, stappen) : { herhaald: true });
  }
  const naKlaar = async (r, u, { voor, na }) => (na ? na(r, u, voor ? await voor(r, u) : {}) : {});
  async function maakAf({ r, vreemd }, args, stappen) {
    const u = r.claim.soort === 'vooraf' ? await vooraf(r, args.urenGeldig) : await kas(r);
    if (!u.ok) return u;
    const voor = stappen.voor ? await stappen.voor(r, u) : {};
    const uitkomst = Object.assign({}, u, voor.uitkomst || {});
    const af = await opClaim(r, 'klaar', x => { x.stand = r.claim.soort === 'vooraf' ? 'vooraf' : 'betaald';
      x.uitkomst = uitkomst; return true; });
    if (!af) return (!vreemd && await alKlaar(r)) || NIET;
    const na = stappen.na ? await stappen.na(r, uitkomst, voor) : {};
    if (vreemd) return NIET;
    return Object.assign({}, uitkomst, na || {});
  }

  /* ER KWAM NIEMAND TERUG voor deze bon (../retail/openbonnen.js). De kassa zei toen dat de betaling niet bevestigd was.
     Is er iets van geboekt, dan maken we haar af. Is er niets geboekt, dan betaalt de klant nu ook niet alsnog en gaat de
     code terug. Antwoordt zoals `vanBon`. */
  async function naloop(args, stappen = {}) {
    const s1 = await claimen({ soort: 'kas', supplierCode: args.supplierCode, bon: args.bon });
    if (s1.klaar) return s1.klaar;
    if (s1.fout) return s1.fout.code === 'KASCODE_BEZIG' ? { bezig: true } : {};
    const { r } = s1;
    const al = r.claim.delen ? await eersteGeboekt(boeking(r.claim)) : false;
    if (al === null) return { bezig: true };   // het grootboek zegt het niet: de volgende ronde weer
    if (!al) { await geefVrij(r); return {}; }
    const u = await maakAf(s1, args, stappen);
    return u.ok ? u : u.code === 'KASCLAIM_HERVATBAAR' ? { bezig: true } : {};
  }

  return { neem, naloop, kijk, vanBon, zonderBon, verwerkt, LEASE_MS };
};

module.exports.LEASE_MS = LEASE_MS;
