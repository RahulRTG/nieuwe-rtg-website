/* EEN AANKOOP OP REKENING VAN EEN BEDRIJF, waar hij ook gedaan wordt.

   Een kamer, een lunch of een bestelling blijft van het domein dat hem uitvoert. Kiest een
   medewerker er bewust Zakelijk bij, dan hangt er een KENMERK aan (`zakelijk`): voor welke
   zaak, waarvoor, op welke kostenplaats, en wat de zaak ervan vond. Er is dus geen tweede
   lijst met aankopen: dit bestand leest de bronnen die zich hieronder melden (`bron`).

   HET BELEID IS DAT VAN RITTEN EN INKOOP (../mobiliteit/reisbeleid.js): `inkoopVanaf`,
   `budgetPerMaand` en de kostenplaatsen. Drie regels daarbij:
   - staat er geen bedrag, dan gaat elke aankoop van een medewerker langs een manager. Anders
     kocht iedereen met een personeelsplek op rekening van een zaak die dit nooit aanzette.
     Een nul is wel een keuze: dan is er geen akkoord nodig;
   - NIEMAND KEURT ZIJN EIGEN AANKOOP GOED. Ook een manager gaat boven de grens langs een
     andere manager. Is er geen andere, dan gaat de aankoop door en staat dat erbij;
   - over het maandbudget heen is geen nee maar een vraag aan de manager.

   TOT HET AKKOORD WEET DE VERKOPER VAN NIETS, net als bij een rit of inkoop.

   DE ZAAK ZIET ALLEEN WAT ZAKELIJK IS. Elke lijst hieronder begint bij het kenmerk; een
   aankoop zonder kenmerk kan er niet in komen. Het kenmerk draagt de personeelsplek en
   geen naam, lidsleutel of codenaam. */
'use strict';
const regels = require('./regels');

