/* CIVILIS-opvang, wat de lus rond maakt: wie hoort het, hoe trek je iets terug, hoe is het
   klaar, en wat gebeurt er als niemand antwoordt.

   Een weigering zei "de zaakverantwoordelijke zoekt een alternatief", en niemand vertelde
   het de zaakverantwoordelijke. Een aanvraag waar de aanbieder nooit op antwoordde bleef
   voor altijd openstaan. Daarom:

   - elk besluit gaat als bericht naar de ander: de medewerker die aanvroeg, of het account
     dat aan de partnercode hangt. In het bericht staat alleen de codenaam van de zaak;
   - het kantoor kan een aanvraag intrekken en de aanbieder kan een toegezegde plek
     terugnemen, allebei met een reden;
   - VIER uur zonder antwoord geeft een herinnering aan allebei, en na een DAG vervalt de
     aanvraag. Iemand zonder slaapplek wacht niet op een stilte;
   - afronden vraagt een uitkomst. Daarna is er niets meer open. */
'use strict';
const klok = require('../../lib/klok');
const UUR = 3600000, HERINNER = 4 * UUR, VERVAL = 24 * UUR;

module.exports = (ctx, eigen) => {
  const { schoon, audit, save, meld } = ctx;
  const { beschermzaak, partners, reserveringen, reserveringVan, reserveBeeld, kantoor, partnerOpCode, geefPlekTerug, verval, OPEN } = eigen;
  const nu = () => new Date(klok.nu()).toISOString();
  const KANTOOR = '/apps/foundation/os.html', PARTNER = '/apps/foundation/os-portaal.html';

  const zegKantoor = (r, title, body) => meld(r.verantwoordelijke, { icon: 'foundation', title, body: r.codenaam + ': ' + body, link: KANTOOR });
  function zegPartner(r, title, body) {
    const p = partners.vind(r.partnerId), key = p && ctx.codekoppeling ? ctx.codekoppeling.sleutelVan('partner', p.code) : null;
    if (key) meld(key, { icon: 'foundation', title, body: r.codenaam + ': ' + body, link: PARTNER });
  }
  function route(r, fase) { const z = beschermzaak.vind(r.zaakId); if (z && z.stand !== 'gesloten') z.civilisRoute = { fase, bijgewerkt: nu() }; }
  function stopEen(r, status, reden, door) {
    geefPlekTerug(r);
    r.status = status; r.stop = { reden, at: nu() };
    route(r, 'alternatief_nodig');
    audit(door, 'opvang.' + status, r.codenaam, r.id);
    save();
  }

  function trekIn(req, b) {
    b = b || {};
    const r = reserveringVan(b.id);
    if (!r) return { status: 404, error: 'Deze aanvraag bestaat niet.' };
    const g = kantoor(req, r.stad); if (!g.ok) return g;
    if (r.status === 'ingetrokken') return { ok: true, al: true, reservering: reserveBeeld(r) };
    if (!OPEN.includes(verval(r).status)) return { status: 409, error: 'Deze aanvraag loopt niet meer.' };
    const reden = schoon(b.reden, 240);
    if (reden.length < 5) return { status: 400, error: 'Schrijf waarom. De aanbieder leest dit.' };
    stopEen(r, 'ingetrokken', reden, g.w.key);
    zegPartner(r, 'Opvangaanvraag ingetrokken', reden);
    return { ok: true, reservering: reserveBeeld(r) };
  }
  // de aanbieder neemt een toegezegde plek terug (brand, ziekte, een fout in de telling)
  function opvangTerugnemen(code, b) {
    b = b || {};
    const g = partnerOpCode(code); if (!g.ok) return g;
    const r = reserveringVan(b.id);
    if (!r || r.partnerId !== g.p.id) return { status: 404, error: 'Deze reservering hoort niet bij uw organisatie.' };
    if (r.status === 'teruggenomen') return { ok: true, al: true, reservering: reserveBeeld(r) };
    if (verval(r).status !== 'geaccepteerd') return { status: 409, error: 'Alleen een toegezegde plek kunt u terugnemen.' };
    const reden = schoon(b.reden, 240);
    if (reden.length < 5) return { status: 400, error: 'Schrijf waarom, zodat er een andere plek kan worden gezocht.' };
    r.geaccepteerdOp = null; // de plek komt niet terug in de telling: hij is er juist niet
    stopEen(r, 'teruggenomen', reden, 'partner:' + g.p.id);
    zegKantoor(r, 'Opvangplek valt weg', reden + ' Er is een andere plek nodig.');
    return { ok: true, reservering: reserveBeeld(r) };
  }
  function vervolgplan(req, b) {
    b = b || {};
    const r = reserveringVan(b.id);
    if (!r) return { status: 404, error: 'Deze reservering bestaat niet.' };
    const g = kantoor(req, r.stad); if (!g.ok) return g;
    if (r.status !== 'aangekomen' && r.status !== 'vervolg') {
      return { status: 409, error: 'Een vervolgplan volgt op een bevestigde aankomst.' };
    }
    if (r.verantwoordelijke !== g.w.key && !g.w.landelijk) {
      return { status: 403, error: 'Alleen de zaakverantwoordelijke of het landelijke bestuur legt het vervolg vast.' };
    }
    const doel = schoon(b.doel, 240), actie = schoon(b.volgendeActie, 240);
    const op = schoon(b.op, 10);
    if (doel.length < 5 || actie.length < 5 || !/^\d{4}-\d{2}-\d{2}$/.test(op)) {
      return { status: 400, error: 'Vervolg vraagt een begrijpelijk doel, een volgende actie en een datum.' };
    }
    r.status = 'vervolg'; r.vervolgplan = { doel, volgendeActie: actie, op, door: g.w.key, at: nu() };
    const z = beschermzaak.vind(r.zaakId);
    if (z) z.civilisRoute = { fase: 'vervolg_gepland', bijgewerkt: nu() };
    audit(g.w.key, 'opvang.vervolgplan', r.codenaam, op);
    save();
    return { ok: true, reservering: reserveBeeld(r) };
  }

  function opvangAfronden(req, b) {
    b = b || {};
    const r = reserveringVan(b.id);
    if (!r) return { status: 404, error: 'Deze reservering bestaat niet.' };
    const g = kantoor(req, r.stad); if (!g.ok) return g;
    if (r.status === 'afgerond') return { ok: true, al: true, reservering: reserveBeeld(r) };
    if (!['aangekomen', 'vervolg'].includes(r.status)) return { status: 409, error: 'Afronden kan pas na de aankomst.' };
    const uitkomst = schoon(b.uitkomst, 240);
    if (uitkomst.length < 5) return { status: 400, error: 'Schrijf hoe het afliep.' };
    r.status = 'afgerond'; r.afronding = { uitkomst, at: nu(), door: g.w.key };
    route(r, 'afgerond');
    audit(g.w.key, 'opvang.afgerond', r.codenaam, r.id);
    save();
    zegPartner(r, 'Opvang afgerond', 'het verblijf is afgesloten. U hoeft niets te doen.');
    return { ok: true, reservering: reserveBeeld(r) };
  }

  /* De ronde (server/opzet/verloopronde.js). */
  function ronde() {
    let gedaan = 0;
    for (const r of reserveringen()) {
      if (r.status === 'geaccepteerd') { if (verval(r).status === 'vervallen') gedaan++; continue; }
      if (r.status === 'vervolg' && r.vervolgplan && r.vervolgplan.op < nu().slice(0, 10) && !r.vervolgplan.herinnerd) {
        r.vervolgplan.herinnerd = true; gedaan++;
        zegKantoor(r, 'Vervolg na opvang', 'de afgesproken stap was op ' + r.vervolgplan.op + '. Leg een nieuwe stap vast of rond af.');
      }
      if (r.status !== 'aangevraagd') continue;
      const oud = klok.nu() - Date.parse(r.aangevraagdOp);
      if (oud >= VERVAL) {
        stopEen(r, 'vervallen', 'geen antwoord binnen een dag', 'ronde'); gedaan++;
        zegKantoor(r, 'Geen antwoord van de opvang', 'de aanbieder antwoordde niet binnen een dag. Zoek een andere plek.');
        zegPartner(r, 'Opvangaanvraag vervallen', 'er kwam binnen een dag geen antwoord.');
      } else if (oud >= HERINNER && !r.herinnerdAt) {
        r.herinnerdAt = nu(); gedaan++;
        zegKantoor(r, 'Opvang antwoordt nog niet', 'de aanvraag wacht al vier uur. Bel de aanbieder.');
        zegPartner(r, 'Een opvangaanvraag wacht', 'geef aan of er een plek is.');
      }
    }
    if (gedaan) save();
    return { gedaan };
  }
  return { zegKantoor, zegPartner, vervolgplan, trekIn, neemTerug: opvangTerugnemen, rondAf: opvangAfronden, ronde };
};
