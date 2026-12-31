/* DE ORGANISATOR ZEGT EEN TIJDSLOT AF, en iedereen krijgt zijn geld terug.

   Sluiten (./activiteitendicht.js) hield alleen NIEUWE boekingen tegen en zei
   "neem zelf contact op met deze gasten". Hier drukt een mens echt op annuleren,
   met een reden die elke koper leest.

   DE VOLGORDE.
     1. het slot gaat dicht, zodat niemand nog een kaartje koopt dat niet bestaat;
     2. kaartje voor kaartje langs de BESTAANDE terugweg (eerst het geld, dan de
        stand: ./ervaring/leden/boeking-annuleren.js), met daarna een bericht;
     3. de eigen transferrit bij dat kaartje net zo.

   HALF GELUKT IS NOOIT KLAAR. Wat niet lukt (te weinig saldo bij de zaak, een
   betaling waarvan de uitkomst nog niet vaststaat) blijft openstaan en komt terug
   in het antwoord. Nog eens drukken doet alleen wat nog open staat: een kaartje dat
   klaar is, heeft een eindstand en wordt overgeslagen.

   EEN KAARTJE VAN DE DEUR hangt aan geen lid. Daar kan niets heen worden geboekt;
   het vervalt, en de zaak krijgt het bonnummer om het geld aan de balie terug te
   geven. Dat staat er zo, en niet als "terugbetaald". */
'use strict';
const dicht = require('./activiteitendicht');
const { terugVelden } = require('./pay/bonterug');
const EIND = ['geweigerd', 'geannuleerd', 'terugbetaald', 'afgerond'];
const RIT_KLAAR = ['geweigerd', 'afgerond', 'aan-boord'];
const bezig = new Set();   // een tweede tik terwijl de eerste nog loopt