module.exports = (deps) => {
  const { accounts, beleid, findSupplier, notify, notifySupplier, schoon, save } = deps;
  const klok = require('../../lib/klok'), nu = () => klok.datum().toISOString();
  const DAG = 86400000, AKKOORD_DAGEN = 14, HERINNER_DAGEN = 7;
  const fout = (status, error) => ({ status, error });
  const eur = c => '€ ' + (c / 100).toFixed(2).replace('.', ',');
  const bronnen = new Map();
  const bron = b => { bronnen.set(b.soort, b); };
  const toets = regels({ accounts, beleid, findSupplier, schoon, nu, fout, besteed, opRekening: () => opRekening, abonnementVan: deps.abonnementVan });

  /* Alle zakelijke aankopen: [bron, rij]. Zonder kenmerk komt een rij hier niet uit. */
  function* alles() { for (const b of bronnen.values()) for (const rij of b.lijst()) if (rij && rij.zakelijk) yield [b, rij]; }
  const vind = (soort, id) => { const b = bronnen.get(String(soort || '')), rij = b && b.lijst().find(x => x && x.zakelijk && String(b.id(x)) === String(id || '')); return rij ? [b, rij] : null; };
  const telt = (b, rij) => ['vrij', 'akkoord'].includes(rij.zakelijk.status) && b.telt(rij);
  function besteed(org, staffId) {
    const maand = nu().slice(0, 7);
    let n = 0;
    for (const [b, rij] of alles()) { const z = rij.zakelijk;
      if (z.org === org && z.staffId === staffId && z.sinds.slice(0, 7) === maand && (z.status === 'wacht' || telt(b, rij))) n += z.centen; }
    return n;
  }

  /* ---- berichten ---- */
  const aanLid = (b, rij, body) => { const key = b.key(rij); if (key) notify(key, { icon: 'rekening', title: 'Zakelijke aankoop', body, scope: 'orders' }); };
  // alleen de managers: wie waarvoor een aankoop vroeg, is niets voor de hele ploeg
  const aanZaak = (z, body) => { if (findSupplier(z.org)) notifySupplier(z.org, { icon: 'rekening', title: 'Zakelijke aankoop', body, alleenVoor: { staffId: null } }); };
  const wie = z => { const s = z.staffId != null && accounts.getStaffByIdAny(Number(z.staffId)); return (s && s.supplier_code === z.org && s.name) || 'oud-medewerker'; };
  // voor een domein dat zelf geen lidsleutel bewaart (eten)
  const lidVan = z => { const s = z.staffId != null && accounts.getStaffByIdAny(Number(z.staffId)); return s && s.supplier_code === z.org && s.member_id != null ? 'user-' + s.member_id : null; };
  const opRekening = require('./oprekening')({ deps, beleid, fout, nu, alles, lidVan });
  /* Het domein roept dit aan als de rij er staat. */
  function gemaakt(soort, id) {
    const g = vind(soort, id); if (!g) return;
    const [b, rij] = g, z = rij.zakelijk;
    if (z.status === 'wacht') aanZaak(z, wie(z) + ' vraagt akkoord voor ' + b.titel(rij) + ' (' + eur(z.centen) + '). Beslis bij Zakelijk.');
  }

  /* ---- het besluit ---- */
  const eigen = (b, rij, actor) => (actor.staffId != null && actor.staffId === rij.zakelijk.staffId) || (!!actor.lidKey && actor.lidKey === b.key(rij));
  function aankoopVanOrg(org, body) { const g = vind(body && body.soort, body && body.id); return g && g[1].zakelijk.org === org ? g : null; }
  async function besluit(org, actor, body) {
    const g = aankoopVanOrg(org, body); if (!g) return fout(404, 'Deze aankoop kennen we niet.');
    const [b, rij] = g, ja = body.akkoord === true, naar = ja ? 'akkoord' : 'geweigerd', z = rij.zakelijk;
    if (z.status === naar) return { ok: true, herhaald: true };
    if (z.status !== 'wacht') return fout(409, 'Deze aankoop wacht niet meer op akkoord.');
    if (eigen(b, rij, actor)) return fout(403, 'U kunt uw eigen aankoop niet goedkeuren. Vraag een andere manager.');
    const toelichting = schoon(body.toelichting, 200) || null;
    if (ja) {
      if (!b.key(rij) || !beleid.werktBij(b.key(rij), org)) return fout(409, 'Deze medewerker werkt hier niet meer. Wijs de aankoop af.');
      const nee = opRekening.rekeningWeigering(b.verkoper(rij), org);
      if (nee) return fout(409, findSupplier(b.verkoper(rij)).name + ' verkoopt niet meer op rekening aan uw bedrijf. Wijs de aankoop af.');
      const r = await b.vrijgeven(rij);
      if (r && r.error) return fout(r.status || 409, r.error);
    }
    await sluit(b, rij, naar, { besluitDoor: schoon(actor.name, 60) || 'manager', toelichting });
    aanLid(b, rij, ja ? 'Goedgekeurd: ' + b.titel(rij) + '. De bestelling is verstuurd.'
      : 'Niet goedgekeurd: ' + b.titel(rij) + (toelichting ? '. ' + toelichting : '') + '. U kunt dit zelf nog prive boeken.');
    return { ok: true };
  }
  function sluit(b, rij, status, extra) {
    Object.assign(rij.zakelijk, { status, at: nu() }, extra);
    const uit = status !== 'akkoord' ? b.stoppen(rij, status) : null;
    save();
    return Promise.resolve(uit).catch(() => null); // het domein ruimt op; de aanvraag is hoe dan ook dicht
  }
  /* De zaak trekt een al goedgekeurde aankoop in, bijvoorbeeld als iemand uit dienst gaat. */
  async function trekIn(org, actor, body) {
    const g = aankoopVanOrg(org, body); if (!g) return fout(404, 'Deze aankoop kennen we niet.');
    const [b, rij] = g, reden = schoon(body.reden, 200);
    if (rij.zakelijk.status === 'geannuleerd') return { ok: true, herhaald: true };
    if (reden.length < 3) return fout(400, 'Schrijf kort waarom; uw medewerker leest dit.');
    const r = await b.intrekken(rij);
    if (r && r.error) return fout(r.status || 409, r.error);
    const na = aankoopVanOrg(org, body); if (!na) return { ok: true };
    Object.assign(na[1].zakelijk, { status: 'geannuleerd', at: nu(), besluitDoor: schoon(actor.name, 60) || 'manager', toelichting: reden });
    save();
    aanLid(b, na[1], 'Uw bedrijf heeft ' + b.titel(na[1]) + ' ingetrokken: ' + reden);
    return { ok: true };
  }
  /* De medewerker (of de verkoper) zegt af: het domein meldt het hier. */
  function aankoopGestopt(soort, id, door) {
    const g = vind(soort, id); if (!g) return;
    const z = g[1].zakelijk, wachtte = z.status === 'wacht';
    if (['geweigerd', 'verlopen', 'geannuleerd'].includes(z.status)) return;
    Object.assign(z, { status: 'geannuleerd', at: nu() });
    save();
    aanZaak(z, g[0].titel(g[1]) + ' van ' + wie(z) + (wachtte ? ' hoeft geen akkoord meer; de aanvraag is ingetrokken.' : door === 'verkoper' ? ' gaat niet door; de verkoper zegde af.' : door === 'noshow' ? ' is niet gebruikt. Er komt geen factuur.' : ' is geannuleerd.'));
  }

  /* ---- het einde als niemand reageert ---- */
  function loopAf() {
    let n = opRekening.sluitVragen();
    const oud = (at, dagen) => klok.nu() - Date.parse(at) > dagen * DAG;
    for (const [b, rij] of [...alles()]) {
      const z = rij.zakelijk, bez = z.bezwaar;
      if (z.status === 'wacht' && (oud(z.sinds, AKKOORD_DAGEN) || b.teLaat(rij))) {
        sluit(b, rij, 'verlopen', {}); n++;
        aanLid(b, rij, 'Er kwam geen akkoord voor ' + b.titel(rij) + '. De aanvraag is vervallen.');
        aanZaak(z, 'Niemand besliste op tijd over ' + b.titel(rij) + ' van ' + wie(z) + '. De aanvraag is vervallen.');
      }
      if (bez && bez.status === 'open' && !bez.herinnerd && oud(bez.at, HERINNER_DAGEN)) {
        bez.herinnerd = nu(); save(); n++;
        notifySupplier(b.verkoper(rij), { icon: 'rekening', title: 'Factuur nog in bespreking', body: z.orgNaam + ' wacht op uw antwoord over factuur ' + z.factuur.nummer + '.', alleenVoor: { staffId: null } });
      }
    }
    return n;
  }

  const kern = { deps, fout, nu, eur, bronnen, vind, aankoopVanOrg, alles, telt, wie, aanLid, aanZaak };
  const beeld = require('./overzicht')(kern), geld = require('./factuur')(kern);

  return Object.freeze({ bron, voorstel: toets.voorstel, werkgevers: toets.werkgevers, grens: toets.grens, gemaakt, gestopt: aankoopGestopt, besluit, trekIn, loopAf, lidVan,
    // hetzelfde beleid als bij ritten en inkoop, voor een zaak zonder reisscherm
    beleid: org => beleid.beleidLees(org).beleid, beleidZet: (org, velden, door) => beleid.beleidZet(org, velden, door),
    vergeet: require('./vergeet'), rekeningVraag: opRekening.vraagAan, rekeningBesluit: opRekening.beslisRekening, rekeningBedrijven: opRekening.rekeningBedrijven, ...beeld, ...geld });
};
