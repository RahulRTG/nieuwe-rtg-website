/* RTG Office, samenwerken: de versiegeschiedenis met terugzetten, delen
   op codenaam (lezen of meeschrijven, en weer intrekken), delen met de
   eigen RTF-gezinskring, en de AI-schrijfhulp die alleen voorstelt;
   de mens voegt in of niet. */

const { MAX_VERSIES } = require('./basis');
const { poort } = require('./uitgangspoort');
const werkstroomVersie = require('./werkstroomversie');
const { createHash } = require('node:crypto');
const herstelVersie = d => createHash('sha256').update(JSON.stringify({
  document: werkstroomVersie(d), versies: d.versies || []
})).digest('hex');

module.exports = ({ db, save, schoon, keyVanCodenaam, sseToCustomer, anthropic }, basis) => {
  const { nu, docMet, naamVan, magSchrijven, magLezen, faseVan, schrijfAudit } = basis;
  const blokkade = require('../sociaal/blokkade')({ db });

  /* ---- versiegeschiedenis: bekijken en terugzetten ---- */
  function versies(key, did, kring) {
    const d = docMet(did);
    if (!d) return { status: 404, error: 'Document niet gevonden.' };
    if (!magLezen(d, key, kring)) return { status: 403, error: 'Dit document is niet met u gedeeld.' };
    return { status: 200, herstelVersie: herstelVersie(d),
      versies: (d.versies || []).map((v, i) => ({ nr: i, om: v.om, door: v.door })) };
  }
  function terug(key, did, nr, verwacht) {
    const d = docMet(did);
    if (!d) return { status: 404, error: 'Document niet gevonden.' };
    if (d.key !== key) return { status: 403, error: 'Alleen de eigenaar zet een versie terug.' };
    if (typeof verwacht !== 'string' || !verwacht)
      return { status: 428, error: 'Lees de versiegeschiedenis opnieuw voordat u herstelt.' };
    if (verwacht !== herstelVersie(d)) return { status: 409, code: 'VERSIECONFLICT',
      error: 'Het document of de versiegeschiedenis is gewijzigd. Kies opnieuw de gewenste versie.' };
    if (!['string', 'number'].includes(typeof nr) || !/^\d+$/.test(String(nr)) || !Number.isSafeInteger(Number(nr)))
      return { status: 400, error: 'Kies een geldig versienummer.' };
    const v = (d.versies || [])[Number(nr)];
    if (!v) return { status: 404, error: 'Deze versie bestaat niet (meer).' };
    d.versies.unshift({ om: d.gewijzigd, door: naamVan(key), inhoud: d.inhoud });
    if (d.versies.length > MAX_VERSIES) d.versies.length = MAX_VERSIES;
    d.inhoud = JSON.parse(JSON.stringify(v.inhoud));
    const oudeFase = faseVan(d);
    d.fase = 'concept';
    d.laatstDoor = naamVan(key);
    d.gewijzigd = nu();
    schrijfAudit(d, key, 'versie-teruggezet', { van: oudeFase, naar: 'concept' });
    save();
    return { status: 200, ok: true, inhoud: d.inhoud, gewijzigd: d.gewijzigd,
      werkstroomVersie: werkstroomVersie(d) };
  }

  /* ---- delen op codenaam: alleen-lezen of meeschrijven, en weer intrekken ---- */
  async function deel(key, did, codenaam, aan, rechten) {
    const d = docMet(did);
    if (!d) return { status: 404, error: 'Document niet gevonden.' };
    if (d.key !== key) return { status: 403, error: 'Alleen de eigenaar kan delen.' };
    let doelKey = null;
    try { const t = keyVanCodenaam ? await keyVanCodenaam(String(codenaam || '').trim()) : null; doelKey = t && t.key; } catch (e) {}
    // een blokkade houdt nieuw delen tegen en verklapt zichzelf niet; intrekken kan altijd
    if (!doelKey || (aan !== false && blokkade.tussen(key, doelKey))) return { status: 404, error: 'Geen lid gevonden met die codenaam.' };
    if (doelKey === key) return { status: 400, error: 'Uzelf toevoegen hoeft niet.' };
    const uit = poort(d, 'delen');
    if (aan !== false && !uit.mag) return { status: 409, code: uit.code, error: uit.reden };
    d.gedeeldMet = (d.gedeeldMet || []).filter(k => k !== doelKey);
    d.bewerkers = (d.bewerkers || []).filter(k => k !== doelKey);
    if (aan !== false) {
      if (d.gedeeldMet.length + d.bewerkers.length >= 100) return { status: 409, error: 'Dit document is al met veel mensen gedeeld.' };
      if (rechten === 'bewerken') d.bewerkers.push(doelKey); else d.gedeeldMet.push(doelKey);
      try { sseToCustomer(doelKey, 'office', { kind: 'gedeeld', id: d.id, titel: d.titel, door: naamVan(key), rechten: rechten === 'bewerken' ? 'bewerken' : 'lezen' }); } catch (e) {}
    }
    d.gewijzigd = nu();
    d.laatstDoor = naamVan(key);
    schrijfAudit(d, key, aan === false ? 'deling-ingetrokken' : 'gedeeld',
      { rechten: aan === false ? 'uit' : (rechten === 'bewerken' ? 'bewerken' : 'lezen'), met: naamVan(doelKey) });
    save();
    return { status: 200, ok: true, gewijzigd: d.gewijzigd,
      gedeeldMet: d.gedeeldMet.map(naamVan), bewerkers: d.bewerkers.map(naamVan) };
  }

  const kringDeel = require('./gezinsdeling')({ save }, basis);

  const { aiHulp } = require("./schrijfhulp")({ docMet, verversDocument: basis.verversDocument,
    magLezen, magSchrijven, schoon, anthropic });

  return { officeVersies: versies, officeTerug: terug, officeDeel: deel, officeKring: kringDeel, officeAI: aiHulp };
};
