/* Kantoren, deel "factuurcorrectie": EEN BETAALDE FACTUUR TERUGBOEKEN.

   De terugweg van /api/pay/saldo. HERSTELBESLUIT.json verklaart dat pad als
   COMPENSATABLE; dit is de uitvoerder die daarbij hoort. Wat hij precies wel en
   niet doet staat in kern/factuurcorrectie.js -- kort: hij draait de heenweg
   niet terug maar boekt ernaast. Stond bij de betaalroutes; sinds hij dezelfde
   sloten draagt als de reisteruggave, woont hij hier ernaast.

   DE GRENZEN ZITTEN IN DEZE ROUTE EN NIET IN DE KERN:
   1. EEN MENS OP NAAM (kluisAuth). Een lid MELDT, een mens van het kantoor
      corrigeert; de gedeelde kantoorcode is niemand.
   2. NOOIT JE EIGEN FACTUUR, ook niet als tweede mens. Wie zichzelf kan
      terugbetalen, bedient een kas.
   3. EEN PASSKEY ZONDER TERUGVAL, gebonden aan dit lid en deze factuur, en vanaf
      BELEID.goedkeuringBovenCenten een TWEEDE mens -- dezelfde grens als bij
      ./reisteruggave.js, want het is hetzelfde soort geld.
   4. DE CODENAAM WORDT AFGELEID. Stond hij in het lijf naast een factuurnummer,
      dan bepaalt de aanroeper op WELKE wallet het geld terechtkomt, los van wie
      de factuur bezit. Nu hangt het geld vast aan de eigenaar van de factuur. */
'use strict';
const { BELEID } = require('../../kern/commercie/besluit');
const { GRONDEN, NIET_GEBOUWD } = require('../../kern/factuurcorrectie-gronden');
const { keurOpgave, keurFactuur, kiesbaar } = require('../../kern/factuurcorrectie/keur');
const ACTIE = 'pay.factuurcorrectie';

