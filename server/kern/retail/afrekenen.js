/* DE WINKELVLOER REKENT AF MET EEN BETAALCODE: EERST DE BON, DAN HET GELD.

   Het bedrag staat pas vast als de verkoop geschreven is (serverprijzen), en een betaalcode wordt geind met een
   eigen vastlegging, halverwege het verzoek. Op PostgreSQL kan het verzoek zelf daarna nog botsen, bijvoorbeeld met
   een collega die hetzelfde artikel verkoopt. Wat bij het geld hoort, moet er dus eerder staan dan het geld.

   Bon, voorraad en klantdossier liggen daarom vast VOOR er geld beweegt (nuVast, ../../db/blijvend.js). Botst dat,
   dan is er niets afgeschreven. Tot het geld binnen is draagt de bon `betaling`: hij staat open.

   OF ER BETAALD IS, WEET DE BETALING ZELF. Zij draagt het bonnummer (../pay/kas-bezit.js), dus na elk antwoord dat geen
   ja is, vragen we het haar (`vanBon`) en raden we niet naar foutcodes:
   - betaald: de bon wordt afgesloten, met wie er betaalde. Meer verandert er na het geld niet, want dat kan botsen;
   - niets geboekt: een tegenboeking (./annulering.js). Die blijft staan, ook al is het antwoord een weigering;
   - nog niet zeker: de bon blijft open. Wie hetzelfde opnieuw afrekent, maakt hem af; komt niemand terug, dan ziet
     ./openbonnen.js hem na.

   WIE OPNIEUW AFREKENT, BETAALT NIET TWEE KEER. Een code hoort bij een bon, in welke vorm de klant haar ook toont.
   Staat die bon nog open, dan gaat DIE verder. Komt dezelfde klant met een nieuwe code voor precies hetzelfde mandje,
   terwijl er nog zo'n bon van hem openstaat, dan ook: hij kreeg geen antwoord en maakte een verse code. Een ander
   mandje is wel een nieuwe verkoop, en vraagt een nieuwe code.

   EEN BON WORDT EEN KEER AFGESLOTEN, ook als iemand twee keer tikt: wie hem al gesloten vindt, meldt dezelfde verkoop
   met `herhaald`, en maakt dus geen tweede factuur. Handelen twee verzoeken hem precies tegelijk af (sluiten of
   terugdraaien), dan botst het tweede op `kwijting`: dat merk is elke keer anders. */
'use strict';
const { blijvend, nuVast } = require('../../db/blijvend');
const { vorm } = require('../pay/kasinnen');

const OPEN = 'De betaling is nog niet bevestigd en de bon staat open. Reken zo precies hetzelfde opnieuw af; een nieuwe code van dezelfde klant mag ook, hij betaalt niet twee keer.';
const NIET_DOOR = 'De betaling ging niet door en er is niets afgeschreven. Reken opnieuw af.';
const inEuro = bedrag => '€ ' + Number(bedrag || 0).toFixed(2).replace('.', ',');
const mandje = (rijen, aantal) => JSON.stringify(rijen.map(r => [r.vsku, r[aantal]]).sort());
const kopie = v => JSON.parse(JSON.stringify(v));

