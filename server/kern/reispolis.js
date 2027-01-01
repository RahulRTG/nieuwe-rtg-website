/* DE REISVERZEKERAAR DENKT MEE TIJDENS DE VERSTORING, en niet pas achteraf.

   WIE BESLIST. De verzekeraar, en daar een mens. RTG rekent uit wat elke andere
   vlucht extra kost en legt dat voor; wat gedekt is, tot welk bedrag en of de
   verzekeraar rechtstreeks betaalt, vult RTG nooit zelf in. Een afwijzing zonder
   reden bestaat niet.

   TWEE KEER TOESTEMMING. Eerst koppelt het lid de polis (de verzekeraar nodigt
   uit, het lid zegt ja). Daarna gaat er per vraag een kleine lijst mee, en die
   ziet het lid vooraf: data, bedragen per soort, wat RTG daarvan niet weet en of
   de vlucht is geschrapt. Daarna ziet de verzekeraar nog welke voorgelegde vlucht
   het lid koos en dat de reis is veranderd of geannuleerd; ook dat staat er
   vooraf bij. Geen namen van hotels of zaken, geen notities, geen adres en geen
   sleutels van RTG. Ontkoppelen kan altijd, ook in het Consent Center, en haalt
   de lijsten weg die onder die polis zijn gestuurd.

   ER BEWEEGT GEEN GELD. "Rechtstreeks betalen" is een toezegging die RTG
   opschrijft en laat zien; betalen is niet aangesloten.

   EEN ANTWOORD HOORT BIJ EEN VERSIE VAN DE ORDER EN BIJ DE BEDRAGEN VAN TOEN.
   Verandert de reis, dan is het antwoord oud, behalve als het lid precies een van
   de voorgelegde vluchten koos (./reispolis-stand). Verandert een bedrag, dan is
   het een nieuwe vraag en vervalt de vorige. Opslag per lid in `reispolis`, zodat
   vergeten alles meeneemt.

   KEUREN EN SCHRIJVEN IS EEN STAP (`inEenStap`), ook met twee servers naast
   elkaar: een antwoord wordt nooit overschreven, er komt geen tweede uitnodiging
   voor dezelfde dagen bij en er gaat niets naar een verzekeraar die net is
   losgekoppeld. */
'use strict';

const { reisnummerVan } = require('./reisoverzicht');
const { maakStand, verdeel, nieuwste, anders, DELEN } = require('./reispolis-stand');
const MAX_VRAGEN = 40;
const isDag = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) && !Number.isNaN(Date.parse(d));

