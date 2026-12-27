'use strict';

/*
 * De externe meetrunner is een vierde, onafhankelijke trust-domain. Zijn
 * handtekening mag niet verdwijnen achter de latere handtekening van de
 * dossierbeoordelaar: ook bij een historische hercontrole laden we exact het
 * gecommitte, versiegebonden runneranker en verifiëren we de oorspronkelijke
 * meetattestatie opnieuw.
 *
 * Een versie komt nooit uit een vrij pad. `v1` betekent uitsluitend
 * deploy/evidence-runner-v1.pub onder de te beoordelen releasebron. Rotatie is
 * dus een expliciete bronwijziging en oude dossiers blijven met hun eigen
 * releasecommit en ankerversie reproduceerbaar.
 *
 * Een versie kan naast haar Ed25519-anker een ML-DSA-87-anker hebben
 * (deploy/evidence-runner-v1.mldsa87.pub). Dan tekent de runner met beide, onder
 * het v3-domein, en telt een handtekening alleen niet. Dat is dezelfde ratel als
 * bij de releaserollen: heeft een versie er twee, dan is een andere versie met een
 * anker geen weg terug.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const trust = require('./release-trust');
const { canon } = require('../kern/bewijsvlak/canon');

const VERSION = /^v[1-9][0-9]{0,3}$/;
const MEASUREMENT_FORMAT = 'rtg-external-measurement-v2';
const REQUEST_FORMAT = 'rtg-external-measurement-request-v2';
const SIGNATURE_DOMAIN = 'RTG:EXTERNAL-MEASUREMENT:v2';
const CONTRACT = Object.freeze({ domain:SIGNATURE_DOMAIN, hybride:Object.freeze({ domain:'RTG:EXTERNAL-MEASUREMENT:v3' }) });
const TWEEDE_ANKER = /^evidence-runner-v[1-9][0-9]{0,3}\.mldsa87\.pub$/;

const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function keurVersie(version) {
  const waarde = String(version || '').trim();
  if (!VERSION.test(waarde)) throw new Error('de runnersleutelversie ontbreekt of is ongeldig');
  return waarde;
}

function relatiefPad(version) {
  return 'deploy/evidence-runner-' + keurVersie(version) + '.pub';
}

function laad(root, version) {
  const versie = keurVersie(version);
  const relatief = relatiefPad(versie);
  let anker;
  try {
    anker = trust.leesAnker(root, { ...CONTRACT, publicFile:relatief,
      hybride:{ ...CONTRACT.hybride, publicFile:relatief.replace(/\.pub$/, '.mldsa87.pub') } }, 'RUNNER');
  } catch (e) { throw new Error('het gepinde runner-vertrouwensanker ontbreekt of is ongeldig: ' + relatief + '. ' + e.message); }
  if (!anker.hybride && fs.readdirSync(path.join(root, 'deploy')).some(naam => TWEEDE_ANKER.test(naam)))
    throw new Error('runnerversie ' + versie + ' heeft alleen een Ed25519-anker, terwijl een andere versie er twee heeft; terug kan niet');
  // Het hele anker, niet de losse sleutel: verifieer() moet weten of er twee nodig zijn.
  return Object.freeze({ version:versie, relatiefPad:relatief, anker, sha256:anker.sha256 });
}

// De bytes die een runner met een sleutel tekent; met twee staan ze in keur().
function payload(measurement) {
  return Buffer.concat([
    Buffer.from(SIGNATURE_DOMAIN + '\0', 'utf8'),
    Buffer.from(canon(measurement), 'utf8')
  ]);
}

/* `anker` komt uit laad(), of is een losse Ed25519-sleutel. Kan deze Node een
   hybride handtekening niet nakijken, dan gooit dit en is het geen "nee". */
function verifieer(measurement, signature, anker) {
  return trust.keur(CONTRACT, Buffer.from(canon(measurement), 'utf8'), signature, anker);
}

module.exports = { VERSION, MEASUREMENT_FORMAT, REQUEST_FORMAT, SIGNATURE_DOMAIN,
  keurVersie, relatiefPad, laad, payload, verifieer, sha256 };
