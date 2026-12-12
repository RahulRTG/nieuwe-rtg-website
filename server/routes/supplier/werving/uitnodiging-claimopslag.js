'use strict';
// De duurzame stappen van een personeelsclaim, steeds op de verse collectie.
module.exports = (ctx, CODE_FOUT) => {
  const { crypto, transactie, publiek, geldig, herstelGeldig } = ctx;
  const beginClaim = (kassacode, lid, verwachtSupplier, vind) => transactie(bron => {
    const inv = vind(bron, kassacode);
    if (!inv || (verwachtSupplier && inv.supplierCode !== verwachtSupplier) ||
        (inv.aanname && inv.aanname.memberId !== Number(lid.id)))
      return { status: 403, error: CODE_FOUT };
    if (inv.claim) {
      if (Number(inv.claim.memberId) !== Number(lid.id) ||
          !['bezig', 'voltooid'].includes(inv.claim.status) || herstelGeldig(inv))
        return { status: 403, error: CODE_FOUT };
      return { ok: true, hervat: true, invite: publiek(inv),
        claimStatus: inv.claim.status, ooitActief: !!inv.claim.geactiveerd_at,
        dienstverbandBron: inv.claim.dienstverbandBron,
        claimStaffId: inv.claim.staffId != null ? Number(inv.claim.staffId) : null };
    }
    if (geldig(inv))
      return { status: 403, error: CODE_FOUT };
    ctx.bearer.gebruik(inv.toegang);
    inv.claim = { id: 'claim-' + crypto.randomBytes(8).toString('hex'),
      memberId: Number(lid.id), status: 'bezig', at: new Date().toISOString(), staffId: null };
    if (inv.aanname && typeof ctx.kern.dienstverbandBronVoorAanname === 'function')
      inv.claim.dienstverbandBron = ctx.kern.dienstverbandBronVoorAanname({
        zaak: inv.supplierCode, persoon: 'user-' + lid.id, rol: inv.func || null });
    return { ok: true, invite: publiek(inv), claimStatus: 'bezig', claimStaffId: null,
      dienstverbandBron: inv.claim.dienstverbandBron };
  });

  const koppelStaff = (invId, memberId, staffId) => transactie(bron => {
    const inv = Object.values(bron).flatMap(x => Array.isArray(x) ? x : [])
      .find(x => x.id === invId);
    if (!inv || !inv.claim || Number(inv.claim.memberId) !== Number(memberId) ||
        inv.claim.status !== 'bezig' || herstelGeldig(inv))
      return { status: 409, error: 'De personeelsuitnodiging kon niet veilig worden gekoppeld.' };
    if (inv.claim.staffId != null && Number(inv.claim.staffId) !== Number(staffId))
      return { status: 409, error: 'Deze uitnodiging is al aan een andere personeelsplek gekoppeld.' };
    inv.claim.staffId = Number(staffId);
    inv.claim.gekoppeld_at = inv.claim.gekoppeld_at || new Date().toISOString();
    return { ok: true };
  }, true);

  const zetStaff = (invId, memberId, staffId) => transactie(bron => {
    const inv = Object.values(bron).flatMap(x => Array.isArray(x) ? x : [])
      .find(x => x.id === invId);
    if (!inv || !inv.claim || Number(inv.claim.memberId) !== Number(memberId) ||
        inv.claim.status !== 'bezig' || Number(inv.claim.staffId) !== Number(staffId))
      return { status: 409, error: 'De personeelsuitnodiging kon niet veilig worden voltooid.' };
    if (herstelGeldig(inv))
      return { status: 409, error: 'De personeelsuitnodiging is intussen ingetrokken.' };
    inv.claim.status = 'voltooid';
    inv.claim.voltooid_at = new Date().toISOString();
    return { ok: true };
  }, true);

  const bevestigActief = (invId, memberId, staffId) => transactie(bron => {
    const inv = Object.values(bron).flatMap(x => Array.isArray(x) ? x : [])
      .find(x => x.id === invId);
    if (!inv || !inv.claim || inv.claim.status !== 'voltooid' ||
        Number(inv.claim.memberId) !== Number(memberId) ||
        Number(inv.claim.staffId) !== Number(staffId) || herstelGeldig(inv))
      return { status: 409, error: 'De personeelsuitnodiging is niet meer geldig.' };
    const eerste = !inv.claim.geactiveerd_at;
    inv.claim.geactiveerd_at = inv.claim.geactiveerd_at || new Date().toISOString();
    return { ok: true, eerste };
  }, true);

  return { beginClaim, koppelStaff, zetStaff, bevestigActief };
};
