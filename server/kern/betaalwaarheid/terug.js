/* Terugbetalingen bij de betaalwaarheid. Opdracht en webhook komen hier uit;
   een provider-refund telt nooit dubbel. Een weigering zet de HELE betaling op
   CONTROLE_NODIG, met opzet: daarna gaat er niets meer terug, ook geen tweede
   ticket, tot een mens keek en afrondde (./controle.js). */
'use strict';
const voerTerugbetaling = require('./terug-uitvoering');

module.exports = function teruglaag(ctx) {
  const { d, doos, save, nuIso, gebeurtenis, naar, STATUS, definitiefBetaald,
    publiek, betaal, hash, vast, gesprek } = ctx;
  const ACTIEF = new Set(['VASTGELEGD', 'BIJ_PROVIDER']);

  function opdrachten(r) {
    if (!Array.isArray(r.terugbetaalOpdrachten)) r.terugbetaalOpdrachten = [];
    return r.terugbetaalOpdrachten;
  }

  function opdrachtSleutel(r, invoer, centen) {
    const eigen = String(invoer.idem || '').trim();
    const grond = eigen ? 'idem:' + hash(eigen) : 'stand:' + (r.terugbetaaldCenten || 0) + ':' + centen;
    return 'terug:' + r.id + ':' + hash(grond).slice(0, 24);
  }

  function zoekOpdracht(r, invoer) {
    const lijst = opdrachten(r);
    if (invoer.opdrachtId) return lijst.find(x => x.id === invoer.opdrachtId) || null;
    if (invoer.providerRefundId) {
      const op = lijst.find(x => x.providerRefundId === String(invoer.providerRefundId));
      if (op) return op;
    }
    const c = Math.round(Number(invoer.centen));
    const passend = lijst.filter(x => ACTIEF.has(x.status) && x.centen === c);
    return passend.length === 1 ? passend[0] : null;
  }

  function zetControle(r, invoer, blokkade) {
    r.blokkade = blokkade;
    const op = zoekOpdracht(r, invoer);
    if (op) { op.status = 'CONTROLE_NODIG'; op.bijgewerktAt = nuIso(); }
    naar(r, STATUS.CONTROLE_NODIG, { bron: invoer.aanbieder || r.provider,
      providerRefundId: invoer.providerRefundId || null,
      ontvangenCenten: Math.round(Number(invoer.centen)), valuta: invoer.valuta || null });
    save();
    return false;
  }

  function boek(r, invoer) {
    const providerRefundId = String(invoer.providerRefundId || invoer.id || '');
    if (!Array.isArray(r.terugbetalingen)) r.terugbetalingen = [];
    const op = zoekOpdracht(r, Object.assign({}, invoer, { providerRefundId }));
    if (providerRefundId && r.terugbetalingen.some(x => x.providerRefundId === providerRefundId)) {
      if (op && op.status !== 'BEVESTIGD') {
        op.status = 'BEVESTIGD'; op.providerRefundId = providerRefundId; op.bijgewerktAt = nuIso(); save();
      }
      return true;
    }
    const centen = Math.round(Number(invoer.centen));
    if (invoer.valuta && String(invoer.valuta).toLowerCase() !== r.valuta)
      return zetControle(r, invoer, 'terugbetaalvaluta-wijkt-af');
    const gereserveerd = opdrachten(r).filter(x => x !== op && ACTIEF.has(x.status))
      .reduce((som, x) => som + x.centen, 0);
    const resterend = r.centen - (r.terugbetaaldCenten || 0) - gereserveerd;
    if (!Number.isFinite(centen) || centen <= 0 || centen > resterend) {
      return zetControle(r, Object.assign({}, invoer, { providerRefundId }), 'terugbetaalbedrag-wijkt-af');
    }
    if (r.status !== STATUS.TERUGBETALING_WACHT &&
        !naar(r, STATUS.TERUGBETALING_WACHT, { bron: invoer.aanbieder || r.provider, centen }))
      return zetControle(r, Object.assign({}, invoer, { providerRefundId }), 'terugbetaling-status-wijkt-af');
    r.terugbetaaldCenten = (r.terugbetaaldCenten || 0) + centen;
    r.terugbetalingen.push({ providerRefundId: providerRefundId || null,
      centen, at: nuIso(), aanbieder: invoer.aanbieder || r.provider });
    if (op) {
      op.status = 'BEVESTIGD'; op.providerRefundId = providerRefundId || op.providerRefundId || null;
      op.bijgewerktAt = nuIso();
    }
    naar(r, r.terugbetaaldCenten === r.centen ? STATUS.TERUGBETAALD : STATUS.GEDEELTELIJK_TERUGBETAALD,
      { bron: invoer.aanbieder || r.provider, providerRefundId, centen });
    save(); return true;
  }

  async function terugbetalen(id, invoer) {
    const r = doos()[id];
    if (!r || !definitiefBetaald(r.status)) throw new Error('Alleen bevestigd geld kan terugbetaald worden.');
    const centen = Math.round(Number(invoer.centen));
    const sleutel = opdrachtSleutel(r, invoer, centen);
    let op = opdrachten(r).find(x => x.idemSleutel === sleutel);
    if (op && op.centen !== centen) throw new Error('Deze terugbetaalsleutel hoort al bij een andere opdracht.');
    if (op && op.status === 'BEVESTIGD') return publiek(r);
    if (op && (!ACTIEF.has(op.status) || op.escalatie || gesprek.teOud(op)))
      throw new Error('Deze terugbetaling wacht op menselijke controle en mag niet automatisch opnieuw worden aangeboden.');
    if (op && op.status === 'BIJ_PROVIDER') return publiek(r); // de bank heeft haar al (./terugveeg.js)
    const andereActief = opdrachten(r).find(x => ACTIEF.has(x.status) && x !== op);
    if (andereActief) throw new Error('Er loopt al een terugbetaling voor deze betaling. Wacht op de providerbevestiging.');
    const gereserveerd = opdrachten(r).filter(x => ACTIEF.has(x.status) && x !== op)
      .reduce((som, x) => som + x.centen, 0);
    const resterend = r.centen - (r.terugbetaaldCenten || 0) - gereserveerd;
    if (!Number.isFinite(centen) || centen <= 0 || centen > resterend) throw new Error('Ongeldig terugbetaalbedrag.');
    if (!op) {
      op = { id: 'TR-' + hash(sleutel).slice(0, 16).toUpperCase(), idemSleutel: sleutel,
        centen, reden: String(invoer.reden || '').slice(0, 120), status: 'VASTGELEGD',
        providerRefundId: null, pogingen: 0, at: nuIso(), bijgewerktAt: nuIso() };
      opdrachten(r).push(op);
      if (!naar(r, STATUS.TERUGBETALING_WACHT, { centen, reden: op.reden, opdrachtId: op.id })) {
        opdrachten(r).pop(); throw new Error('De betaling staat niet in een terugbetaalbare toestand.');
      }
      gebeurtenis(r, 'TERUGBETALING_VASTGELEGD', { opdrachtId: op.id, centen });
      save(); /* bedrag is gereserveerd VOORDAT de externe rail wordt gebeld */
    }
    const bezig = gesprek.lopend.get(op.id);
    if (bezig) return bezig;
    op.bezigSinds = nuIso(); save(); // zo weet ook een andere server het (./gesprek.js)
    // Ook waar een verzoek pas aan het eind bewaart, staat het bedrag vast voordat de rail wordt gebeld, en de
    // uitkomst erna, wat de aanroeper ook zegt (./start.js). Na het vastleggen geldt de verse rij. Ging er
    // intussen elders iets terug dat dit verzoek niet zag, dan klopt zijn sommetje niet en gaat er niets.
    const gezien = new Set(opdrachten(r).map(x => x.id));
    const keur = kaart => {
      if (opdrachten(kaart.betaalWaarheid[id]).every(x => gezien.has(x.id))) return;
      throw Object.assign(new Error('Er ging net al iets terug op deze betaling. Kijk eerst hoeveel er nog openstaat.'),
        { code: 'TERUGBETALING_INGEHAALD', status: 409, nietVerstuurd: true });
    };
    const nuVast = nee => Promise.resolve(vast && vast(nee));
    const werk = nuVast(keur).then(() => {
      const vers = doos()[id], deze = opdrachten(vers).find(x => x.id === op.id);
      return voerTerugbetaling({ r: vers, op: deze, centen, sleutel, invoer, betaal, nuIso, save, gebeurtenis, zetControle, boek, publiek })
        .finally(() => { delete deze.bezigSinds; save(); return nuVast().catch(() => {}); });
    });
    gesprek.lopend.set(op.id, werk);
    try { return await werk; } finally { gesprek.lopend.delete(op.id); }
  }

  async function providerTerugbetaling(invoer) {
    const meldingen = d().betaalWaarheidMeldingen || (d().betaalWaarheidMeldingen = {});
    const eventId = String(invoer.eventId || ('refund:' + invoer.providerRefundId));
    if (meldingen[eventId] && meldingen[eventId].verwerktAt) return meldingen[eventId].betalingId || null;
    if (!meldingen[eventId]) meldingen[eventId] = { eventId, aanbieder: invoer.aanbieder,
      providerId: invoer.providerPaymentId || null, ontvangenAt: nuIso(), verwerktAt: null, soort: 'terugbetaling' };
    save();
    const r = Object.values(doos()).find(x =>
      (invoer.providerPaymentId && (x.providerPaymentId === invoer.providerPaymentId || x.providerId === invoer.providerPaymentId)) ||
      (invoer.referentie && x.id === invoer.referentie));
    if (!r) throw new Error('De oorspronkelijke betaling van deze terugbetaling is niet gevonden.');
    const bron = String(invoer.aanbieder || '').trim().toLowerCase();
    const eigenaar = String(r.provider || '').trim().toLowerCase();
    if (!bron || !eigenaar || bron !== eigenaar) {
      /* Een providerreferentie is geen bewijs dat die provider dit geld bezit.
         Een ondertekend Stripe-bericht mag dus nooit via alleen de RTG-
         referentie een Mollie- of Adyen-betaling terugboeken. Dit is een
         semantische mismatch: opnieuw aanbieden verandert hem niet, daarom
         zetten we de waarheid zichtbaar op menselijke controle en sluiten we
         alleen de inboxregel af. Er wordt geen cent geboekt. */
      zetControle(r, invoer, 'terugbetaalprovider-wijkt-af');
    } else if (invoer.gelukt === false) {
      zetControle(r, invoer, 'terugbetaling-mislukt');
    } else boek(r, { providerRefundId: invoer.providerRefundId,
      centen: invoer.centen, valuta: invoer.valuta, aanbieder: invoer.aanbieder });
    meldingen[eventId].betalingId = r.id; meldingen[eventId].verwerktAt = nuIso(); save();
    return r.id;
  }

  return { terugbetalen, providerTerugbetaling };
};