function maakReispolis({ kern, db, bewerkCollectie, crypto, schoon, keyVanCodenaam, notify, notifySupplier }) {
  const eigen = require('./eigencollectie')({ db, domein: 'kern/reispolis', bezit: { reispolis: 'kaart' } });
  const nu = () => new Date().toISOString(), id = p => p + '_' + crypto.randomBytes(8).toString('hex');
  const LEEG = () => ({ polissen: [], vragen: [] });
  const lees = key => eigen.kijk('reispolis')[key] || LEEG();
  /* `werk` keurt eerst en schrijft dan; wie weigert heeft niets veranderd. */
  const inEenStap = (key, werk) => bewerkCollectie('reispolis', k => { const d = k[key] || LEEG(), uit = werk(d); if (!uit.error) k[key] = d; return uit; });
  const alle = () => Object.entries(eigen.kijk('reispolis'));
  /* De handeling ligt dan al vast. Het bericht heeft zijn eigen vastlegging: anders ging
     het verloren als het antwoord een weigering is, of mislukte het antwoord op het
     bericht. Lukt het niet, dan staat het nog steeds in ieders eigen lijst. */
  const meld = async (weg, wie, title, body, scope) => { try { await weg.vast([[wie, Object.assign({ icon: 'polis', title, body }, scope ? { scope } : {})]]); } catch (e) { /* zie hierboven */ } };
  const naam = code => ((db.data.suppliers || []).find(s => s.code === code) || {}).name || 'Uw verzekeraar';
  const polisOp = (key, datum) => lees(key).polissen.find(p => p.status === 'gekoppeld' && p.van <= datum && datum <= p.tot) || null;
  const { lopend, standVan, vraagBeeld, voorReis, koos } = maakStand({ kern, lees, inEenStap, naam, nu, polisOp, reisnummerVan });
  const { lijstVoor, kostenNu } = require('./reispolis-lijst')({ kern });

  /* ---- wat het lid ziet ---- */
  async function mijn(key) {
    const d = lees(key), orders = d.vragen.length ? (await kern.lucht.mijnOrders(key, true)).orders : [];
    return { ok: true, polissen: d.polissen.map(p => ({ id: p.id, verzekeraar: naam(p.code), van: p.van, tot: p.tot, status: p.status })),
      vragen: nieuwste(d.vragen).map(v => vraagBeeld(v, orders.find(o => o.id === v.orderId))) };
  }

  async function koppel(key, b) {
    const wil = b.ja === true ? 'gekoppeld' : 'losgekoppeld';
    const r = await inEenStap(key, d => {
      const p = d.polissen.find(x => x.id === String(b.id || ''));
      if (!p) return { status: 404, error: 'Polis niet gevonden.' };
      if (p.status === wil) return { p, al: true };
      if (wil === 'gekoppeld' && p.status !== 'uitgenodigd') return { status: 409, error: 'Vraag de verzekeraar om een nieuwe uitnodiging.' };
      p.status = wil;
      if (wil === 'gekoppeld') p.gekoppeldAt = nu();
      else for (const v of d.vragen.filter(x => x.polisId === p.id)) Object.assign(v, { stand: 'ingetrokken', opties: [], waarde: null, waardeMist: [], antwoord: null, gekozen: null, controle: null });
      return { p };
    });
    if (r.error) return r;
    if (!r.al) await meld(notifySupplier, r.p.code, 'Reispolis', r.p.codenaam + (wil === 'gekoppeld' ? ' heeft de polis gekoppeld.' : ' heeft de polis losgekoppeld.'));
    return { ok: true, stand: wil };
  }

  async function vraag(sess, b) {
    const o = (await kern.lucht.mijnOrders(sess.key)).orders.find(x => x.id === String(b.orderId || ''));
    if (!o || o.status === 'geannuleerd') return { status: 404, error: 'Order niet gevonden.' };
    const p = polisOp(sess.key, o.vlucht.datum);
    if (!p) return { status: 409, error: 'U heeft geen gekoppelde reisverzekering voor deze reis.' };
    const lijst = await lijstVoor(sess, o);
    if (!lijst.opties.length) return { status: 409, error: 'Er is nu geen andere vlucht om voor te leggen. Bel uw verzekeraar.' };
    /* Wat er weggaat EN naar wie: een akkoord geldt voor de polis op het scherm. */
    const controle = require('node:crypto').createHash('sha256').update(JSON.stringify([p.id, lijst])).digest('hex').slice(0, 24);
    /* Precies dezelfde vraag stellen we niet twee keer; met andere bedragen is het een nieuwe. */
    const zelfde = d => { const v = lopend(d, o.id, o.versie, p.id); return v && v.controle === controle ? v : null; };
    const al = zelfde(lees(sess.key)); if (al) return { ok: true, herhaald: true, vraag: vraagBeeld(al, o) };
    const deelt = 'Uw codenaam, het reisnummer, de reisdata, de bedragen hieronder en waarom u een andere vlucht zoekt. Geen namen van hotels of zaken. ' +
      'Daarna ziet uw verzekeraar ook welke van deze vluchten u kiest en wat die u extra kost, en dat uw reis is veranderd of geannuleerd.';
    if (b.akkoord !== true) return Object.assign({ ok: true, verzekeraar: naam(p.code), deelt, vorige: !!lopend(lees(sess.key), o.id, o.versie, p.id), versie: o.versie, controle }, lijst);
    if (Number(b.versie) !== o.versie) return { status: 409, error: 'Uw reis is intussen veranderd. Bekijk opnieuw wat we sturen.' };
    if (b.controle !== controle) return { status: 409, error: 'De bedragen zijn intussen veranderd, of uw verzekeraar is een andere. Bekijk opnieuw wat we sturen.' };
    const nieuw = Object.assign({ id: id('pv'), code: p.code, polisId: p.id, codenaam: p.codenaam, orderId: o.id, versie: o.versie, controle, van: o.vlucht.datum, stand: 'open', antwoord: null, gekozen: null, at: nu() }, lijst);
    const r = await inEenStap(sess.key, d => {
      const v = zelfde(d); if (v) return { v, herhaald: true };   // een tweede tik tijdens het rekenen
      if (!d.polissen.some(x => x.id === p.id && x.status === 'gekoppeld')) return { status: 409, error: 'Uw reisverzekering is intussen losgekoppeld. Er is niets gestuurd.' };
      const oud = lopend(d, o.id, o.versie, p.id); if (oud) oud.stand = 'vervallen';
      d.vragen = nieuwste([nieuw, ...d.vragen]).slice(0, MAX_VRAGEN);
      return { v: nieuw };
    });
    if (r.error) return r;
    if (!r.herhaald) await meld(notifySupplier, p.code, 'Vraag tijdens een reis', p.codenaam + ' vraagt wat er gedekt is bij een andere vlucht.');
    return Object.assign({ ok: true, vraag: vraagBeeld(r.v, o) }, r.herhaald ? { herhaald: true } : {});
  }

  const { overzicht, nodigUit, antwoord } = require('./reispolis-zaak')({ kern, schoon, keyVanCodenaam, meldLid: (key, title, body) => meld(notify, key, title, body, 'orders'), DELEN, id, nu, isDag, inEenStap, alle, naam, standVan, vraagBeeld, nieuwste, anders, kostenNu });
  const koppelingen = key => lees(key).polissen.filter(p => p.status === 'gekoppeld').map(p => ({ id: p.id, code: p.code, naam: naam(p.code), tot: p.tot }));
  /* Het reisoverzicht hangt voor de route aan dezelfde deur: een domein, een ingang. */
  const reizen = sess => kern.reisoverzicht(sess);
  const magZaak = supplier => db.capsVan(supplier).includes('polis');
  return { reispolis: { magZaak, reizen, mijn, koppel, vraag, voorReis, koos, koppelingen, overzicht, nodigUit, antwoord } };
}
module.exports = { maakReispolis, verdeel };
