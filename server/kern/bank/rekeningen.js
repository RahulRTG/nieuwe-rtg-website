
const { magBij } = require('./eigendom');/* RTG Bank, deel "rekeningen": het openen, tonen, bevriezen en sluiten van
   rekeningen, en de IBAN-uitgifte. Een IBAN is een echt geldig NL-nummer (mod-97),
   met RTG's eigen bankcode -- zo voelt de eigen bank meteen echt en kunnen externe
   systemen (SEPA) er straks mee overweg. Rekening-identiteit hangt aan de codenaam;
   een lid kan meerdere rekeningen hebben (betaal, spaar, zakelijk). Krijgt de
   gedeelde ctx van kern/bank/index.js. */
module.exports = (ctx) => {
  const { db, save, crypto, nu, SOORTEN, rekeningen, rekMeta, saldoVan, boek, bankregie, keyVanCodenaam, findSupplier, seintje, metIdem } = ctx;

  // IBAN mod-97: letters -> getallen (A=10..Z=35), controlegetal = 98 - (rest mod 97).
  function mod97(str) {
    let rest = 0;
    for (const ch of str) { const v = /[A-Z]/.test(ch) ? (ch.charCodeAt(0) - 55) : ch; rest = (rest * (String(v).length === 2 ? 100 : 10) + Number(v)) % 97; }
    return rest;
  }
  function ibanControle(landcode, bban) {
    const verplaatst = bban + landcode + '00';
    const rest = mod97(verplaatst);
    const controle = 98 - rest;
    return String(controle).padStart(2, '0');
  }
  function genIban() {
    const { landcode, bankcode } = bankregie.bankIbanParams();
    for (let poging = 0; poging < 30; poging++) {
      let rek = '';
      for (let i = 0; i < 10; i++) rek += crypto.randomInt(0, 10);
      const bban = bankcode + rek;
      const iban = landcode + ibanControle(landcode, bban) + bban;
      if (!rekMeta(iban)) return iban;
    }
    return null;
  }

  /* Een rekening openen voor een codenaam. In productie hangt hier een KYC-stap
     voor; in demo opent hij direct. We bewaren de CANONIEKE codenaam (zoals de
     identiteitsgids hem kent), zodat de eigenaarschapscheck later altijd klopt,
     ongeacht hoofdletters. Een betaalrekening krijgt meteen de standaard
     rood-staan-ruimte uit de boardroom (bankregie). */
  /* EEN TWEEDE TIK OPENT GEEN TWEEDE REKENING.

     Dit ontbrak, en de idempotentieproef bewees het: twee keer aankloppen gaf
     twee IBAN's. `/api/bank/` staat als geheel op de EIGEN-lijst van
     server/middleware/idempotentie.js -- "de bank doet het zelf" -- en dat was
     waar voor storten en SEPA maar niet hier. Precies het gat waar de kop van
     dat bestand voor waarschuwt bij een blanket-prefix.

     Zelfde vorm als ./overboeken.js en ./incasso.js: metIdem uit de gedeelde
     sleutelruimte `bankIdem`, met een AFDRUK erbij zodat dezelfde sleutel met
     een andere aanvraag niet stilletjes het oude antwoord krijgt. De kantoorvariant vereist een sleutel en een serverbepaalde actor;
     bestaande leden-, zaak- en entiteitcallers behouden hun contract. */
  async function open({ codenaam, soort = 'betaal', naam, wie, idem, kantoorActor }) {
    const ruw = String(codenaam || '').trim();
    if (!ruw) return { status: 400, error: 'Voor wie is de rekening?' };
    if (!SOORTEN[soort]) return { status: 400, error: 'Onbekende rekeningsoort.' };
    /* Een zaak bankiert onder de eigen vlag 'zaak:<code>' (het financiele
       hart): die staat niet in de ledengids, dus geen codenaam-opzoek. */
    let c;
    if (ruw.startsWith('zaak:')) {
      if (wie === 'kantoor') {
        const zaak = typeof findSupplier === 'function' ? await findSupplier(ruw.slice(5)) : null;
        if (!zaak || !zaak.code) return { status: 404, error: 'Die zaak kennen we niet.' };
        c = 'zaak:' + zaak.code;
      } else c = ruw;
    }
    /* Een entiteit uit de concerngraaf bankiert onder 'entiteit:<id>' (./entiteit.js),
       en ALLEEN langs die ene weg: de kantoorroute neemt de codenaam uit het verzoek. */
    else if (ruw.startsWith('entiteit:')) { if (wie !== 'entiteit') return { status: 404, error: 'Die codenaam kennen we niet.' }; c = ruw; }
    else {
      let rec; try { rec = await keyVanCodenaam(ruw); } catch (e) { rec = null; }
      if (!rec) return { status: 404, error: 'Die codenaam kennen we niet.' };
      c = rec.codename || ruw;
    }
    if (wie === 'kantoor' && (typeof idem !== 'string' || !idem.trim() || idem.length > 200 || !kantoorActor))
      return { status: 400, error: 'Een kantooractor en geldige herhaalsleutel zijn verplicht.' };
    const sleutel = wie === 'kantoor'
      ? 'rekopen-kantoor:' + JSON.stringify([String(kantoorActor), idem])
      : (idem ? 'rekopen:' + c + ':' + idem : null);
    const afdruk = wie === 'kantoor'
      ? JSON.stringify(['rekopen-kantoor', c, soort, String(naam || '')])
      : 'rekopen|' + c + '|' + soort + '|' + String(naam || '');
    return metIdem(sleutel, afdruk, () => {
      const eigen = Object.values(rekeningen()).filter(m => m.codenaam === c);
      if (eigen.length >= 12) return { status: 429, error: 'Het maximaal aantal rekeningen is bereikt.' };
      const iban = genIban();
      if (!iban) return { status: 500, error: 'Kon geen IBAN uitgeven; probeer het opnieuw.' };
      const meta = { iban, codenaam: c, soort, naam: String(naam || SOORTEN[soort]).replace(/[<>]/g, '').slice(0, 40),
        geopend: nu(), roodLimiet: soort === 'betaal' ? bankregie.bankRoodStandaard() : 0, bevroren: false, doelCenten: 0, door: wie || 'lid' };
      rekeningen()[iban] = meta;
      save();
      seintje(c);
      return { ok: true, rekening: publiek(meta) };
    });
  }


  const publiek = m => ({ iban: m.iban, soort: m.soort, soortLabel: SOORTEN[m.soort], naam: m.naam,
    saldoCenten: saldoVan(m.iban), roodLimiet: m.roodLimiet || 0, bevroren: !!m.bevroren, doelCenten: m.doelCenten || 0, geopend: m.geopend });

  function vanLid(codenaam) {
    const c = String(codenaam || '').trim();
    const eigen = Object.values(rekeningen()).filter(m => m.codenaam === c).sort((a, b) => a.geopend - b.geopend);
    return { ok: true, rekeningen: eigen.map(publiek),
      totaalCenten: eigen.reduce((s, m) => s + Math.max(0, saldoVan(m.iban)), 0) };
  }
  function rekeningDetail(iban, codenaam) {
    const m = rekMeta(iban);
    if (!magBij(m, codenaam)) return { status: 404, error: 'De rekening bestaat niet.' };
    return { ok: true, rekening: publiek(m) };
  }

  // een rekening bevriezen/ontdooien (lid zelf bij verlies, of het kantoor)
  function bevries(iban, aan, codenaam) {
    const m = rekMeta(iban);
    if (!magBij(m, codenaam)) return { status: 404, error: 'De rekening bestaat niet.' };
    m.bevroren = aan === true;
    save();
    seintje(m.codenaam);
    return { ok: true, iban, bevroren: m.bevroren };
  }
  // de rood-staan-ruimte van een betaalrekening zetten (boardroom of kantoor)
  /* DE KEURING APART VAN HET ZETTEN. Rood staan gaat sinds 9 september langs een
     tweede handtekening (kern/kantoor/tweedehandtekening.js), dus de invoer
     hoort bij de AANVRAAG te worden afgekeurd -- de collega die tien minuten
     later tekent, mag geen fout krijgen die niet de zijne is. Hij staat hier en
     niet bij de route: een tweede kopie loopt uiteen (LAT.md regel 4), en dan
     keurt de aanvraag iets anders goed dan de uitvoering doet. */
  function roodKeur(iban, euro) {
    const m = rekMeta(iban);
    if (!m) return { status: 404, error: 'De rekening bestaat niet.' };
    if (m.soort !== 'betaal') return { status: 400, error: 'Rood staan kan alleen op een betaalrekening.' };
    const centen = Math.round(Number(euro) * 100);
    if (!Number.isFinite(centen) || centen < 0 || centen > 5000000) return { status: 400, error: 'Kies tussen 0 en 50.000 euro.' };
    return { ok: true, centen, meta: m };
  }
  function roodZet(iban, euro) {
    const k = roodKeur(iban, euro);
    if (k.error) return k;
    k.meta.roodLimiet = k.centen;
    save();
    return { ok: true, iban, roodLimiet: k.centen };
  }
  // een lege rekening sluiten; met saldo kan het niet (eerst leegmaken)
  function sluit(iban, codenaam) {
    const m = rekMeta(iban);
    if (!magBij(m, codenaam)) return { status: 404, error: 'De rekening bestaat niet.' };
    if (saldoVan(iban) !== 0) return { status: 409, error: 'Maak de rekening eerst leeg voordat je hem sluit.' };
    delete rekeningen()[iban];
    save();
    seintje(m.codenaam);
    return { ok: true, gesloten: iban };
  }

  /* De leden-opt-in staat in ./ledenbank.js: dat is de vraag die alleen een LID
     krijgt (gaat de bank voor u open, en heeft u ja gezegd), en sinds
     13 september 2026 het enige deel van de bank met een eigen
     duurzaamheidseis. De mechaniek hierboven geldt net zo goed voor een zaak. */
  const ledenbank = require('./ledenbank')(ctx, { open, vanLid });

  return {
    genIban, ibanControle,
    rekeningOpen: open, rekeningenVanLid: vanLid, rekeningDetail: rekeningDetail,
    rekeningBevries: bevries, rekeningRoodZet: roodZet, rekeningRoodKeur: roodKeur, rekeningSluit: sluit,
    bankLedenOverzicht: ledenbank.bankLedenOverzicht, bankLedenAkkoord: ledenbank.bankLedenAkkoord
  };
};