module.exports = ({ crypto, save, findSupplier, bewerkCollectie, bonnen, bonErbij, verkoopTerug }) => {
  const afdruk = code => crypto.createHash('sha256').update('winkelvloer|' + vorm(code)).digest('hex');
  const bonVan = (s, id) => bonnen(s.code).find(b => b.id === id);
  // wat andere verzoeken en andere servers intussen met de bonnen deden
  const vers = () => (bewerkCollectie ? bewerkCollectie({ posSales: 'kaart' }, bewerkCollectie.alleenVerversen || (() => {})) : undefined);

  /* `kas` is de betaalkant van dit verzoek (../../routes/supplier/retail.js): `kijk(centen)` raakt niets aan, `int(bon)`
     haalt het geld op met de code, `vanBon(id)` zegt wat er van een bon geworden is, `vervolg(bon)` maakt een betaling
     af die al begonnen was, en `bonStaat()` hoort dat er vanaf nu een bon openstaat.
     `reken()` zegt wat er in het mandje ligt en wat het kost, `schrijf(betaling)` schrijft de verkoop. */
  async function metCode(s, { payCode, klantKey }, kas, reken, schrijf) {
    const nu = reken();
    if (nu.error) return nu;
    const code = afdruk(payCode), wat = mandje(nu.regels, 'aantal'), zelfde = b => mandje(b.items || [], 'qty') === wat;
    let bon = bonnen(s.code).find(b => b.betaling && b.betaling.code === code);
    if (!bon) {
      // een code die niet deugt, laat zo geen bon en geen tegenboeking achter
      const k = await kas.kijk(Math.round(nu.totaal * 100));
      if (k.bon && !bonVan(s, k.bon)) await vers();   // net op een andere server gemaakt
      bon = k.bon && bonVan(s, k.bon);
      if (bon && !bon.betaling) {
        if (!bon.geannuleerd && zelfde(bon)) return { ok: true, sale: bon, herhaald: true };
        bon = null;
      }
      if (!bon && k.error) return { status: k.status || 400, error: k.error };
      for (const b of bon ? [] : bonnen(s.code).filter(b => b.betaling && zelfde(b)))
        if ((await kas.vanBon(b.id)).van === k.van) { bon = b; break; }
    }
    if (!bon) {
      const r = schrijf({ code });
      return r.error ? r : innen(s, r.sale.id, { kas, klantKey });
    }
    if (!zelfde(bon)) return { status: 409, error: 'Met deze code staat nog een bon open van ' + inEuro(bon.total) + ' (' +
      bon.items.map(i => i.qty + 'x ' + i.name).join(', ') + '). Reken die eerst af met deze code, en dit mandje met een nieuwe.' };
    return innen(s, bon.id, { kas, hervat: true });
  }

  /* `hervat`: deze bon lag al vast, dus eerst de vraag wat er van zijn betaling geworden is. */
  async function innen(s, bonId, { kas, klantKey, hervat }) {
    if (!hervat) await nuVast(bewerkCollectie, { suppliers: 'lijst', posSales: 'kaart', ...(klantKey ? { retailApart: 'lijst' } : {}) });
    kas.bonStaat();
    // na elke vastlegging opnieuw opzoeken: wat je van ervoor vasthoudt, hoort bij de stand van toen
    const vast = kopie(bonVan(s, bonId));
    const vanBon = async () => { try { return await kas.vanBon(bonId); } catch (e) { return { bezig: true }; } };
    let p = hervat ? await vanBon() : {};
    if (!p.ok) {
      try { p = p.bezig ? await kas.vervolg(vast) : await kas.int(vast); }
      catch (e) {
        console.error('[winkelvloer] het innen gaf geen antwoord, bon ' + bonId + ':', (e && e.message) || e);
        p = { status: 503, error: NIET_DOOR };
      }
      if (p.error) {
        const u = await vanBon();
        // `..._BEZIG`: een ander verzoek heeft deze code net opgepakt, en is misschien nog niet bij de betaling
        if (u.bezig || (!u.ok && /_BEZIG$/.test(p.code))) return { status: p.status >= 500 ? p.status : 409, error: OPEN };
        if (!u.ok) {
          blijvend(() => terug(s, vast));
          return { status: p.status || 400, error: p.error };
        }
        p = u;
      }
    }
    return sluit(s, vast, p.van);
  }

  /* De gewone kassa bewaart maar een paar honderd bonnen: viel deze er intussen af, dan komt hij terug. */
  const bonNu = (s, vast) => bonVan(s, vast.id) || (bonErbij(s.code, kopie(vast)), bonVan(s, vast.id));
  function terug(s, vast) { if (bonNu(s, vast).betaling) verkoopTerug(findSupplier(s.code), { id: vast.id }); }
  async function sluit(s, vast, van) {
    await vers();
    const bon = bonNu(s, vast);
    if (bon.geannuleerd) return { status: 409, error: 'De betaling van ' + van +
      ' is binnen, maar deze bon was intussen teruggedraaid. Betaal het bedrag terug voor u opnieuw afrekent.' };
    if (!bon.betaling) return { ok: true, sale: bon, herhaald: true };
    bon.betaler = van; bon.kwijting = crypto.randomBytes(4).toString('hex'); delete bon.betaling;
    save();
    return { ok: true, sale: bon };
  }

  return { metCode, sluit, terug };
};

/* De factuur van een bon van de winkelvloer, voor kern/lidacties/factuur.js. */
module.exports.factuurVan = (zaak, bon, codenaam) => ({ supplierCode: zaak.code, supplierNaam: zaak.name,
  codenaam: codenaam || bon.betaler || (bon.klant && bon.klant.codenaam), koper: { naam: codenaam || bon.betaler || 'Klant' },
  regels: (bon.items || []).map(i => ({ omschrijving: i.naam || i.name || 'Artikel', aantal: i.qty, stuk: i.price || i.prijs })),
  methode: bon.method || 'contant', ref: bon.id });
module.exports.OPEN = OPEN;
