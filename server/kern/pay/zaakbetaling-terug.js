/* De terugweg van zaakbetaling, onder dezelfde Pay-eigenaar. De bestaande
   receipt/vlucht gaat vóór huidig saldo. Geen reconstructie van verdwenen
   ontvangsten of onzekere geldbewegingen; bijlageOpen blijft gedeeltelijk. */
'use strict';
const bewijsFout = () => ({ status: 409, code: 'BETAALBEWIJS_CONFLICT',
  error: 'De bestaande terugbetaalontvangst vereist controle.' });
const bronGeldig = bron => bron && typeof bron === 'object' && !Array.isArray(bron) &&
  ['payIdem', 'payIdemAfdruk'].every(k => bron[k] === undefined ||
    (bron[k] && typeof bron[k] === 'object' && !Array.isArray(bron[k])));

// De idem-behoudhook en de pure lezer gebruiken exact dezelfde domeincontrole.
function geldigeOntvangst(sleutel, r, afdruk) {
  try {
    if (!r || typeof r !== 'object' || Array.isArray(r) || r.ok !== true || Object.hasOwn(r, 'error') ||
        (r.status !== undefined && r.status !== 200) ||
        (r.saldo !== undefined && (!Number.isSafeInteger(r.saldo) || r.saldo < 0))) return false;
    const b = r.terugBinding;
    if (!b || typeof b !== 'object' || Array.isArray(b) ||
        !['lid', 'zaak'].every(k => typeof b[k] === 'string' && b[k].length > 0 && b[k].length <= 40) ||
        ![b.centen, b.bijlageCenten].every(n => Number.isSafeInteger(n) && n >= 0) ||
        !Number.isSafeInteger(b.centen + b.bijlageCenten) ||
        !(b.ref === null || typeof b.ref === 'string') || !sleutel.startsWith('zaakterug:' + b.lid + ':') ||
        afdruk !== 'zaakterug|' + JSON.stringify(b)) return false;
    return Object.hasOwn(r, 'bijlageOpen')
      ? r.bijlageOpen === b.bijlageCenten && r.bijlageOpen > 0 && r.terugCenten === b.centen &&
        typeof r.waarschuwing === 'string' && r.waarschuwing.length > 0
      : !Object.hasOwn(r, 'waarschuwing') && r.terugCenten === b.centen + b.bijlageCenten;
  } catch (_) { return false; }
}

module.exports = ({ schoon, rekLid, rekPartner, saldoVan, metIdem, boekAsync, seintje, d }) => {
  function vraag(args) {
    const { codenaam, supplierCode, centen, bijlageCenten, ref, idem } = args || {};
    const lid = schoon(codenaam, 40), zaak = schoon(supplierCode, 40);
    const c = Math.max(0, Math.round(Number(centen) || 0));
    const bij = Math.max(0, Math.round(Number(bijlageCenten) || 0));
    if (!lid || !zaak || !Number.isSafeInteger(c + bij) || (ref != null && typeof ref !== 'string'))
      return { fout: { status: 400, error: 'Lid, zaak, bedrag of referentie van de terugbetaling klopt niet.' } };
    const binding = { lid, zaak, centen: c, bijlageCenten: bij, ref: ref ?? null };
    return { binding, sleutel: idem ? 'zaakterug:' + lid + ':' + idem : null,
      afdruk: 'zaakterug|' + JSON.stringify(binding) };
  }

  /* Alleen de aangeboden bron beoordelen: de aanroeper kiest zijn verse,
     gezaghebbende collectiepoort. Deze lezer bevestigt geen RAM-commit en
     migreert ook geen ring. Null is geen bewijs dat ooit géén geld bewoog. */
  function ontvangstTerugZaak(args, bron = d()) {
    const v = vraag(args);
    if (v.fout || !v.sleutel || !bronGeldig(bron)) return bewijsFout();
    const s = bron.payIdem || {}, a = bron.payIdemAfdruk || {};
    if (!Object.hasOwn(s, v.sleutel) && !Object.hasOwn(a, v.sleutel)) return null;
    if (a[v.sleutel] !== v.afdruk || !geldigeOntvangst(v.sleutel, s[v.sleutel], a[v.sleutel])) return bewijsFout();
    return { ...s[v.sleutel], terugBinding: { ...s[v.sleutel].terugBinding }, herhaald: true };
  }

  async function terugZaak(args) {
    const v = vraag(args);
    if (v.fout) return v.fout;
    const { lid, zaak, centen: c, bijlageCenten: bij, ref } = v.binding;
    const bron = d();
    // Een halve ontvangst is geen toestemming voor nieuw werk. De ontvangst zelf
    // gaat langs metIdem: diens vluchtcontrole moet vóór receiptvalidatie blijven.
    if (!bronGeldig(bron) || (v.sleutel && Object.hasOwn(bron.payIdemAfdruk || {}, v.sleutel) !==
        Object.hasOwn(bron.payIdem || {}, v.sleutel))) return bewijsFout();
    const terugBinding = v.binding;
    return metIdem(v.sleutel, v.afdruk, async () => {
      if (c === 0 && bij === 0) return { ok: true, terugCenten: 0, terugBinding };
      const van = rekPartner(zaak);
      if (saldoVan(van) < c + bij)
        return { status: 402, code: 'zaak-te-weinig',
          error: 'De zaak heeft op dit moment te weinig saldo om terug te betalen. Neem contact op met de zaak.' };
      if (c > 0) {
        const b = await boekAsync({ van, naar: rekLid(lid), centen: c, soort: 'terug', oms: args.oms || 'Terugbetaald', ref });
        if (b.error) return b;
      }
      if (bij > 0) {
        const t = await boekAsync({ van, naar: 'extern:treasury', centen: bij, soort: 'terug',
          oms: (args.oms || 'Terugbetaald') + ' (bijlage retour)', ref });
        // Het lid-deel is al terug. Een retry betaalt dat niet nogmaals en
        // noemt de nog openstaande bijlage nooit voltooid.
        if (t.error) return { ok: true, terugCenten: c, bijlageOpen: bij, waarschuwing: t.error, terugBinding };
      }
      seintje(lid);
      return { ok: true, terugCenten: c + bij, saldo: saldoVan(rekLid(lid)), terugBinding };
    }, { afwikkeling: 'terugbetaling van een zaakbetaling aan het lid dat haar deed' });
  }
  return { terugZaak, ontvangstTerugZaak };
};
module.exports.geldigeOntvangst = geldigeOntvangst;
