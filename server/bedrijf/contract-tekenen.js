'use strict';
const { createHash } = require('node:crypto');
// Alleen de afspraak, niet de veranderlijke goedkeurings-/tekenadministratie.
const VELDEN = ['id', 'titel', 'wederpartij', 'soort', 'klantId', 'begint', 'eindigt',
  'opzegtermijnDagen', 'stilzwijgend', 'waardeCenten', 'verplichtingen', 'vindplaats', 'land', 'afdeling', 'medewerkerId', 'employmentId'];
function beeld(c) {
  const voorwaarden = Object.fromEntries(VELDEN.map(k => [k, c[k] ?? null]));
  return { voorwaarden, voorwaardenVersie: createHash('sha256').update(JSON.stringify(voorwaarden)).digest('hex') };
}
function monteer(sctx, klok) {
  const { app, werkPoort, eigenVeld, schoon, dag, nu, log, save } = sctx;
  app.post('/api/bedrijf/contract/teken', require('./contract-persoon').metActueleBron(sctx, (req, res) => {
    const g = werkPoort(req, res, 'recht'); if (!g) return;
    const c = eigenVeld(g.w.contracten || {}, String(req.body.contractId || ''));
    if (!c) return res.status(404).json({ error: 'Dat contract kennen we niet.' });
    const naam = schoon(req.body.naam, 80), partij = String(req.body.partij || '');
    if (!naam) return res.status(400).json({ error: 'Wie tekent er?' });
    if (!['wij', 'wederpartij'].includes(partij)) return res.status(400).json({ error: 'Namens wie: wij of wederpartij?' });
    if (['opgezegd', 'verlopen'].includes(c.status))
      return res.status(409).json({ error: 'Een afgesloten contract kan niet opnieuw worden ondertekend.' });
    const gezien = beeld(c);
    if (typeof req.body.voorwaardenVersie !== 'string' || !req.body.voorwaardenVersie)
      return res.status(428).json({ error: 'Lees de contractvoorwaarden voordat u de ondertekening vastlegt.' });
    if (req.body.voorwaardenVersie !== gezien.voorwaardenVersie)
      return res.status(409).json({ code: 'VERSIECONFLICT', error: 'De contractvoorwaarden zijn gewijzigd. Lees en bevestig de nieuwe afspraak.' });
    if (c.employmentId) {
      const fout = require('./contract-persoon').controleer(g, c.medewerkerId, c.employmentId, sctx.kern, dag);
      if (fout) return res.status(fout.status).json(fout);
    }
    const handtekeningen = c.handtekeningen || [];
    if (handtekeningen.some(h => h.partij === partij))
      return res.status(409).json({ error: 'Namens ' + partij + ' is er al getekend, door ' + handtekeningen.find(h => h.partij === partij).naam + '.' });
    c.handtekeningen = handtekeningen;
    c.handtekeningen.push({ partij, naam, op: schoon(req.body.op, 10) || dag(),
      genoteerdDoor: g.l.naam, at: nu(), voorwaardenVersie: gezien.voorwaardenVersie });
    // De bestaande regelpoort beslist of beide verklaringen en goedkeuringen volstaan.
    const s = sctx.regelHerzie(g.w, c, g.l.naam);
    log(g.w, g.l, 'contract-getekend', c.id, partij + ': ' + naam);
    save();
    res.json({ ok: true, contract: Object.assign({}, c, klok(c)), ontbreekt: s.ontbreekt,
      let: s.mag ? null : !s.handtekeningenCompleet
        ? 'Nog niet actief: er ontbreekt een handtekening. Een contract dat maar door een partij is getekend, is een aanbod.'
        : 'Getekend, maar nog niet actief: een bedrijfsregel eist goedkeuring namens ' + s.ontbreekt.join(' en ') + '.' });
  }));
}
module.exports = { beeld, monteer };
