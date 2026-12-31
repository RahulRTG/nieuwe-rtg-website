/* MUTATIECONTRACTEN, lusbesluit deel 1a: de leesroutes van een lid en van het
   kantoor. Vorm, meting en aftekening: ./mutatiecontracten-lusbesluit-1.js. */
'use strict';
const { AUTH, authLet, leest } = require('./mutatiecontracten-lusbesluit-1');

const EIGEN = authLet('alleen met een eigen account; de sleutel komt uit de sessie en niet uit het lichaam');
const LAB = authLet('officeAuth, de sessie van het RTG-kantoor');
const LABKOST = ' De laag voor /api/lab2 meldt per verzoek wel een "verzoek" bij de kostenmeter; ' +
  'dat telt verkeer en is geen werk aan het lab.';

const CONTRACTEN = {
  'POST /api/account/rollen': leest('account.rollen.lezen', EIGEN,
    'accRollen (kern/eenaccount.js) bouwt de lijst rollen van dit account op en bewaart niets; hooguit staat er ' +
    'in het geheugen een lege lijst klaar, zonder save().'),
  'POST /api/arrival/pass': leest('arrival.pass.lezen', authLet('auth, en daarna arrivalPassAuth: de pas uit het ' +
    'lichaam moet geldig zijn en bij dit lid horen'),
    'de handler geeft publiek(...) van de gevonden aankomst en pas terug. Een tweede keer kijken verandert de pas ' +
    'niet. Een aandachtspunt: is de reservering intussen gesloten, dan sluit arrivalPassAuth de pas op de weg ' +
    'naar de weigering; dat is een vaste eindstand. De rem telt wel het verzoek.'),
  'POST /api/bezorg/volg': leest('bezorg.volg.lezen', authLet('auth; de bestelling moet van deze sessie zijn, anders 404'),
    'de handler zoekt de bestelling en kern/bezorgvolg.js rekent er een beeld van; dat bestand kent geen save().'),
  'POST /api/link/koppelingen': leest('link.koppelingen.lezen', authLet('geen bewakerslaag op de router; de handler ' +
    'zoekt zelf wie er kijkt en geeft 401 als dat niemand is'),
    'kern/link/koppelingen.js toont de eigen bonnen (bonnenVan, een slice) en de eigen openstaande codes ' +
    '(openVan, een filter op de werkkopie). Schrijven gebeurt pas in bonSchrijf en intrekken.'),
  'POST /api/ik': leest('ik.lezen', EIGEN,
    'de handler (routes/ik.js) leest het profiel van het eigen account en geeft het terug, zonder profielZet.'),
  'POST /api/ik/toegankelijk': leest('ik.toegankelijk.lezen', EIGEN,
    'geeft de eigen instelling voor toegankelijkheid terug; bewaren doet alleen /api/ik/toegankelijk/zet.'),
  'POST /api/ik/vandaag': leest('ik.vandaag.lezen', EIGEN,
    'stelt het dagbeeld samen uit wat er al staat. Een meegestuurde plek telt mee in dit antwoord en wordt niet bewaard.'),
  'POST /api/ik/workspace': leest('ik.workspace.lezen', EIGEN,
    'lees() in de voorkeurslaag van de werkruimte geeft de bewaarde schikking met haar revisie; de revisie loopt ' +
    'alleen op bij /api/ik/workspace/zet.'),
  'POST /api/ik/workspace/audit': leest('ik.workspace.audit.lezen', EIGEN,
    'geeft het eigen spoor van de werkruimte terug; er wordt geen regel over het kijken bijgeschreven.'),
  'POST /api/member/identiteit/verzoeken': leest('member.identiteit.verzoeken.lezen', authLet('auth; het lid komt uit de sessie'),
    'kern/payroll/identiteit.js filtert de verzoeken van werkgevers op dit lid. Beslissen is een andere route.'),
  'POST /api/member/loonstroken': leest('member.loonstroken.lezen', authLet('auth; alleen dienstverbanden van dit lid'),
    'zoekt de dienstverbanden van dit lid op en geeft de bestaande stroken terug. Er wordt geen run gedraaid.'),
  'POST /api/mijn/post': leest('mijn.post.lezen', EIGEN,
    'kern/commercieel.js geeft de stand per soort post en kanaal; bewaren gebeurt in zet().'),
  'POST /api/mijn/post/geschiedenis': leest('mijn.post.geschiedenis.lezen', EIGEN,
    'geeft de bewaarde wijzigingen van de eigen postkeuze terug en voegt er geen toe.'),
  'POST /api/mijn/sessies': leest('mijn.sessies.lezen', EIGEN,
    'vanLid (kern/identiteit/sessielijst.js) loopt het register af en rekent stand en vertrouwen uit op het moment ' +
    'van vragen. Er wordt niets in het register gezet of uit gehaald.'),
  'POST /api/mijn/tweefactor': leest('mijn.tweefactor.lezen', EIGEN,
    'zegt of de tweede factor aanstaat en hoeveel herstelcodes er over zijn; er komt geen geheim en geen code bij.'),
  'POST /api/partner/applications/mijn': leest('partner.applications.mijn', authLet('geen bewakerslaag op de router; ' +
    'de handler zoekt de partnersessie en geeft alleen de eigen aanmeldingen'),
    'geeft de eigen aanmeldingen. Daarbij rekent kern/bedrijfscontrole.js de toelating opnieuw uit en zet die in het ' +
    'geheugen op het object, zonder save(); dezelfde gegevens geven dezelfde uitkomst.'),
  'POST /api/lab2/impact': leest('lab2.impact.lezen', LAB,
    'kern/livinglab/impact.js telt op uit de bestaande studies en bewaart niets.' + LABKOST),
  'POST /api/lab2/opbrengst': leest('lab2.opbrengst.lezen', LAB,
    'de opbrengst wordt bij elke vraag uit de studies berekend.' + LABKOST),
  'POST /api/lab2/lab/audit': leest('lab2.lab.audit.lezen', LAB,
    'kern/livinglab/bestuur.js geeft de hashketen van een lab terug en controleert hem; er komt geen schakel bij.' + LABKOST),
  'POST /api/lab2/overzicht': leest('lab2.overzicht.lezen', LAB,
    'kern/livinglab/studie.js zet de labs en studies in een overzicht, zonder ze te wijzigen.' + LABKOST),
  'POST /api/lab2/themas': leest('lab2.themas.lezen', LAB,
    'kern/livinglab/themas.js geeft de lijst vragen met een telling per stand.' + LABKOST),
  'POST /api/ontmoeten/state': {
    ...leest('ontmoeten.state', AUTH, ''),
    stand: 'PROTECTED',
    nagekeken: 'Claude, 2026-12-30: mijnState (kern/ontmoeting/date.js) leest, maar ruimt eerst op: verlopen ' +
      'voorstellen gaan naar "verlopen" en oude posities gaan weg, en alleen dan volgt een save(). Een tweede ' +
      'oproep vindt niets meer om op te ruimen. Daarom beschermd en niet "leest alleen".'
  }
};

module.exports = { CONTRACTEN };
