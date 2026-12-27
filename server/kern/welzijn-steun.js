/* Welzijn is eigenaar; p.steun staat los van het zesgevoelensdagboek.
   Pure lezers/voorbereiders: alleen de route publiceert waarde binnen een
   duurzame foundation-transactie, na herauthenticatie en revisiecontrole.
   Contract en intrekkingsscope: test/herbouw-hulpwerk-steun-contract.md. */
'use strict';
const crypto = require('node:crypto'), klok = require('../lib/klok');
const opslag = require('./welzijn-steun-opslag');
const { datumIn } = require('./tijdzone');
const { DOEL, MAX, WOORDEN, id, dag, rev, crev } = opslag.contract;
const fout = (status, error) => ({ status, error });
const weiger = (status, error) => ({ antwoord: fout(status, error) });
const hash = x => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const { eigen, leeftijd, zelf, ouder, kindVan, geldig, binding } = require('./welzijn-steun-gezag');
const invoer = (b, extra = []) => b && typeof b === 'object' && !Array.isArray(b) &&
  Object.keys(b).every(k => ['code', 'token', ...extra].includes(k));
module.exports = ({ kluis = require('../kluis') } = {}) => {
  const K = opslag(kluis);
  function historie(s, b = {}) {
    if (!eigen(s)) return fout(403, 'Open je eigen gezinsprofiel opnieuw.');
    if (!invoer(b)) return fout(400, 'Historie heeft geen doelprofiel of extra invoer.');
    const basis = { ok: true, doel: DOEL, profielId: s.p.id, limiet: MAX,
      zelfToestemming: zelf(s), leeftijdBekend: leeftijd(s.p, s) !== null, versleuteling: kluis.AAN,
      revisie: rev(s) || null, consentRevisie: crev(s) || null };
    if (!basis.leeftijdBekend) return { ...basis, leesbaar: false, reden: 'leeftijd', toestemming: null, regels: null, importGedaan: null };
    try {
      const c = K.consent(s), toestemming = geldig(s, c);
      // Vanaf 16 eigen toestemming; geen impliciete verlenging of automatisch wissen.
      if (!toestemming) return { ...basis, leesbaar: true, toestemming: false, regels: [], importGedaan: null };
      const d = K.inhoud(s);
      return { ...basis, leesbaar: true, toestemming: true, regels: d.regels.map(r => ({ ...r })), importGedaan: !!d.import };
    } catch (_) {
      return { ...basis, leesbaar: false, reden: kluis.AAN ? 'bronfout' : 'versleuteling',
        toestemming: null, regels: null, importGedaan: null };
    }
  }
  function ouderStatus(s, b = {}) {
    if (!ouder(s)) return fout(403, 'Alleen een huidig volwassen ouder- of beheerderprofiel beheert deze toestemming.');
    if (!invoer(b, ['profielId'])) return fout(400, 'Onverwachte velden bij toestemmingsstatus.');
    const t = kindVan(s, b.profielId);
    if (!t) return fout(403, 'Dit kind valt niet onder jouw Steun-toestemmingsbeheer.');
    try {
      const c = K.consent(t);
      return { ok: true, doel: DOEL, profielId: t.p.id, consentRevisie: crev(t),
        toestemming: geldig(t, c), beschikbaar: kluis.AAN };
    } catch (_) {
      return { ok: true, doel: DOEL, profielId: t.p.id, consentRevisie: crev(t) || null,
        toestemming: null, beschikbaar: false };
    }
  }
  function toestemming(s, b, parent) {
    if (parent ? !ouder(s) : !zelf(s)) return weiger(403, parent ? 'Je huidige gezinsrol of leeftijd geeft geen toestemmingsbeheer.' : 'Onder 16 beheert een ouder de aparte Steun-toestemming.');
    const t = parent ? kindVan(s, b.profielId) : s;
    if (!t) return weiger(403, 'Dit kind valt niet onder jouw Steun-toestemmingsbeheer.');
    if (!invoer(b, ['doel', 'consentRevisie', 'verzoekId', 'bevestig', 'aan', ...(parent ? ['profielId'] : [])]) ||
        b.doel !== DOEL || !id(b.verzoekId) || typeof b.consentRevisie !== 'string' || typeof b.aan !== 'boolean')
      return weiger(400, 'Onvolledige doeltoestemming of onverwachte velden.');
    const afdruk = hash([b.doel, parent ? 'ouder' : 'zelf', binding(s.p), binding(t.p), b.consentRevisie, b.aan, b.bevestig]);
    const publiek = (cr, aan) => ({ ok: true, doel: DOEL, profielId: t.p.id, consentRevisie: cr, toestemming: aan });
    if (!b.aan) {
      if (b.bevestig !== 'WIS') return weiger(400, 'Bevestig het intrekken en wissen van uitsluitend deze Steun-historie met WIS.');
      const vorig = t.p.steun?.intrekking;
      if (vorig?.verzoekId === b.verzoekId) return vorig.hash === afdruk
        ? { antwoord: { ...publiek(crev(t), false), gewist:true } } : weiger(409, 'Dit verzoeknummer hoort bij een andere intrekking.');
      if (b.consentRevisie !== crev(t)) return weiger(409, 'De Steun-toestemming is veranderd. Vernieuw eerst.');
      const cr = crypto.randomUUID();
      return { profielId: t.p.id, waarde: { versie: 1, revisie: crypto.randomUUID(), consentRevisie: cr, ingetrokken: true, intrekking:{ verzoekId:b.verzoekId, hash:afdruk } },
        antwoord: { ...publiek(cr, false), gewist: true } };
    }
    if (b.bevestig !== 'TOESTEMMING') return weiger(400, 'Geef apart toestemming voor dit Steun-doel.');
    if (!kluis.AAN) return weiger(503, 'Steun bewaren vereist actieve serverversleuteling.');
    try {
      const c = K.consent(t);
      if (c?.verzoekId === b.verzoekId) return c.hash === afdruk && geldig(t, c) ? { antwoord: publiek(c.revisie, true) } : weiger(409, 'Dit verzoeknummer hoort bij een andere toestemming.');
      if (b.consentRevisie !== crev(t) || geldig(t, c)) return weiger(409, 'Deze toestemming is al gegeven of veranderd. Vernieuw eerst.');
      const d = K.inhoud(t), cr = crypto.randomUUID(), r = crypto.randomUUID();
      return { profielId: t.p.id, waarde: { versie: 1, revisie: r, consentRevisie: cr,
        toestemming: K.encode(t, 'toestemming', { doel: DOEL, soort: parent ? 'ouder' : 'zelf', door: s.p.id,
          profiel: binding(t.p), gever: binding(s.p), revisie: cr, verzoekId: b.verzoekId, hash: afdruk }),
        inhoud: K.encode(t, 'historie', { ...d, doel: DOEL, revisie: r }) }, antwoord: publiek(cr, true) };
    } catch (_) { return weiger(503, 'De Steun-bron is niet leesbaar. Er wordt niets overschreven.'); }
  }
  function bereid(s, actie, b = {}) {
    if (!eigen(s) || leeftijd(s.p, s) === null) return weiger(403, 'Open je eigen profiel met bekende geboortedatum opnieuw.');
    if (actie === 'toestemming' || actie === 'oudertoestemming') return toestemming(s, b, actie === 'oudertoestemming');
    const velden = { bewaar: ['woord'], import: ['regels', 'eigendom'] }[actie];
    if (!velden || !invoer(b, [...velden, 'doel', 'revisie', 'verzoekId', 'bevestig']) || b.doel !== DOEL || !id(b.verzoekId) || typeof b.revisie !== 'string')
      return weiger(400, 'Onvolledige Steun-opdracht; geen doelprofiel of extra velden toegestaan.');
    if (!kluis.AAN) return weiger(503, 'Steun bewaren vereist actieve serverversleuteling. Er is niets bewaard.');
    let d;
    try {
      if (!geldig(s, K.consent(s))) return weiger(409, zelf(s) ? 'Geef eerst apart toestemming voor jouw Steun-historie.' : 'Een ouder moet eerst apart toestemming geven voor jouw Steun-historie.');
      d = K.inhoud(s);
    } catch (_) { return weiger(503, 'De Steun-bron is niet leesbaar. Er wordt niets overschreven.'); }
    const afdruk = hash([actie, b.revisie, b.doel, b.bevestig, ...velden.map(k => b[k])]);
    const vorig = [d.import, ...d.bewijzen].find(x => x?.id === b.verzoekId);
    if (vorig) return vorig.hash === afdruk ? { antwoord: structuredClone(vorig.antwoord) } : weiger(409, 'Dit verzoeknummer hoort bij een andere opdracht.');
    if (b.revisie !== rev(s)) return weiger(409, 'De Steun-bron is veranderd. Vernieuw eerst.');
    if (actie === 'bewaar') {
      if (b.bevestig !== 'BEWAAR' || !WOORDEN.includes(b.woord)) return weiger(400, 'Bevestig een van de vijf Steun-woorden.');
      d.regels.push({ id: crypto.randomUUID(), dag: datumIn(klok.datum()), woord: b.woord, bron: 'nieuw' });
      d.regels = d.regels.slice(-MAX);
    } else {
      if (b.bevestig !== 'IMPORT' || b.eigendom !== 'van-mij') return weiger(400, 'Bevestig apart dat de geselecteerde oude incheckjes van jou zijn en dat je ze wilt importeren.');
      if (d.import) return weiger(409, 'Binnen deze toestemming is al een import uitgevoerd.');
      const vandaag = datumIn(klok.datum());
      if (!Array.isArray(b.regels) || !b.regels.length || b.regels.length > MAX || !b.regels.every(r => r && Object.keys(r).length === 2 &&
        dag(r.d) && r.d <= vandaag && Number.isInteger(r.m) && r.m >= 0 && r.m < WOORDEN.length)) return weiger(400, 'Oude incheckjes zijn ongeldig; er is niets geïmporteerd.');
      if (d.regels.length + b.regels.length > MAX) return weiger(409, 'Kies minder oude incheckjes: maximaal zestig samen, zonder bestaande regels weg te gooien.');
      d.regels.push(...b.regels.map(r => ({ id: crypto.randomUUID(), dag: r.d, woord: WOORDEN[r.m], bron: 'toestel' })));
    }
    const r = crypto.randomUUID(), antwoord = { ok: true, doel: DOEL, profielId: s.p.id, revisie: r,
      toestemming: true, actie, aantal: actie === 'import' ? b.regels.length : 1 };
    const bewijs = { id: b.verzoekId, hash: afdruk, antwoord };
    if (actie === 'import') d.import = bewijs;
    else d.bewijzen = [...d.bewijzen, bewijs].slice(-MAX);
    return { profielId: s.p.id, waarde: { ...s.p.steun, revisie: r,
      inhoud: K.encode(s, 'historie', { ...d, doel: DOEL, revisie: r }) }, antwoord };
  }
  return Object.freeze({ historie, ouderStatus, bereid });
};
module.exports.contract = opslag.contract;
