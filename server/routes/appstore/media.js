/* De eigen media-uitgang blijft bereikbaar na installatie- of toegangsverlies.
   De moderator leest uitsluitend media uit daadwerkelijk ingediende bijdragen. */
'use strict';
module.exports = ({ app, auth, officeAuth, appstore }) => {
  const antwoord = (res, r) => { res.set('Cache-Control', 'no-store'); return res.status(r.status || 200).json(r); };
  /* mutatie: idempotent -- eigen foto exporteren zonder de derde te openen */
  app.post('/api/appstore/media/lees', auth, async (req, res) => antwoord(res,
    await appstore.appMedia.lees(req.session.key, req.body.sleutel, req.body.id, true)));
  /* mutatie: idempotent -- eigen foto wordt direct onleesbaar, wiswerk kan hervatten */
  app.post('/api/appstore/media/wis', auth, async (req, res) => antwoord(res,
    await appstore.appMedia.wis(req.session.key, req.body.sleutel, req.body.id)));
  /* mutatie: idempotent -- lezen door een aangemelde kantoormedewerker */
  app.post('/api/appstore/kantoor/samen/media', officeAuth, async (req, res) => {
    const a = appstore.app(req.body.sleutel);
    if (!req.officeKey || !a) return antwoord(res, { status: 403, error: 'Dit vraagt een kantoormedewerker op naam en een bestaande app.' });
    antwoord(res, await appstore.appMedia.lees(req.officeKey, a.sleutel, req.body.id, false, a.org));
  });
};