module.exports = ({ ritten, save, nu, ervaring, boekingenVanZaak, appbrug, notify, sseToCustomer }) => {
  const euro = n => '\u20AC\u00A0' + Number(n || 0).toFixed(2).replace('.', ',');
  const vanSlot = (code, v) => boekingenVanZaak(code).filter(b => b.kind === 'ticket' && b.activiteitId === v.activiteitId &&
    b.datum === v.datum && b.tijd === v.tijd);
  const open = b => !EIND.includes(b.status) && (b.paid || b.betaalClaim || Date.now() - Date.parse(b.at) < 30 * 60000);
  const ritVan = b => ritten().find(r => r.ticketRef === b.ref && !RIT_KLAAR.includes(r.status));

  /* Wat er nog te doen is; ook wat de zaak ziet voordat hij drukt. */
  function slotStand(code, v) {
    const alle = vanSlot(code, v), nog = alle.filter(open), betaald = nog.filter(b => b.paid && b.price > 0);
    const lid = betaald.filter(b => !b.deur);
    return { kaartjes: nog.length, personen: nog.reduce((n, b) => n + (b.personen || 1), 0),
      terugEuro: Math.round(lid.reduce((n, b) => n + b.price, 0) * 100) / 100,
      aanBalie: alle.filter(b => (open(b) || b.geldAanBalie) && b.deur && b.price > 0 && (b.paid || b.geldAanBalie))
        .map(b => ({ ref: b.ref, euro: b.price })) };
  }

  async function ritTerug(b) {
    const r = ritVan(b);
    if (!r) return null;
    if (r.paid && !r.refunded && r.quote > 0) {
      const t = await ervaring.stortTerugNaarLid(r, 'Transfer geannuleerd');
      if (t.error) return t;
      Object.assign(r, { paid: false }, terugVelden(nu()));
    }
    r.status = 'geweigerd'; r.geannuleerdDoor = 'zaak'; save();
    if (r.opdrachtRef && appbrug) appbrug.standDoor(r, 'geweigerd');
    return { ok: true };
  }

  async function slotAnnuleer(zaak, body, actueel) {
    const v = { activiteitId: String(body.activiteitId || ''), datum: String(body.datum || ''), tijd: String(body.tijd || '') };
    const act = (zaak.activiteiten || []).find(a => a.id === v.activiteitId);
    if (!act || !(act.tijden || []).includes(v.tijd) || !/^\d{4}-\d{2}-\d{2}$/.test(v.datum))
      return { status: 404, error: 'Dit tijdslot bestaat niet (meer).' };
    const eerder = dicht.dichtOp(zaak, v.datum, act.id, v.tijd);
    const reden = String(body.reden || (eerder && eerder.reden) || '').replace(/[<>]/g, '').trim().slice(0, 120);
    if (!reden) return { status: 400, error: 'Schrijf op waarom het niet doorgaat. Uw gasten lezen dit.' };
    const stand = slotStand(zaak.code, v);
    if (body.bevestig !== true) return { status: 409, code: 'BEVESTIG', stand,
      error: 'Hiermee annuleert u ' + stand.kaartjes + ' kaartje(s) en gaat er ' + euro(stand.terugEuro) + ' terug naar uw gasten.' };
    const sleutel = zaak.code + '|' + v.activiteitId + '|' + v.datum + '|' + v.tijd;
    if (bezig.has(sleutel)) return { status: 409, error: 'Dit tijdslot wordt al geannuleerd. Wacht tot dat klaar is.' };
    bezig.add(sleutel);
    try {
      const d = dicht.sluit(zaak, { ...v, reden }, []);
      if (d.error) return d;
      save();
      let gelukt = 0; const mislukt = [];
      for (const b of vanSlot(zaak.code, v)) {
        if (open(b)) {
          const uit = b.deur && !b.customerKey ? vanDeDeur(b, actueel)
            : await ervaring.annuleerItem({ key: b.customerKey || b.customerTier }, 'boeking', b.ref, { zaak: zaak.code, slot: true, actueel })
              .catch(() => ({ error: 'De terugbetaling moet nog worden bevestigd.' }));   // blijft open staan
          if (uit.error) { mislukt.push({ ref: b.ref, reden: uit.error }); continue; }
          gelukt++;
          if (b.customerKey) {
            notify(b.customerKey, { icon: 'ticket', title: 'Uw uitje gaat niet door', scope: 'orders',
              ...(uit.terugbetaald ? { link: '/apps/pay.html' } : {}),
              body: act.name + ' bij ' + zaak.name + ' op ' + v.datum + ' om ' + v.tijd + ' is geannuleerd: ' + reden + '. ' +
                (uit.terugbetaald ? euro(uit.terugbetaald) + ' staat terug op uw RTG-saldo.' : 'U heeft niets betaald.') });
            sseToCustomer(b.customerKey, 'sync', { scope: 'orders' });
          }
        }
        const rit = await ritTerug(b).catch(() => ({ error: 'De transfer kon nog niet worden terugbetaald.' }));
        if (rit && rit.error) mislukt.push({ ref: b.ref, reden: 'Transfer: ' + rit.error });
      }
      await ervaring.annuleerItem({ key: null }, 'wachtlijst', 'slot:' + [zaak.code, v.activiteitId, v.datum, v.tijd].join(':'), { zaak: zaak.code });
      const na = slotStand(zaak.code, v);
      return { ok: true, gelukt, mislukt, open: na.kaartjes, aanBalie: na.aanBalie };
    } finally { bezig.delete(sleutel); }
  }

  function vanDeDeur(b, actueel) {
    if (actueel() !== true) return { error: 'Uw bevoegdheid is veranderd.' };
    if (!b.paid) return { error: 'De betaling aan de deur loopt nog.' };
    Object.assign(b, { status: 'geweigerd', geannuleerdDoor: 'zaak', geldAanBalie: b.price > 0 });
    save();
    return { ok: true };
  }
  return { slotStand, slotAnnuleer };
};
