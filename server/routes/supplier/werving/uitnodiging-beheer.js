/* Beheer van bestaande personeelsuitnodigingen: lijst, intrekking en rotatie.
   Uitgifte levert dezelfde codegenerator en rijselectie; rechten blijven bij
   de aanroepende personeelsroutes en de bestaande brontransactie. */
'use strict';

module.exports = ({ bearer, transactie, hele, publiek, geldig, idemHash,
  dubbeltikMs, nieuweCode, spec, plekVan }) => {
  /* Ook een verlopen of door legacy-migratie gesloten rij blijft zichtbaar:
     alleen dan kan de manager hem bewust roteren. De kale code blijft weg. */
  const lijstInvites = supplierCode => transactie(bron => ({ ok: true,
    invites: hele(bron, supplierCode).filter(inv => !inv.claim).slice(-200).map(inv =>
      Object.assign(publiek(inv), { status: geldig(inv) || 'actief' })) }));
  const trekInviteIn = (supplierCode, id, actor, reden) => transactie(bron => {
    const inv = hele(bron, supplierCode).find(x => x.id === String(id || ''));
    if (!inv) return { status: 404, error: 'Deze uitnodiging bestaat niet (meer).' };
    bearer.intrekken(inv.toegang, actor, reden || 'ingetrokken door manager');
    return { ok: true, invite: publiek(inv),
      claimMemberId: inv.claim && inv.claim.memberId || null,
      claimStaffId: inv.claim && inv.claim.staffId || null };
  });
  /* N36: wie een manager uit het team haalt, kan zich met een oude kassacode
     niet opnieuw aanmelden. Ingetrokken wordt elke geclaimde uitnodiging van
     die zaak die aan die plek OF aan dat lid hangt: een tweede code die half
     bleef steken (nooit actief, dus de hersteltak in ./uitnodiging-claim.js
     laat hem door) is anders een verborgen weg terug, want de manager ziet
     geclaimde uitnodigingen niet in zijn lijst (herkeuring ronde 7). */
  const trekInVoorStaff = (supplierCode, staff, actor) => transactie(bron => {
    let n = 0;
    for (const inv of hele(bron, supplierCode)) {
      const c = inv.claim;
      // N52: ook een OPEN uitnodiging die deze plek uitgaf, anders komt hij ermee terug
      const zijnCode = !c && inv.uitgever_staff != null && Number(inv.uitgever_staff) === Number(staff.id);
      if (!zijnCode && (!c || (Number(c.staffId) !== Number(staff.id) &&
        !(staff.member_id != null && Number(c.memberId) === Number(staff.member_id))))) continue;
      bearer.intrekken(inv.toegang, actor, zijnCode ? 'uitgever uit het team gehaald' : 'medewerker uit het team gehaald'); n++;
    }
    return { ok: true, ingetrokken: n };
  });
  const roteerInvite = (supplierCode, id, actor, idem, staffId) => transactie(bron => {
    const inv = hele(bron, supplierCode).find(x => x.id === String(id || ''));
    if (!inv) return { status: 404, error: 'Deze uitnodiging bestaat niet (meer).' };
    if (inv.claim) return { status: 409, error: 'Een geclaimde uitnodiging kan niet worden geroteerd.' };
    const idemWaarde = String(idem || '').trim().slice(0, 200);
    const ih = idemWaarde ? idemHash('roteer|' + supplierCode + '|' + idemWaarde) : null;
    const dubbelHash = idemHash('roteer-dubbel|' + supplierCode + '|' + inv.id);
    const laatst = inv.laatste_rotatie;
    if (laatst && ((ih && laatst.idem_hash === ih) ||
        (!ih && laatst.dubbel_hash === dubbelHash &&
          Date.now() - Date.parse(laatst.at) >= 0 &&
          Date.now() - Date.parse(laatst.at) < dubbeltikMs)))
      return { status: 409, herhaald: true,
        error: 'De nieuwe personeelscode is al eenmalig getoond en wordt niet herhaald.',
        invite: publiek(inv) };
    /* VERNIEUWEN: de manager geeft een nieuwe code uit met weer `dagen` geldig
       en een verse claim, zoals altijd. Volgnummer, geschiedenis en de
       intrekking van de oude: kern/bearercode-keten.js. De naam van de uitgever
       blijft; de plek die de nieuwe code kent (N52) is die van wie roteerde. */
    const oud = inv.toegang;
    const gemaakt = nieuweCode(bron, () => bearer.vernieuw(oud, spec(supplierCode, oud.issuer), actor || 'manager'));
    if (!gemaakt) return { status: 500, error: 'Kon geen unieke personeelsuitnodiging maken.' };
    inv.code_historie = Array.isArray(inv.code_historie) ? inv.code_historie : [];
    inv.code_historie.push({ code_hash: oud.code_hash, ingetrokken_at: oud.ingetrokken_at, rotatie: oud.rotatie });
    inv.toegang = gemaakt.toegang;
    inv.uitgever_staff = plekVan({ staffId });   // N52: alleen wie roteerde kent de nieuwe code
    inv.laatste_rotatie = { idem_hash: ih, dubbel_hash: ih ? null : dubbelHash,
      at: new Date().toISOString() };
    return Object.assign({ ok: true, kassacode: gemaakt.code }, publiek(inv));
  });


  return { lijstInvites, trekInviteIn, trekInVoorStaff, roteerInvite };
};
