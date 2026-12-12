/* Herijking en menselijke vaststelling van een onderzoeksgraad.
   Het bestaande bewijsplafond en het tekenaarsregister begrenzen iedere overgang. */
'use strict';
const kader = require('./kader');
const lijn = require('./conclusielijn');
module.exports = ({ plafond, handtekeningNodig, nu, vindStudie, schoon, bestuur, audit, rid, save }) => {
  /* Zakt de graad mee als het bewijs eronder wegvalt? Ja. Dat is de hele reden
     dat de graad niet los wordt opgeslagen maar herijkt: anders houdt een
     conclusie "bewezen" nadat de dataset eronder is ingetrokken. */
  function herijk(s, c) {
    const p = plafond(s, c).graad;
    if ((kader.graad(c.graad) || kader.graad('aanname')).rang > p.rang) {
      lijn.noteer(c, { soort: 'herijkt', van: c.graad, naar: p.graad,
        oorzaak: 'het plafond zakte: ' + plafond(s, c).reden, at: nu() });
      c.graad = p.graad;
      c.herijkt = nu();
      /* De handtekening gold voor de graad die er stond, en die is nu lager.
         Hij vervalt dus -- maar alleen als de nieuwe graad er geen meer vraagt.
         Anders zou het wegstrepen van de handtekening het plafond opnieuw
         verlagen, en zakt een conclusie bij elke herijking een trede verder. */
      if (c.tekenaar && !handtekeningNodig(s, p)) c.tekenaar = null;
    }
  }

  function graadZet(id, b, wie) {
    const s = vindStudie(id); if (!s) return { status: 404, error: 'Dit onderzoek bestaat niet.' };
    b = b || {};
    const c = s.dossier.conclusies.find(x => x.id === String(b.conclusieId || ''));
    if (!c) return { status: 404, error: 'Deze conclusie bestaat niet.' };
    const doel = kader.graad(b.graad);
    if (!doel) return { status: 400, error: 'Kies een geldige bewijsgraad.' };
    /* Een handtekening zetten mag alleen door een tekenbevoegde van dit lab, en
       bij een menselijk onderwerp specifiek door een professional, reviewer of
       toezichthouder -- dezelfde rollen, maar de eis is hier expliciet omdat
       juist hier iemand geneigd is zichzelf te tekenen. */
    let tekenaar = c.tekenaar;
    const door = schoon(b.door, 80);
    if (door) {
      const t = bestuur.tekenaarVan(s.labId, door);
      if (!t) return { status: 403, error: 'Alleen een tekenbevoegde van dit lab tekent een conclusie; ' + door + ' staat niet in het register.' };
      tekenaar = { naam: door, rol: t.rol, at: nu() };
    }
    const proef = Object.assign({}, c, { tekenaar });
    const p = plafond(s, proef);
    if (doel.rang > p.graad.rang)
      return { status: 409, error: 'Deze conclusie kan hoogstens "' + p.graad.naam + '" dragen, omdat ' + p.reden + '.',
        plafond: p.graad.graad, gevraagd: doel.graad };
    const nodig = handtekeningNodig(s, doel);
    if (nodig && !tekenaar)
      return { status: 409, error: '"' + doel.naam + '" bestaat hier alleen met een handtekening; noem de mens die hem zet.' };
    /* De handtekening BLIJFT staan zolang de graad hem vraagt. Hem hier
       weggooien bij een graad die hem niet strikt nodig heeft, was de eerste
       versie -- en dan verlaagde de eerstvolgende herijking het plafond, zodat
       een conclusie zakte juist doordat er bewijs bij kwam. */
    lijn.noteer(c, { soort: 'graad-gezet', van: c.graad, naar: doel.graad,
      oorzaak: tekenaar ? 'gezet en getekend' : 'gezet op wat het bewijs kan dragen',
      door: door || schoon(wie, 80) || 'lab', at: nu() });
    c.graad = doel.graad; c.tekenaar = nodig ? tekenaar : null; c.voorstel = false;
    audit(s.labId, 'bewijs.graad', door || wie, s.id, c.id + ' -> ' + doel.graad);
    s.dossier.logboek.unshift({ id: rid(), tekst: 'Conclusie op "' + doel.naam + '"' + (tekenaar ? ', getekend door ' + tekenaar.naam : '') + '.', wie: door || schoon(wie, 80) || 'lab', at: nu() });
    save();
    return { ok: true, conclusie: c };
  }

  return { herijk, graadZet };
};
