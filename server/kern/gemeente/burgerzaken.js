/* Gemeente-domein "burgerzaken": pijler 2, balie-afspraken en verhuizingen. Vrije
   tijdsloten per balieproduct met een capaciteit per slot, een afspraak maken
   (dubbel voor hetzelfde product wordt geweigerd), een verhuizing doorgeven en de
   eigen afspraken volgen/annuleren. De medewerker ziet de dagplanning. Krijgt de
   gedeelde ctx van kern/gemeente/index.js. */
const tijdzone = require('../tijdzone');
const hoogstens = require('../../db/hoogstens');
module.exports = (ctx) => {
  const { save, nu, vandaag, isDatum, id, ref, schoon, seed, deGemeente, sseToSupplier, BURGERZAKEN, BALIE_SLOTS } = ctx;
  const G = ctx.opslag; // ./opslag.js

  /* GEEN GEMEENTE, GEEN BALIE. `!g ||` betekende: is er geen gemeente, dan is de
     balie OPEN. Dat is precies verkeerd om -- een balie van een gemeente die
     niet bestaat kan niet open zijn, en met slots erbij zou iemand een afspraak
     boeken waar niemand op hem wacht. De soorten blijven staan: dat is een
     catalogus van wat een gemeente kán doen, geen belofte dat het hier kan. */
  function burgerzakenOverzicht() {
    seed();
    const g = deGemeente();
    return {
      ok: true, open: !!(g && (!g.gemeente || g.gemeente.balie.open !== false)),
      ...(g ? {} : { reden: 'Er is nog geen gemeente aangesloten; afspraken maken kan zodra dat wel zo is.' }),
      soorten: Object.entries(BURGERZAKEN).map(([k, v]) => ({ id: k, label: v.label, opAfspraak: v.balie, duurMin: v.duurMin }))
    };
  }
  const opSlot = (datum, tijd) => a => a.datum === datum && a.tijd === tijd && a.status === 'gepland';
  const bezetOp = (datum, tijd) => G.lijst('gemeenteAfspraken').filter(opSlot(datum, tijd)).length;
  function burgerzakenSlots(soort, datum) {
    seed();
    if (!deGemeente()) return { status: 409, error: 'Er is nog geen gemeente aangesloten, dus er zijn geen baliemomenten.' };
    if (!BURGERZAKEN[soort] || !BURGERZAKEN[soort].balie) return { status: 400, error: 'Kies een balieproduct.' };
    if (!isDatum(datum) || datum < vandaag()) return { status: 400, error: 'Kies een datum vanaf vandaag.' };
    const g = deGemeente();
    const cap = (g && g.gemeente && g.gemeente.balie.capaciteitPerSlot) || 2;
    const nuTijd = tijdzone.hhmmIn();
    const slots = BALIE_SLOTS
      .filter(t => datum > vandaag() || t > nuTijd)
      .map(t => ({ tijd: t, vol: bezetOp(datum, t) >= cap }));
    return { ok: true, soort, label: BURGERZAKEN[soort].label, slots };
  }
  function maakBurgerzakenAfspraak(sess, codenaam, data) {
    seed();
    data = data || {};
    const soort = data.soort;
    if (!BURGERZAKEN[soort] || !BURGERZAKEN[soort].balie) return { status: 400, error: 'Kies een balieproduct.' };
    if (!isDatum(data.datum) || data.datum < vandaag()) return { status: 400, error: 'Kies een datum vanaf vandaag.' };
    if (!BALIE_SLOTS.includes(String(data.tijd || ''))) return { status: 400, error: 'Kies een geldig tijdslot.' };
    const g = deGemeente();
    const cap = (g && g.gemeente && g.gemeente.balie.capaciteitPerSlot) || 2;
    if (bezetOp(data.datum, data.tijd) >= cap) return { status: 409, error: 'Dit tijdslot is vol. Kies een ander tijdstip.' };
    const mijne = a => a.key === sess.key && a.soort === soort && a.status === 'gepland';
    if (G.lijst('gemeenteAfspraken').some(mijne))
      return { status: 409, error: 'Je hebt al een afspraak voor ' + BURGERZAKEN[soort].label + ' openstaan.' };
    const a = {
      id: id(), ref: ref('A'), gemeente: g ? g.code : 'GEMEENTE', soort, soortLabel: BURGERZAKEN[soort].label,
      datum: data.datum, tijd: data.tijd, key: sess.key, codenaam, notitie: schoon(data.notitie, 200),
      status: 'gepland', at: nu()
    };
    G.pak('gemeenteAfspraken').unshift(a);
    G.zet('gemeenteAfspraken', G.pak('gemeenteAfspraken').slice(0, 20000));
    hoogstens('gemeenteAfspraken', opSlot(data.datum, data.tijd), cap);
    hoogstens('gemeenteAfspraken', mijne, 1);
    save();
    if (g && sseToSupplier) sseToSupplier(g.code, 'sync', { scope: 'gemeente' });
    return { ok: true, afspraak: { ref: a.ref, soort, soortLabel: a.soortLabel, datum: a.datum, tijd: a.tijd, status: a.status } };
  }
  function verhuizingDoorgeven(sess, codenaam, data) {
    seed();
    data = data || {};
    const nieuwAdres = schoon(data.nieuwAdres, 160);
    if (nieuwAdres.length < 4) return { status: 400, error: 'Vul je nieuwe adres in.' };
    const g = deGemeente();
    const a = {
      id: id(), ref: ref('V'), gemeente: g ? g.code : 'GEMEENTE', soort: 'verhuizing', soortLabel: BURGERZAKEN.verhuizing.label,
      datum: isDatum(data.datum) ? data.datum : null, tijd: null, key: sess.key, codenaam,
      nieuwAdres, huidigAdres: schoon(data.huidigAdres, 160) || null, aantal: Math.min(12, Math.max(1, parseInt(data.aantal, 10) || 1)),
      status: 'ontvangen', at: nu()
    };
    G.pak('gemeenteAfspraken').unshift(a);
    save();
    if (g && sseToSupplier) sseToSupplier(g.code, 'sync', { scope: 'gemeente' });
    return { ok: true, aanvraag: { ref: a.ref, soortLabel: a.soortLabel, nieuwAdres, status: a.status } };
  }
  function mijnAfspraken(key) {
    return G.lijst('gemeenteAfspraken').filter(a => a.key === key).slice(0, 50)
      .map(a => ({ ref: a.ref, soort: a.soort, soortLabel: a.soortLabel, datum: a.datum, tijd: a.tijd, status: a.status, nieuwAdres: a.nieuwAdres || null }));
  }
  function afspraakAnnuleer(key, r) {
    const a = G.lijst('gemeenteAfspraken').find(x => x.ref === String(r || '') && x.key === key);
    if (!a) return { status: 404, error: 'Afspraak niet gevonden.' };
    if (!['gepland', 'ontvangen'].includes(a.status)) return { status: 409, error: 'Deze afspraak is al ' + a.status + '.' };
    a.status = 'geannuleerd';
    save();
    return { ok: true };
  }

  /* ---- gemeente-medewerkers ---- */
  function afsprakenLijst(datum) {
    seed();
    const d = isDatum(datum) ? datum : vandaag();
    return { ok: true, datum: d, afspraken: G.lijst('gemeenteAfspraken')
      .filter(a => (a.datum === d || (a.soort === 'verhuizing' && a.status === 'ontvangen')) && a.status !== 'geannuleerd')
      .map(a => ({ ref: a.ref, soort: a.soort, soortLabel: a.soortLabel, tijd: a.tijd, codenaam: a.codenaam, status: a.status, nieuwAdres: a.nieuwAdres || null })) };
  }

  return { burgerzakenOverzicht, burgerzakenSlots, afspraakMaak: maakBurgerzakenAfspraak, verhuizingDoorgeven, mijnAfspraken, afspraakAnnuleer, afsprakenLijst };
};
