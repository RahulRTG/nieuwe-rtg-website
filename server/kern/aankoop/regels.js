/* Mag deze aankoop op rekening van deze zaak, en moet er eerst iemand naar kijken?
   De regels staan uitgelegd in ./index.js; de getallen komen uit het bestaande beleid. */
'use strict';

module.exports = ({ accounts, beleid, findSupplier, schoon, nu, fout, besteed, opRekening, abonnementVan }) => {
  const eur = c => '€ ' + (c / 100).toFixed(2).replace('.', ',');
  const stil = s => !s || ['geschorst', 'beeindigd'].includes(s.partnerStatus);
  /* Is het beleid onleesbaar, dan gelden de voorzichtige regels: alles langs een manager. */
  const beleidVan = org => { try { return beleid.beleidVan(org) || {}; } catch (e) { return {}; } };
  const plekken = key => { const id = Number(String(key || '').replace('user-', '')); return Number.isSafeInteger(id) && id > 0 ? accounts.staffPositions(id) || [] : []; };

  /* Voor welke zaken mag dit lid zakelijk kopen? `leverancier`: niet bij zichzelf. */
  function werkgevers(key, leverancier) {
    return plekken(key).filter(p => p.supplier_code !== leverancier && !stil(findSupplier(p.supplier_code))).map(p => {
      const b = beleidVan(p.supplier_code);
      return { org: p.supplier_code, naam: findSupplier(p.supplier_code).name, manager: p.role === 'manager',
        kostenplaatsen: b.kostenplaatsen || [], kostenplaatsVerplicht: !!b.kostenplaatsVerplicht,
        akkoordVanaf: b.inkoopVanaf == null ? null : b.inkoopVanaf,
        ...(leverancier ? { opRekening: opRekening().rekeningstand(leverancier, p.supplier_code), kanVragen: opRekening().kanVragen(leverancier, p.supplier_code) } : {}) };
    });
  }

  function akkoordNodig(p, b, centen, budgetOver) {
    const grens = b.inkoopVanaf;
    if (p.role === 'manager') {
      if (!(grens > 0 && centen >= grens)) return null;
      const ander = accounts.listStaff(p.supplier_code).some(s => s.role === 'manager' && s.id !== p.id);
      return ander ? 'Vanaf ' + eur(grens) + ' kijkt een andere manager mee.' : null;
    }
    if (grens == null) return 'Dit bedrijf stelde geen bedrag in; dan beslist een manager over elke aankoop.';
    if (grens > 0 && centen >= grens) return 'Vanaf ' + eur(grens) + ' beslist een manager.';
    return budgetOver ? 'Hiermee komt u boven uw maandbudget van ' + eur(b.budgetPerMaand) + '; een manager beslist.' : null;
  }

  /* Het kenmerk voor op de boeking, of { error }. `centen` rekent het domein uit, nooit de app. */
  function voorstel(key, { org, kostenplaats, reden, centen, leverancier } = {}) {
    const code = String(org || '').toUpperCase().slice(0, 20), p = beleid.werktBij(key, code), s = p && findSupplier(code);
    if (!p || !s) return fout(403, 'U werkt niet bij dit bedrijf. U kunt dit prive boeken.');
    if (stil(s)) return fout(409, s.name + ' kan op dit moment niets op rekening kopen.');
    if (code === leverancier) return fout(409, 'Een bedrijf kan niet bij zichzelf kopen.');
    const nee = leverancier && opRekening().rekeningWeigering(leverancier, code);   // de verkoper kiest (./oprekening.js)
    if (nee) return nee;
    if (!(Number.isSafeInteger(centen) && centen > 0)) return fout(409, 'Hiervan is geen prijs bekend; dan kan het niet op rekening van het bedrijf.');
    const b = beleidVan(code), kp = schoon(kostenplaats, 40), waarom = schoon(reden, 120);
    if (waarom.length < 3) return fout(400, 'Schrijf kort waarvoor deze aankoop is. Uw bedrijf leest dit.');
    if (b.kostenplaatsVerplicht && !kp) return fout(400, 'Kies een kostenplaats; uw bedrijf vraagt die bij elke aankoop.');
    if (kp && (b.kostenplaatsen || []).length && !b.kostenplaatsen.includes(kp)) return fout(400, 'Deze kostenplaats bestaat niet. Kies uit ' + b.kostenplaatsen.join(', ') + '.');
    const al = b.budgetPerMaand ? beleid.besteedDezeMaand(code, key) + besteed(code, p.id) : 0;
    const uitleg = akkoordNodig(p, b, centen, !!b.budgetPerMaand && al + centen > b.budgetPerMaand);
    const alleen = !uitleg && p.role === 'manager' && b.inkoopVanaf > 0 && centen >= b.inkoopVanaf;
    return { kenmerk: { org: code, orgNaam: s.name, staffId: p.id, kostenplaats: kp || null, reden: waarom, centen,
      // bepaalt de commissie (commercie/commissiematrix.js); null = niet vastgelegd, nooit gegokt
      koperAbonnement: abonnementVan ? abonnementVan(code) : null,
      status: uitleg ? 'wacht' : 'vrij', uitleg: uitleg || (alleen ? 'Er is geen andere manager om akkoord te geven.' : null), sinds: nu() } };
  }

  // null: nooit ingesteld (dan beslist een manager over elke aankoop); 0: geen akkoord nodig
  const grens = org => { const b = beleidVan(org); return b.inkoopVanaf == null ? null : b.inkoopVanaf; };
  return { werkgevers, voorstel, grens };
};
