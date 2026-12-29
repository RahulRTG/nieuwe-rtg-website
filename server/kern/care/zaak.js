/* Care (deelmodule): de aanbiederkant (dagagenda, afronden met verdiensten)
   en de herstel-/verblijfpakketten met Rahul-boekactie. careBoek en
   careBetaal komen via de context binnen nadat kern/care.js de ledenlaag
   heeft gemount. */
module.exports = (ctx) => {
  const { db, save, crypto, schoon, notify, zorgVoor,
    nu, vandaag, eur, INTAKE_DAGEN, lijsten, aanbiederVan, behandelingVan, intakeActief } = ctx;
  const { careBoek, careBetaal, aanbiedersVanSupplier } = ctx;
  const C = ctx.opslag || require('./opslag')(ctx); // ./opslag.js, gebouwd in ../care.js
  /* Een bewaarde kopie is geen zelfstandig raadpleegrecht. Oude boekingen
     zonder herkomst worden niet automatisch aan een nieuwe toestemming
     gekoppeld. Intrekken, verlopen en bijwerken sluiten de oude kopie. */
  const annuleren = ctx.annuleren = ctx.annuleren || require('./annuleren')(ctx);
  const gedeeldeIntake = require('./intakebron')(ctx).voorBoeking;
  const zorgBevoegd = require('./bevoegdheid')(ctx);
  const casusToegang = require('./casus')(ctx);
  function careAgenda(supplierCode, datumIn, actor) {
    lijsten();
    const eigen = aanbiedersVanSupplier(supplierCode);
    if (!eigen.length) return { status: 409, error: 'Dit account is geen zorgaanbieder.' };
    const ids = eigen.map(a => a.id);
    const datum = /^\d{4}-\d{2}-\d{2}$/.test(String(datumIn || '')) ? datumIn : vandaag();
    const behandelaars = [].concat(...eigen.map(a => (a.behandelaars || []).map(b => ({ id: b.id, naam: b.naam, functie: b.functie }))));
    const afspraken = C.bak('careBoekingen')
      .filter(x => ids.includes(x.aanbiederId) && x.datum === datum && x.paid && x.status !== 'geannuleerd')
      .filter(x => casusToegang(aanbiederVan(x.aanbiederId), x, actor))
      .sort((p, q) => p.tijd.localeCompare(q.tijd))
      .map(x => {
        const bevoegd = zorgBevoegd(aanbiederVan(x.aanbiederId), x, actor);
        return {
        ref: x.ref, tijd: x.tijd, duurMin: x.duurMin,
        behandelingNaam: x.behandelingNaam, soort: x.soort,
        behandelaarId: x.behandelaarId, behandelaarNaam: x.behandelaarNaam,
        codenaam: x.codenaam, status: x.status, prijs: x.prijs,
        // de zorgcontext die het lid deelt: allergenen/dieet + (voor een
        // kliniek) de uitdrukkelijk gedeelde intake
        // De oude boekingskopie verleent geen blijvend leesrecht. Gebruik de
        // bestaande actuele profielpoort, inclusief haar inzageregistratie.
        zorgToegang: bevoegd ? 'toegestaan' : 'niet-toegestaan',
        zorg: bevoegd && (x.zorgGedeeld === true || x.zorg) ? zorgVoor(x.key, { zaak: 'care:' + x.aanbiederId,
          reden: 'actueel gedeeld zorgprofiel bij een zorgafspraak' }) : null,
        intake: bevoegd ? gedeeldeIntake(x) : null,
        // of het lid toestaat dat deze aanbieder iets vastlegt; alleen voor wie het ook mag
        vastleggen: bevoegd && typeof ctx.vastleggingActief === 'function' && !!ctx.vastleggingActief(x.key, x.aanbiederId)
      }; });
    return { ok: true, datum, aanbieder: eigen[0].naam, behandelaars, afspraken, ...annuleren.zaakBeeld(eigen, actor),
      metingen: Object.entries(ctx.meetbaar || {}).map(([id, o]) => ({ id, label: o.label, eenheid: o.eenheid })) };
  }

  function careAfronden(supplierCode, refIn, actor) {
    lijsten();
    const ids = aanbiedersVanSupplier(supplierCode).map(a => a.id);
    const bk = C.bak('careBoekingen').find(x => x.ref === String(refIn || '') && ids.includes(x.aanbiederId));
    if (!bk) return { status: 404, error: 'Afspraak niet gevonden.' };
    if (!casusToegang(aanbiederVan(bk.aanbiederId), bk, actor))
      return { status: 403, error: 'Uw persoonlijke bevoegdheid voor deze afspraak is niet vastgesteld.' };
    if (bk.status === 'geannuleerd') return { status: 409, error: 'Deze afspraak is geannuleerd.' };
    if (!bk.paid) return { status: 409, error: 'Deze afspraak is nog niet betaald.' };
    // afronden sluit het annuleren af: dat kan dus niet vooraf
    if (bk.datum > vandaag()) return { status: 409, error: 'Die afspraak moet nog komen.' };
    bk.status = 'afgerond';
    bk.afgerondOp = nu();
    save();
    if (bk.key) notify(bk.key, { icon: 'pas', title: bk.aanbiederNaam + ': tot ziens', body: bk.behandelingNaam + ' afgerond. Fijne dag.', scope: 'care' });
    return { ok: true, ref: bk.ref };
  }

  /* ---- herstel- & verblijfpakketten ----
     Een behandeling gekoppeld aan een hotelverblijf, als één pakket met één
     prijs (voordeliger dan los). Het pakket boekt de behandeling in de gewone
     agenda (met dezelfde schaarste en zorgcontext) en legt het verblijf erbij
     vast. Betalen loopt via RTG Pay, net als de rest. */
  const pakketten = () => {
    C.bak('carePakketBoekingen');
    if (ctx.demoAanbod === true && !C.bak('carePakketten').length) {
      C.zetBak('carePakketten', [
        { id: 'herstel', demonstratie: true, naam: 'Herstel & Ontspan', aanbiederId: 'zenith', behandelingId: 'zt2',
          hotelCode: 'HOSHI', hotelNaam: 'Aguamarina Ibiza', nachten: 2, prijs: 995,
          beschrijving: 'Twee nachten aan zee bij Aguamarina met een hot stone massage bij Zenith. Kom thuis alsof u weken weg was.' },
        { id: 'balans', demonstratie: true, naam: 'Balans-weekend', aanbiederId: 'zenith', behandelingId: 'zt3',
          hotelCode: 'HOSHI', hotelNaam: 'Aguamarina Ibiza', nachten: 1, prijs: 545,
          beschrijving: 'Een nacht rust met een gezichtsbehandeling. Een korte adempauze op het eiland.' }
      ]);
      save();
    }
  };
  const pakketVan = id => C.kijk('carePakketten').find(p => p.id === String(id || ''));

  // de richtprijs per nacht van het gekoppelde hotel: de goedkoopste kamer,
  // zodat het losse alternatief eerlijk wordt berekend (en dus het voordeel)
  const nachtprijsVan = hotelCode => {
    const h = (db.data.suppliers || []).find(s => s.code === hotelCode);
    const kamers = (h && h.rooms || []).map(r => r.price).filter(n => n > 0);
    return kamers.length ? Math.min.apply(null, kamers) : 400;
  };

  function carePakketOverzicht() {
    pakketten();
    return {
      ok: true,
      pakketten: C.bak('carePakketten').map(p => {
        const a = aanbiederVan(p.aanbiederId);
        const b = behandelingVan(a, p.behandelingId);
        const los = (b ? b.prijs : 0) + p.nachten * nachtprijsVan(p.hotelCode); // losse prijs: behandeling + verblijf
        return {
          id: p.id, demonstratie: p.demonstratie === true, naam: p.naam, beschrijving: p.beschrijving, prijs: p.prijs,
          aanbiederNaam: a ? a.naam : '', behandelingNaam: b ? b.naam : '', duurMin: b ? b.duurMin : 0,
          tijden: b ? (b.tijden || []) : [], hotelNaam: p.hotelNaam, nachten: p.nachten,
          bespaar: Math.max(0, los - p.prijs), annuleerUren: annuleren.termijnVan(a)
        };
      })
    };
  }

  function carePakketBoek(sess, codenaam, body) {
    pakketten();
    if (sess.tier === 'guest') return { status: 403, error: 'Boeken kan alleen met een lidmaatschap.' };
    const p = pakketVan(body.pakketId);
    if (!p) return { status: 404, error: 'Dit pakket bestaat niet.' };
    // de behandeling boekt in de gewone agenda: zelfde schaarste en zorgcontext
    const r = careBoek(sess, codenaam, { aanbiederId: p.aanbiederId, behandelingId: p.behandelingId, datum: body.datum, tijd: body.tijd });
    if (r.error) return r;
    const pb = {
      id: crypto.randomBytes(4).toString('hex'),
      ref: 'RTG-P-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
      pakketId: p.id, naam: p.naam, key: sess.key, codenaam: schoon(codenaam, 40),
      careRef: r.boeking.ref, hotelCode: p.hotelCode, hotelNaam: p.hotelNaam, nachten: p.nachten,
      datum: r.boeking.datum, tijd: r.boeking.tijd, prijs: p.prijs,
      status: 'wacht-op-betaling', paid: false, at: nu()
    };
    C.bak('carePakketBoekingen').unshift(pb);
    C.zetBak('carePakketBoekingen', C.bak('carePakketBoekingen').slice(0, 100000));
    save();
    return { ok: true, pakket: pb, behandeling: r.boeking };
  }

  /* Betalen aan twee zaken, naar verhouding (besluit eigenaar 19 oktober
     2026): ./pakketbetaal.js. Lezen zonder scheppen: de boekingenlijst en de
     catalogus ontstaan waar ze getoond worden, niet bij een betaling. */
  const pakketBetaal = require('./pakketbetaal')({ ...ctx, opslag: C });
  const carePakketBetaal = (sess, refIn, verdien) => pakketBetaal.carePakketBetaal(sess, refIn, verdien, { pakketVan, nachtprijsVan });

  function carePakketMijn(key) {
    pakketten();
    return {
      ok: true,
      pakketten: C.bak('carePakketBoekingen').filter(x => x.key === key && x.status !== 'geannuleerd').slice(0, 20)
        .map(x => ({ ref: x.ref, naam: x.naam, hotelNaam: x.hotelNaam, nachten: x.nachten, datum: x.datum, tijd: x.tijd, prijs: x.prijs, paid: x.paid, status: x.status,
          behandelingWeg: C.kijk('careBoekingen').some(b => b.ref === x.careRef && b.key === key && b.status === 'geannuleerd') }))
    };
  }

  /* Rahul-actie: exact dezelfde functies achter een gewone zin.
     "boek een massage bij Zenith morgen om 15:00" -> voorstel -> ja. */
  async function boekBehandelingActie(session, body, verdien) {
    const r = careBoek(session, body.codenaam || '', body);
    if (r.error) return r;
    return careBetaal(session, r.boeking.ref, verdien);
  }

  return { careAgenda, careAfronden, carePakketOverzicht, carePakketBoek, carePakketBetaal, carePakketMijn, boekBehandelingActie };
};
