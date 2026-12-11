/* RTF Living Lab, deel "bewijs": de motor die voorkomt dat een mooi verhaal een
   feit wordt.

   Een conclusie is hier geen zin maar een zin MET zijn dragers: bronnen,
   datasets, observaties, interviews, experimenten en statistiek. De bewijsgraad
   (aanname / waarneming / indicatie / sterk bewijs / bewezen binnen deze studie)
   is daarmee niet iets wat je kiest, maar iets wat je verdient.

   DRIE PLAFONDS, en een conclusie zakt naar het laagste ervan:

   1. WAT ER LIGT. Nul dragers is een aanname. Eén drager is een waarneming.
      Een patroon (drie dragers, uit minstens twee verschillende soorten) is een
      indicatie. Hoger dan indicatie komt er nooit uit rekenwerk alleen.
   2. WAT DE METHODE KAN DRAGEN. Acht interviews blijven acht interviews, ook
      met tien citaten: `plan.hoogstBewijs` uit ./plan.js is een hard plafond.
      Zonder plan is dat plafond `waarneming` -- wie nog geen opzet heeft, heeft
      per definitie geen vergelijking.
   3. WIE HET TEKENT. "Sterk bewijs" en "bewezen" dragen `mens: true` in
      ./kader.js: die graden bestaan alleen met de handtekening van een
      tekenbevoegde. En bij een MENSELIJK onderwerp (welzijn, gedrag, cohesie,
      onderwijs) ligt die grens een stap lager -- daar vraagt alles boven
      "waarneming" al een professionele handtekening. Dat is punt 3 van de
      opdracht in code: bij mentale en sociale onderwerpen weegt het menselijke
      oordeel zwaarder, en neemt de AI geen risicovolle conclusie.

   De AI komt in dit bestand niet voor. Dat is geen omissie maar het ontwerp:
   ./ai.js kan een conclusie VOORSTELLEN, en dat voorstel loopt daarna langs
   precies dezelfde drie plafonds als dat van een mens. */
'use strict';

const kader = require('./kader');
/* De geschiedenis van een conclusie (./conclusielijn.js): elke verandering krijgt
   een regel met haar OORZAAK. Een conclusie is geen zin in een PDF maar iets dat
   stijgt, zakt en soms wordt herzien; wie alleen de laatste stand ziet, ziet niet
   dat een lab van gedachten is veranderd. */
const lijn = require('./conclusielijn');
const graden = require('./graden');

const SOORTEN_BEWIJS = ['bron', 'dataset', 'observatie', 'interview', 'experiment', 'statistiek'];

module.exports = (ctx) => {
  const { nu, rid, schoon, audit, vindStudie, save, bestuur } = ctx;

  // de ladder zelf staat in ./graden.js: puur rekenwerk, geen opslag
  const { plafond, handtekeningNodig } = graden;

  function conclusieBij(id, b, wie) {
    const s = vindStudie(id); if (!s) return { status: 404, error: 'Dit onderzoek bestaat niet.' };
    b = b || {};
    const tekst = schoon(b.tekst, 600);
    if (tekst.length < 10) return { status: 400, error: 'Wat concludeert u? Schrijf het als een bewering.' };
    if (s.dossier.conclusies.length >= 200) return { status: 400, error: 'Tweehonderd conclusies is genoeg; voeg ze liever samen.' };
    const c = { id: rid(), tekst, graad: 'aanname', bewijs: [], tekenaar: null,
      door: schoon(wie, 80) || 'lab', voorstel: !!b.voorstel, at: nu(), geschiedenis: [] };
    lijn.noteer(c, { soort: 'gemaakt', naar: 'aanname', oorzaak: 'opgeschreven als bewering',
      door: c.door, at: c.at });
    s.dossier.conclusies.unshift(c);
    audit(s.labId, 'bewijs.conclusie', wie, s.id, tekst.slice(0, 60));
    save();
    return { ok: true, conclusie: c, plafond: plafond(s, c).graad.graad };
  }

  /* Bewijs onder een conclusie hangen. `ref` wijst naar iets dat in dit dossier
     bestaat -- een bronId, een datasetId, een observatieId. Een verwijzing naar
     iets dat er niet is, is de stilste manier om bewijs te verzinnen, dus die
     wordt hier nagetrokken en niet aangenomen. */
  function bewijsKoppel(id, b, wie) {
    const s = vindStudie(id); if (!s) return { status: 404, error: 'Dit onderzoek bestaat niet.' };
    b = b || {};
    const c = s.dossier.conclusies.find(x => x.id === String(b.conclusieId || ''));
    if (!c) return { status: 404, error: 'Deze conclusie bestaat niet.' };
    const soort = SOORTEN_BEWIJS.includes(b.soort) ? b.soort : null;
    if (!soort) return { status: 400, error: 'Kies een bewijssoort: ' + SOORTEN_BEWIJS.join(', ') + '.' };
    if (b.weg) {
      c.bewijs = c.bewijs.filter(w => !(w.soort === soort && w.ref === String(b.ref || '')));
      lijn.noteer(c, { soort: 'drager-eraf', oorzaak: 'een ' + soort + ' viel weg onder deze conclusie',
        door: schoon(wie, 80) || 'lab', at: nu() });
      herijk(s, c);
      save();
      return { ok: true, conclusie: c, plafond: plafond(s, c).graad.graad };
    }
    const ref = schoon(b.ref, 60);
    const bestaat = {
      bron: () => s.dossier.bronnen.find(x => x.id === ref),
      dataset: () => s.dossier.datasets.find(x => x.id === ref),
      observatie: () => s.dossier.observaties.find(x => x.id === ref)
    }[soort];
    if (bestaat) {
      const gevonden = bestaat();
      if (!gevonden) return { status: 404, error: 'Dat ' + soort + '-bewijs staat niet in dit dossier.' };
      /* Een bron die niemand heeft nagetrokken draagt niets. Dit is de plek waar
         "ik heb ergens gelezen dat" strandt. */
      if (soort === 'bron' && !gevonden.nagetrokken)
        return { status: 409, error: 'Deze bron is nog niet nagetrokken; een ongecontroleerde bron draagt geen conclusie.' };
    } else if (ref.length < 3) {
      // interview, experiment en statistiek verwijzen naar iets buiten het
      // dossier; dan is een omschrijving het minimum.
      return { status: 400, error: 'Beschrijf waar dit ' + soort + '-bewijs vandaan komt.' };
    }
    if (c.bewijs.some(w => w.soort === soort && w.ref === ref)) return { status: 409, error: 'Dit bewijs hangt er al onder.' };
    if (c.bewijs.length >= 50) return { status: 400, error: 'Vijftig dragers onder één conclusie is genoeg.' };
    c.bewijs.push({ soort, ref, notitie: schoon(b.notitie, 200), door: schoon(wie, 80) || 'lab', at: nu() });
    lijn.noteer(c, { soort: 'drager-erbij', oorzaak: 'een ' + soort + ' kwam eronder te staan',
      door: schoon(wie, 80) || 'lab', at: nu() });
    herijk(s, c);
    audit(s.labId, 'bewijs.koppel', wie, s.id, c.id + ' <- ' + soort);
    save();
    return { ok: true, conclusie: c, plafond: plafond(s, c).graad.graad };
  }

  const { herijk, graadZet } = require("./bewijsgraad")({ plafond, handtekeningNodig, nu, vindStudie, schoon, bestuur, audit, rid, save });

  return { conclusieBij, bewijsKoppel, graadZet, plafond, handtekeningNodig, SOORTEN_BEWIJS };
};
