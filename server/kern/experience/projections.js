/* Server-side world projections over bestaande domeinwaarheid. De ruwe view
   blijft herkenbaar voor huidige surfaces; objects en attention zijn de nieuwe
   platformlaag eromheen. */
'use strict';
const klok = require('../../lib/klok');

const { hash, kopie } = require('./canon');
const { maakRef } = require('./objectrefs');
const werkobjecten = require('./werkobjecten');

module.exports = function maakProjecties({ kern, crypto, contexten, attention, manifesten }) {
  const MAX_AGE = { __proto__: null, living: 60, travel: 30, work: 30, foundation: 300 };

  function living(key, economicPrincipalRef) {
    const sociaal = kern.socialewereld.kring(key);
    const geld = kern.geldwereld.stand(key);
    let waarde = { ok: true, proofs: [] }, waardeStil = [];
    if (kern.fonds && typeof kern.fonds.bewijzenVoor === 'function') {
      try { waarde = economicPrincipalRef && kern.fonds.bewijzenVoorRef
        ? kern.fonds.bewijzenVoorRef(economicPrincipalRef, 6)
        : kern.fonds.bewijzenVoor(kern.codenaamVan(key), 6); }
      catch (e) { waarde = { ok: false, proofs: [] }; waardeStil = ['economic.runtime']; }
    }
    const bewijsItems = (waarde.proofs || []).map(p => ({
      soort: 'economic-proof', domain: 'economic', kenmerk: p.intentId,
      titel: 'Waarde ' + (p.requestedValue.amountMinor / 100).toFixed(2) + ' ' + p.requestedValue.currency,
      status: p.status, sig: ['FAILED', 'DISPUTED'].includes(p.status) ? 'incident' : 'gezond',
      uitleg: p.status === 'PROVEN' ? 'Extern gereconcilieerd en volledig bewezen.'
        : p.status === 'DISPUTED' ? 'De externe werkelijkheid wijkt af; herstel is nodig.'
          : p.status === 'FAILED' ? 'De integriteitscontrole is niet geslaagd.'
            : 'Settlement of externe reconciliatie is nog niet compleet.',
      app: 'Economic Proof', link: '/apps/geld.html#economic-proof', proof: p
    }));
    return {
      view: { social: sociaal, money: geld, valueProofs: waarde.proofs || [] },
      items: (sociaal.regels || []).concat(geld.regels || [], bewijsItems),
      sources: [...new Set([...(sociaal.bronnen || []), ...(geld.bronnen || []),
        ...(kern.fonds && kern.fonds.bewijzenVoor ? ['economic.runtime'] : [])])],
      silent: [...new Set([...(sociaal.stil || []), ...(geld.stil || []), ...waardeStil])]
    };
  }
  function travel(key) {
    const view = kern.mijnReizen(key) || {};
    const items = (view.reizen || []).flatMap(r => r.onderdelen || [])
      .concat((view.los || []).map(x => x.onderdeel).filter(Boolean));
    return { view, items, sources: view.bronnen || [], silent: view.stil || [] };
  }
  function work(key) {
    const view = kern.kantoorwereld.werkdag(key) || {};
    return { view, items: view.regels || [], sources: view.bronnen || [], silent: view.stil || [] };
  }
  const { foundation } = require("./foundation-projectie")({ kern });

  const BOUWERS = { __proto__: null, living, travel, work, foundation };

  const ordenVoor = require('./volgorde').maakOrdening(kern);

  function projecteer({ key, world, contextId, economicPrincipalRef, workspaceView }) {
    const w = String(world || '').toLowerCase();
    const manifest = manifesten.haal(w);
    if (!manifest) return { error: 'Onbekende wereld.', status: 400 };
    const zakelijk = w === 'work' && workspaceView && workspaceView.beeld === 'werkruimte';
    const context = zakelijk ? workspaceView.context : contexten.kies(key, w, contextId);
    if (!context) return { error: 'Voor deze wereld is geen geldige context beschikbaar.', status: 400 };
    if (contextId && context.id !== contextId)
      return { error: 'Deze context hoort niet bij deze gebruiker en wereld.', status: 403,
        code: 'CONTEXT_NOT_ALLOWED' };
    let b;
    try { b = zakelijk ? {
      view: { werkruimte: workspaceView.werkruimte, blokken: workspaceView.blokken,
        command: { owner: 'workos.command', brokerEnabled: false, confirmationRequired: true,
          entryPoint: '/apps/werk.html?werkruimte=' + encodeURIComponent(workspaceView.werkruimte.code),
          actions: workspaceView.commandHandelingen || [] } },
      items: werkobjecten(workspaceView, crypto), sources: Object.keys(workspaceView.bronContext).map(x => 'workos.' + x),
      silent: workspaceView.nietGemeten.map(x => 'workos.' + x.blok)
    } : BOUWERS[w](key, economicPrincipalRef); }
    catch (e) { b = { view: {}, items: [], sources: [], silent: ['projection-builder'] }; }
    const items = (b.items || []).map(item => ({ ...kopie(item), ref: maakRef(item, crypto, w) }));
    const objects = items.map(item => ({ ref: item.ref, title: item.titel || '', status: item.status || '',
      source: item.app || item.bron || '', deepLink: item.link || null }));
    const generatedAt = klok.datum().toISOString();
    /* De hash gaat over de DOMEINVOLGORDE: de persoonlijke volgorde hieronder is
       presentatie en geen andere werkelijkheid. */
    const inhoud = { world: w, context: context.id, view: b.view, objects,
      ...(zakelijk ? { authorityRevision: context.authorityRevision } : {}) };
    const ordening = zakelijk ? { objects, persoonlijk: false,
      uitleg: 'De werkruimtebronnen bepalen de volgorde; persoonlijke voorkeuren worden hier niet gelezen.' }
      : ordenVoor(key, objects);
    const attentions = zakelijk ? [] : attention.uit(key, w, context, items);
    return {
      projectionId: manifest.home.projection + ':' + context.id,
      projectionType: manifest.home.projection, schemaVersion: 1,
      world: w, context: kopie(context), generatedAt,
      freshness: { status: 'FRESH', maxAgeSeconds: MAX_AGE[w], generatedAt },
      completeness: { status: b.silent.length ? 'PARTIAL' : 'COMPLETE', missingSources: kopie(b.silent) },
      provenance: { builder: manifest.home.projection, sources: kopie(b.sources), ownsSourceData: false },
      snapshotHash: hash(crypto, inhoud), view: kopie(b.view), objects: ordening.objects,
      ordering: { personal: ordening.persoonlijk, explanation: ordening.uitleg },
      attention: attentions,
      attentionSummary: {
        open: attentions.filter(a => !['ACKNOWLEDGED', 'RESOLVED', 'EXPIRED'].includes(a.lifecycle)).length,
        actionRequired: attentions.filter(a => a.severity === 'ACTION_REQUIRED' && a.lifecycle !== 'ACKNOWLEDGED').length
      }
    };
  }

  return { projecteer };
};
