
const { magBij } = require('./eigendom');/* RTG Bank, deel "krediet": leningen en creditcard-krediet. Een lid vraagt een
   lening aan; het kantoor beslist (mens beslist, nooit de AI): afwijzen kan een
   medewerker alleen, goedkeuren vraagt er twee. De rente loopt per dag over wat
   nog openstaat (besluit eigenaar, 30 december 2026). Bij goedkeuring stort de bank het bedrag op de rekening (vanaf extern:krediet) en ontstaat een
   openstaand saldo dat het lid aflost; de rente gaat naar rtg:reserve. Rood staan
   op de betaalrekening is de andere kredietvorm en zit al in de rekening-bodem.
   Krijgt de gedeelde ctx van kern/bank/index.js. */
module.exports = (ctx) => {
  const { db, save, crypto, nu, d, boekAsync, rekMeta, bankregie, seintje, saldoVan, bodem, MAX_CENTEN, metIdem } = ctx;

  const RENTE_BP = 700;              // 7% per jaar op de openstaande hoofdsom (standaard)
  /* De bovengrens is die van EEN boeking: hij stond op 50 miljoen, terwijl storten boven
     1 miljoen altijd werd geweigerd. Zo'n aanvraag kon dus nooit worden goedgekeurd. */
  const DAG_MS = 86400000;
  /* Een cent rente is JAAR stukjes: rest in centen x basispunten x dagen. Zo blijft wat
     nog geen hele cent is staan voor de volgende keer, zonder afronding onderweg. */
  const JAAR = 10000 * 365;
  const bezig = new Set();
  /* Schrijf de hele dagen sinds de vorige keer bij. Een lening van voor de dagrente
     heeft geen begindatum en begint vandaag: niemand krijgt achteraf rente erbij. */
  function renteBij(k) {
    if (!Number.isFinite(k.renteAt)) { k.renteAt = nu(); k.renteStukjes = 0; }
    const dagen = Math.floor((nu() - k.renteAt) / DAG_MS);
    if (dagen <= 0) return;
    k.renteStukjes += k.restCenten * k.renteBp * dagen;
    k.renteAt += dagen * DAG_MS;
  }
  /* De bankronde zet de teller aan bij leningen van voor de dagrente (besluit eigenaar,
     30 december 2026). Anders begon hij pas bij de eerste aflossing. */
  function dagrenteStart() {
    const oud = (d().bankKredieten || []).filter(k => k.status === 'goedgekeurd' && !Number.isFinite(k.renteAt));
    if (oud.length) { oud.forEach(renteBij); save(); }
    return oud.length;
  }
  const renteCenten = k => Math.floor((k.renteStukjes || 0) / JAAR);
  function kredieten() { if (!Array.isArray(d().bankKredieten)) d().bankKredieten = []; return d().bankKredieten; }
  /* Rekent mee tot vandaag zonder iets te schrijven: dit is ook een lezing. */
  const renteVandaag = k => { const kijk = { ...k }; if (k.status === 'goedgekeurd') renteBij(kijk); return renteCenten(kijk); };
  const publiek = k => ({ renteOpenCenten: renteVandaag(k), id: k.id, iban: k.iban, bedragCenten: k.bedragCenten, restCenten: k.restCenten,
    looptijdMnd: k.looptijdMnd, renteBp: k.renteBp, status: k.status, aangevraagd: k.aangevraagd, besluitAt: k.besluitAt || null });

  async function aanvraag({ iban, euro, looptijdMnd, codenaam, idem }) {
    const m = rekMeta(iban);
    if (!magBij(m, codenaam)) return { status: 404, error: 'De rekening bestaat niet.' };
    const centen = Math.round(Number(euro) * 100);
    if (!Number.isFinite(centen) || centen < 10000 || centen > MAX_CENTEN) return { status: 400, error: 'Vraag een lening tussen 100 en ' + MAX_CENTEN / 100000000 + ' miljoen euro aan.' };
    const mnd = Math.round(Number(looptijdMnd));
    if (!Number.isFinite(mnd) || mnd < 1 || mnd > 360) return { status: 400, error: 'Kies een looptijd tussen 1 en 360 maanden.' };
    // een herhaald verzoek na een haperende lijn is dezelfde aanvraag, geen tweede
    return metIdem(idem ? 'kredietvraag:' + iban + ':' + idem : null, 'kredietvraag|' + iban + '|' + centen + '|' + mnd, async () => {
    const k = { id: 'KR' + crypto.randomBytes(5).toString('hex').toUpperCase(), iban, codenaam: m.codenaam,
      bedragCenten: centen, restCenten: 0, looptijdMnd: mnd, renteBp: RENTE_BP, status: 'aangevraagd', aangevraagd: nu() };
    kredieten().unshift(k);
    if (kredieten().length > 20000) kredieten().pop();
    save();
    seintje(m.codenaam);
    return { ok: true, krediet: publiek(k) };
    });
  }
  function lijst(codenaam) {
    const c = String(codenaam || '').trim();
    return { ok: true, kredieten: kredieten().filter(k => k.codenaam === c).map(publiek) };
  }
  // het kantoor: alle openstaande aanvragen die een besluit nodig hebben
  function openstaand() {
    return { ok: true, aanvragen: kredieten().filter(k => k.status === 'aangevraagd').map(k => ({ ...publiek(k), codenaam: k.codenaam })) };
  }
  /* Kan deze aanvraag nog goedgekeurd worden? De eerste medewerker hoort dat meteen,
     niet de collega die daarna bevestigt. */
  function keur(id) {
    const k = kredieten().find(x => x.id === id);
    if (!k) return { status: 404, error: 'Deze aanvraag bestaat niet meer.' };
    if (k.status !== 'aangevraagd') return { status: 409, error: 'Over deze aanvraag is al beslist.' };
    return { ok: true, krediet: publiek(k) };
  }
  /* Het besluit (kantoor). Goedkeuren vraagt twee verschillende mensen; `door` draagt
     hun sleutels en komt uit de sessie, via de tweede handtekening. Bij akkoord stort de bank de hoofdsom op de rekening
     en zet het openstaande saldo; bij afwijzing blijft er niets staan. */
  async function besluit({ id, akkoord, door }) {
    const mag = keur(id);
    if (mag.error) return mag;
    const k = kredieten().find(x => x.id === id);
    if (akkoord !== true) { k.status = 'afgewezen'; k.besluitAt = nu(); save(); seintje(k.codenaam); return { ok: true, krediet: publiek(k) }; }
    const mensen = [...new Set((door || []).filter(Boolean))];
    if (mensen.length < 2) return { status: 403, error: 'Een lening goedkeuren vraagt twee verschillende medewerkers.' };
    const b = await boekAsync({ van: 'extern:krediet', naar: k.iban, centen: k.bedragCenten, soort: 'lening', oms: 'Lening ' + k.id, ref: 'kantoor' });
    if (b.error) return b;
    k.status = 'goedgekeurd'; k.restCenten = k.bedragCenten; k.besluitAt = nu();
    k.goedgekeurdDoor = mensen; k.renteAt = k.besluitAt; k.renteStukjes = 0;
    save();
    seintje(k.codenaam);
    return { ok: true, krediet: publiek(k) };
  }
  /* Aflossen: eerst de rente tot vandaag (per dag over het openstaande bedrag, naar
     rtg:reserve), dan het afgeloste deel terug naar extern:krediet. De rente gaat voor:
     lukt die boeking niet, dan is er ook niets afgelost. */
  async function aflossing({ id, centen, codenaam, idem }) {
    const k = kredieten().find(x => x.id === id);
    if (!magBij(k, codenaam)) return { status: 404, error: 'Deze lening bestaat niet.' };
    const gevraagd = Math.round(Number(centen));
    /* De sleutel gaat voor de controles hieronder: de herhaling van de LAATSTE aflossing
       hoort hetzelfde antwoord te krijgen, niet "hier valt niets af te lossen". */
    return metIdem(idem ? 'aflossing:' + id + ':' + idem : null, 'aflossing|' + id + '|' + gevraagd,
      () => losAf(k, gevraagd), { geld: 'boekt rente en aflossing van een lening' });
  }
  async function losAf(k, gevraagd) {
    if (k.status !== 'goedgekeurd' || k.restCenten <= 0) return { status: 409, error: 'Op deze lening valt niets af te lossen.' };
    const c = Math.min(gevraagd, k.restCenten);
    if (!Number.isFinite(c) || c < 1) return { status: 400, error: 'Dat bedrag kan niet.' };
    /* Twee aflossingen tegelijk zouden dezelfde rente allebei innen. */
    if (bezig.has(k.id)) return { status: 409, error: 'Er loopt al een aflossing op deze lening. Probeer het zo opnieuw.' };
    bezig.add(k.id);
    try {
      renteBij(k);
      const rente = renteCenten(k);
      if (saldoVan(k.iban) - c - rente < bodem(k.iban)) return { status: 402, error: 'Er staat te weinig op de rekening voor de aflossing en de rente samen.' };
      if (rente > 0) {
        const r = await boekAsync({ van: k.iban, naar: 'rtg:reserve', centen: rente, soort: 'kredietrente', oms: 'Rente ' + k.id });
        if (r.error) return r;
        k.renteStukjes -= rente * JAAR;
        save();
      }
      const b = await boekAsync({ van: k.iban, naar: 'extern:krediet', centen: c, soort: 'aflossing', oms: 'Aflossing ' + k.id });
      if (b.error) return b;
      k.restCenten -= c;
      if (k.restCenten <= 0) k.status = 'afgelost';
      save();
      seintje(k.codenaam);
      return { ok: true, krediet: publiek(k), rentebetaaldCenten: rente };
    } finally { bezig.delete(k.id); }
  }

  return { bankKredietAanvraag: aanvraag, bankKredieten: lijst, bankKredietOpenstaand: openstaand, bankKredietKeur: keur, bankKredietBesluit: besluit, bankKredietDagrenteStart: dagrenteStart, bankKredietAflossing: aflossing };
};
