'use strict';

/* Een eigen melding afhandelen en gegevens meenemen blijven mogelijk nadat
   een app stopt. Deze routes hangen aan de persoon, zonder installatiepoort. */
module.exports = ({ app, auth, appstore }) => {
  const antwoord = (res, r) => (r && r.error) ? res.status(r.status || 400).json(r) : res.json(r);
  /* mutatie: idempotent -- alleen de eigen gegevens exporteren, ook na stoppen */
  app.post('/api/appstore/eigen-inhoud', auth, (req, res) => antwoord(res, appstore.gegevens.exporteer(req.session.key, req.body.sleutel)));
  /* mutatie: idempotent -- alleen eigen meldingen */
  app.post('/api/appstore/feedback', auth, (req, res) => antwoord(res, appstore.feedback.leesLid(req.session.key, req.body.sleutel)));
  /* mutatie: sleutelVereist -- verzoeksleutel bindt actor en inhoud */
  app.post('/api/appstore/feedback/meld', auth, (req, res) => antwoord(res, appstore.feedback.meld(req.session.key, req.body)));
  /* mutatie: nietHerhaalbaar -- bevestigen of heropenen op de gelezen revisie */
  app.post('/api/appstore/feedback/terug', auth, (req, res) => antwoord(res, appstore.feedback.terug(req.session.key, req.body)));
  /* mutatie: idempotent -- dezelfde melding krijgt dezelfde servicezaak */
  app.post('/api/appstore/feedback/hulp', auth, (req, res) => antwoord(res, appstore.feedback.hulp(req.session.key, req.body.sleutel, req.body.id)));
};