module.exports = (ctx) => {
  const { app, officeAuth, kluisAuth, keyVanCodenaam, veilig, afdelingen, kern, zwaar, boardroomUser, tweedeHand } = ctx;
  const VIER_OGEN_VANAF = BELEID.goedkeuringBovenCenten;
  const EIGEN = { status: 403, error: 'Dit is uw eigen factuur. Een collega handelt deze correctie af.' };
  const euro = c => '€ ' + (c / 100).toFixed(2);
  const binding = (u, inv) => 'factuurcorrectie:' + u.id + ':' + inv.id;
  const onderwerpVan = (u, inv) => 'factuur ' + inv.id + ' van ' + u.id;

  function blik({ userId, invoiceId }, mensen) {
    const u = kern.accounts.getUserById(Number(userId));
    if (!u) return { status: 404, error: 'Account niet gevonden.' };
    if ((mensen || []).includes('user-' + u.id)) return EIGEN;
    const md = kern.accounts.getMemberState(u.id);
    const inv = md && (md.invoices || []).find(i => i.id === String(invoiceId || ''));
    const k = keurFactuur(inv);
    return k.ok ? { ok: true, u, inv, centen: k.centen, al: k.al } : k;
  }
  const boek = (u, b, door) => kern.corrigeerFactuur({ own: true, accountId: u.id, wie: 'acc:' + u.id, tier: u.tier || null,
    codenaam: kern.codenaamVan('user-' + u.id), invoiceId: String(b.invoiceId || ''), grond: String(b.grond || ''),
    reden: String(b.reden || ''), door });
  const noteer = (door, inv, r) => { if (r.ok && !r.herhaald) afdelingen.audit(door, 'Factuur ' + inv.id + ' gecorrigeerd: ' + euro(r.teruggeboekt) + ' terug (' + r.correctie.grondLabel + ')'); };

  /* De betaalde facturen van een lid, zodat er iets te kiezen valt. Codenaam in,
     factuurregels uit; dat iemand keek, staat in het auditlog. */
  app.post('/api/office/pay/factuurcorrectie/zoek', kluisAuth, (req, res) => veilig(res, async () => {
    const codenaam = String((req.body || {}).codenaam || '').trim().slice(0, 80);
    const wie = codenaam ? await keyVanCodenaam(codenaam) : null;
    const m = /^user-(\d+)$/.exec(String((wie && wie.key) || ''));
    if (!m) return { status: 404, error: 'Geen lid met deze codenaam. Let op de spelling; een zaak of een demo-pas staat hier niet.' };
    afdelingen.audit(req.officeKey, 'Betaalde facturen ingezien van ' + codenaam);
    return { ok: true, userId: Number(m[1]), eigen: req.officeKey === m[0], vierOgenVanafCenten: VIER_OGEN_VANAF,
      facturen: kiesbaar((kern.accounts.getMemberState(Number(m[1])) || {}).invoices) };
  }));

  // de ceremonie, gebonden aan dit lid en deze factuur
  app.post('/api/office/pay/factuurcorrectie/opties', kluisAuth, async (req, res) => {
    const b = blik(req.body || {}, [req.officeKey]);
    if (!b.ok) return res.status(b.status).json({ error: b.error });
    const r = await zwaar.opties(boardroomUser(req), ACTIE, binding(b.u, b.inv), req);
    if (r.error) return res.status(r.status || 400).json({ error: r.error });
    res.json(r);
  });

  app.post('/api/office/pay/factuurcorrectie', kluisAuth, async (req, res) => {
    const b = req.body || {}, door = req.officeKey, zicht = blik(b, [door]);
    if (!zicht.ok) return veilig(res, () => zicht);
    const opgave = keurOpgave(b);
    if (!opgave.ok) return veilig(res, () => opgave);
    if (zicht.al) return veilig(res, () => ({ ok: true, herhaald: true, correctie: zicht.al }));
    const zw = await zwaar.eis(boardroomUser(req), ACTIE, binding(zicht.u, zicht.inv), req,
      'Een factuur terugbetalen', { zonderTerugval: true });
    if (!zw.ok) return zwaar.stuur(res, zw);
    veilig(res, async () => {
      if (zicht.centen >= VIER_OGEN_VANAF) {
        const onderwerp = onderwerpVan(zicht.u, zicht.inv);
        if ((tweedeHand.open().aanvragen || []).some(a => a.actie === ACTIE && a.onderwerp === onderwerp))
          return { status: 409, error: 'Voor deze factuur wacht al een aanvraag op een tweede collega. Die tekent bij RTG Rekening.' };
        return tweedeHand.vraag({ actie: ACTIE, onderwerp, door,
          lijf: { userId: zicht.u.id, invoiceId: zicht.inv.id, grond: opgave.g.id, reden: opgave.uitleg, centen: zicht.centen } });
      }
      const r = await boek(zicht.u, b, door);
      noteer(door, zicht.inv, r);
      return r;
    });
  });

  tweedeHand.registreer(ACTIE, { wat: 'een betaalde factuur terugbetalen aan het lid', geld: true,
    mag: (lijf, wie) => { const z = blik(lijf, [wie.aangevraagdDoor, wie.bevestigdDoor]); return z.ok ? null : z; },
    voerUit: async (lijf, wie) => {
      const z = blik(lijf, [wie.aangevraagdDoor, wie.bevestigdDoor]);
      if (!z.ok) return z;
      if (z.centen !== lijf.centen) return { status: 409, error: 'Het bedrag van deze factuur is veranderd sinds de aanvraag. Vraag de correctie opnieuw aan.' };
      const r = await boek(z.u, lijf, wie.aangevraagdDoor);
      noteer('tweede handtekening', z.inv, r);
      return r;
    } });

  /* Wat een scherm moet weten om het formulier te kunnen tonen: de gronden, en
     wat er met opzet niet bestaat. Alleen lezen, en alleen voor het kantoor. */
  app.get('/api/office/pay/factuurcorrectie/gronden', officeAuth, (req, res) =>
    res.json({ gronden: GRONDEN, nietGebouwd: NIET_GEBOUWD }));
};
