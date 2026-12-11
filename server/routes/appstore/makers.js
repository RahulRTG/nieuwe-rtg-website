'use strict';

/* Eigen project, appgebonden distributie en productfeedback. De bestaande
   persoons- en organisatiepoorten worden meegegeven; geen nieuwe identiteit. */

exports.uitgever = ({ app, supplierAuth, appstore }, metOrg) => {
  /* mutatie: idempotent -- eigen gedeelde inhoud modereren */
  /* mutatie: idempotent -- media lezen binnen de bestaande moderatiebevoegdheid */
  app.post('/api/appstore/uitgever/samen/media', supplierAuth, metOrg((req, p) => appstore.appMedia.lees(req.actor && req.actor.lidKey, req.body.sleutel, req.body.id, false, p.org)));
  app.post('/api/appstore/uitgever/samen', supplierAuth, metOrg((req, p) => appstore.samen.beheer(p.org, req.body.sleutel)));
  /* mutatie: nietHerhaalbaar -- een mens op naam besluit op de gelezen revisie */
  app.post('/api/appstore/uitgever/samen/besluit', supplierAuth, metOrg((req, p) => appstore.samen.besluit(p.org, req.actor && req.actor.lidKey, req.body.sleutel, req.body)));
  /* mutatie: nietHerhaalbaar -- revisie voorkomt overschrijven van gelijktijdige wijzigingen */
  app.post('/api/appstore/uitgever/project/bewaar', supplierAuth, metOrg((req, p) => appstore.projectwerk.bewaar(p.org, req.actor && req.actor.lidKey, req.body)));
  /* mutatie: idempotent -- lezen en exporteren van eigen bron */
  app.post('/api/appstore/uitgever/project/lees', supplierAuth, metOrg((req, p) => appstore.projectwerk.lees(p.org, req.body.sleutel)));
  /* mutatie: idempotent -- alleen het eigen concept wissen */
  app.post('/api/appstore/uitgever/project/wis', supplierAuth, metOrg((req, p) => appstore.projectwerk.wisConcept(p.org, req.body.sleutel, req.body.revisie)));
  /* mutatie: idempotent -- lezen */
  app.post('/api/appstore/uitgever/toegang', supplierAuth, metOrg((req, p) => appstore.distributie.overzicht(p.org, req.body.sleutel)));
  /* mutatie: nietHerhaalbaar -- maakt een nieuwe uitnodiging */
  app.post('/api/appstore/uitgever/toegang/uitnodigen', supplierAuth, metOrg((req, p) => appstore.distributie.nodigUit(p.org, req.body.sleutel, req.body.label, req.body.dagen)));
  /* mutatie: idempotent -- toegang intrekken */
  app.post('/api/appstore/uitgever/toegang/intrekken', supplierAuth, metOrg((req, p) => appstore.distributie.intrekken(p.org, req.body.sleutel, req.body.id)));
  /* mutatie: idempotent -- lezen */
  app.post('/api/appstore/uitgever/feedback', supplierAuth, metOrg((req, p) => appstore.feedback.leesUitgever(p.org, req.body.sleutel)));
  /* mutatie: nietHerhaalbaar -- antwoord met controle op de gelezen revisie */
  app.post('/api/appstore/uitgever/feedback/antwoord', supplierAuth, metOrg((req, p) => appstore.feedback.antwoord(p.org, req.body)));
};

exports.persoon = ({ app, auth, appstore }, metPersoon) => {
  /* mutatie: idempotent -- eigen gedeelde inhoud modereren */
  /* mutatie: idempotent -- media lezen binnen de eigen uitgeverij */
  app.post('/api/appstore/persoon/samen/media', auth, metPersoon(true, (req, p) => appstore.appMedia.lees(req.session.key, req.body.sleutel, req.body.id, false, p.org)));
  app.post('/api/appstore/persoon/samen', auth, metPersoon(true, (req, p) => appstore.samen.beheer(p.org, req.body.sleutel)));
  /* mutatie: nietHerhaalbaar -- een mens op naam besluit op de gelezen revisie */
  app.post('/api/appstore/persoon/samen/besluit', auth, metPersoon(true, (req, p) => appstore.samen.besluit(p.org, req.session.key, req.body.sleutel, req.body)));
  /* mutatie: nietHerhaalbaar -- revisie voorkomt overschrijven van gelijktijdige wijzigingen */
  app.post('/api/appstore/persoon/project/bewaar', auth, metPersoon(true, (req, p) => appstore.projectwerk.bewaar(p.org, req.session.key, req.body)));
  /* mutatie: idempotent -- lezen en exporteren van eigen bron */
  app.post('/api/appstore/persoon/project/lees', auth, metPersoon(true, (req, p) => appstore.projectwerk.lees(p.org, req.body.sleutel)));
  /* mutatie: idempotent -- alleen het eigen concept wissen */
  app.post('/api/appstore/persoon/project/wis', auth, metPersoon(true, (req, p) => appstore.projectwerk.wisConcept(p.org, req.body.sleutel, req.body.revisie)));
  /* mutatie: idempotent -- lezen */
  app.post('/api/appstore/persoon/toegang', auth, metPersoon(true, (req, p) => appstore.distributie.overzicht(p.org, req.body.sleutel)));
  /* mutatie: nietHerhaalbaar -- maakt een nieuwe uitnodiging */
  app.post('/api/appstore/persoon/toegang/uitnodigen', auth, metPersoon(true, (req, p) => appstore.distributie.nodigUit(p.org, req.body.sleutel, req.body.label, req.body.dagen)));
  /* mutatie: idempotent -- toegang intrekken */
  app.post('/api/appstore/persoon/toegang/intrekken', auth, metPersoon(true, (req, p) => appstore.distributie.intrekken(p.org, req.body.sleutel, req.body.id)));
  /* mutatie: idempotent -- lezen */
  app.post('/api/appstore/persoon/feedback', auth, metPersoon(true, (req, p) => appstore.feedback.leesUitgever(p.org, req.body.sleutel)));
  /* mutatie: nietHerhaalbaar -- antwoord met controle op de gelezen revisie */
  app.post('/api/appstore/persoon/feedback/antwoord', auth, metPersoon(true, (req, p) => appstore.feedback.antwoord(p.org, req.body)));
};
