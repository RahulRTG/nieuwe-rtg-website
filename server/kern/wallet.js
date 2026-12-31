/* RTG Wallet: een plek voor alles wat een lid bij zich draagt. Pasjes
   (zoals de zorgpas), tickets, sleutels, feestmunten met een saldo en
   klantenkaarten. Systemen leggen er automatisch passen in (via
   walletVoeg, met een bron zodat ze bij intrekken ook weer netjes
   verdwijnen); het lid voegt zelf klantenkaarten, tickets en sleutels
   toe en beheert de eigen portemonnee. Munten zijn een saldo-item per
   zaak: kopen verhoogt, inwisselen verlaagt, en onder nul kan nooit.
   Opslag per lid in de wallet-collectie onder [key]; maakWallet(state) volgt
   het vaste kern-patroon.

   DE FEESTMUNT WERD NIET BETAALD. muntKoop() verhoogde het saldo en gaf een
   `prijs` terug -- en dat was alles: er ging geen boeking langs RTG Pay, er
   werd niets geind, en het scherm toonde een prijs die niemand ooit betaalde.
   Een munt met een saldo die uit het niets ontstaat, is precies wat het
   pay-grootboek een laag hoger verbiedt ("geld ontstaat nooit uit het niets"),
   en hij ontstond hier honderd stuks tegelijk.

   Kopen loopt daarom via pay.huisIn: het geld gaat van de wallet van het lid
   naar de huisrekening (extern:treasury), met autolaad eromheen zoals elk
   ander geld-moment in dit huis. INWISSELEN boekt met opzet niets terug -- het
   geld is bij de aankoop al betaald, en de munt inleveren is besteden, geen
   verkoop. */

const SOORTEN = ['pas', 'ticket', 'sleutel', 'munt', 'klantenkaart'];
const ZELF_SOORTEN = ['ticket', 'sleutel', 'klantenkaart'];
const MAX_ITEMS = 100;
const MUNT_PRIJS = 3.5;

function maakWallet({ db, save, crypto, schoon, pay, codenaamVan }) {
  const nu = () => new Date().toISOString();
  const id = () => 'w' + crypto.randomBytes(5).toString('hex');
  const eigen = require('./eigencollectie')({ db, domein: 'kern/wallet', bezit: { wallet: 'kaart' } });

  function bak(key) {
    const w = eigen.bak('wallet');
    if (!Array.isArray(w[key])) w[key] = [];
    return w[key];
  }
  /* Lezen zonder scheppen (kijk() in ./eigencollectie.js): een lid dat nog
     nooit iets in zijn wallet legde, houdt geen lege rij in de opslag over --
     ook niet als de route hem daarna weigert. */
  function kijk(key) {
    const items = eigen.kijk('wallet')[key];
    return Array.isArray(items) ? items : [];
  }

  /* ---- de systeem-kant: een pas erin leggen of weer weghalen ---- */
  function voeg(key, item) {
    const items = bak(key);
    if (items.length >= MAX_ITEMS) return null;
    const d = { id: id(), soort: SOORTEN.includes(item.soort) ? item.soort : 'pas',
      titel: schoon(item.titel, 80) || 'Pas', code: schoon(item.code, 40) || '',
      bron: schoon(item.bron, 40) || 'systeem', geldigTot: schoon(item.geldigTot, 10) || null,
      saldo: item.saldo != null ? Math.max(0, Math.round(Number(item.saldo))) : null,
      sinds: nu() };
    items.unshift(d);
    save();
    return d;
  }
  function wegBron(key, bron, code) {
    const items = kijk(key);
    const rest = items.filter(x => !(x.bron === bron && (!code || x.code === code)));
    if (rest.length === items.length) return 0;
    eigen.bak('wallet')[key] = rest; save();
    return items.length - rest.length;
  }

  /* ---- de leden-kant ---- */
  function lijst(key, opties) {
    if (opties && opties.overzicht === true) {
      const items = eigen.kijk('wallet')[key];
      if (items !== undefined && !Array.isArray(items)) throw new Error('wallet: ongeldige leesvorm');
      return { status: 200, items: (items || []).slice(0, 4).map(x => ({
        titel: x.titel, soort: x.soort, geldigTot: x.geldigTot
      })) };
    }
    const items = kijk(key);
    const perSoort = {};
    for (const s of SOORTEN) perSoort[s] = items.filter(x => x.soort === s);
    return { status: 200, items, perSoort, soorten: SOORTEN, muntPrijs: MUNT_PRIJS };
  }
  function voegZelf(key, b) {
    const soort = ZELF_SOORTEN.includes(b.soort) ? b.soort : 'klantenkaart';
    const titel = schoon(b.titel, 80), code = schoon(b.code, 40);
    if (!titel) return { status: 400, error: 'Geef het een naam (bijv. de winkel of het event).' };
    if (!code) return { status: 400, error: 'Wat is de kaart- of ticketcode?' };
    if (bak(key).length >= MAX_ITEMS) return { status: 409, error: 'De wallet zit vol; ruim eerst iets op.' };
    const d = voeg(key, { soort, titel, code, bron: 'zelf' });
    return { status: 200, ok: true, item: d };
  }
  function weg(key, itemId) {
    const items = kijk(key);
    const rest = items.filter(x => x.id !== String(itemId || ''));
    if (rest.length === items.length) return { status: 404, error: 'Dit zit niet in uw wallet.' };
    eigen.bak('wallet')[key] = rest;
    save();
    return { status: 200, ok: true };
  }

  /* ---- feestmunten: een saldo per zaak, nooit onder nul ---- */
  async function muntKoop(key, b) {
    const zaak = schoon(b.zaak, 60);
    const aantal = Math.round(Number(b.aantal));
    if (!zaak) return { status: 400, error: 'Bij welke zaak of welk feest horen de munten?' };
    if (!(aantal >= 1 && aantal <= 100)) return { status: 400, error: 'Koop 1 tot 100 munten tegelijk.' };
    const items = kijk(key);   // voeg() bakt zelf; hier alleen opzoeken
    const titel = 'Feestmunten · ' + zaak;
    let m = items.find(x => x.soort === 'munt' && x.titel === titel);
    /* DE VOLLE WALLET WORDT VOOR DE KASSA GECONTROLEERD en niet erna. Zou dat
       omgekeerd staan, dan betaalt het lid en krijgt het daarna te horen dat de
       munten er niet meer bij passen -- geld weg, niets terug. */
    if (!m && items.length >= MAX_ITEMS) return { status: 409, error: 'De wallet zit vol; ruim eerst iets op.' };
    const codenaam = codenaamVan && codenaamVan(key);
    if (!codenaam) return { status: 403, error: 'Voor feestmunten hoort een wallet bij uw account.' };
    const centen = Math.round(aantal * MUNT_PRIJS * 100);
    const betaald = await pay.huisIn({ vanCodenaam: codenaam, centen, oms: titel, idem: schoon(b.idem, 60) || null });
    if (betaald.error) return betaald;
    /* EEN BETALING GEEFT EEN KEER MUNTEN. Komt dezelfde sleutel terug (een
       retry na een crash, een tweede tik), dan antwoordt huisIn met de bewaarde
       boeking en betaalt niet opnieuw -- en hier stonden de munten dan toch
       nog een keer bij: na een SIGKILL en dezelfde tik had het lid tien munten
       voor een betaling van vijf (scripts/lib/voltooi/wallet.js). De munt
       onthoudt daarom welke boekingen hij al verwerkte. Opnieuw opzoeken, want
       een gelijktijdige tik kan de regel intussen hebben gemaakt. */
    m = kijk(key).find(x => x.soort === 'munt' && x.titel === titel);
    const ref = betaald.boeking || null;
    if (m && ref && (m.betalingen || []).includes(ref)) {
      return { status: 200, ok: true, item: m, prijs: centen / 100, betaaldCenten: centen, bijgeladen: betaald.bijgeladen || 0, herhaald: true };
    }
    /* Pas NA de betaling ontstaan de munten. voeg() kan hier niet meer op null
       lopen: de wallet-ruimte is hierboven al gecontroleerd en er is sindsdien
       niets aan deze bak toegevoegd. */
    if (!m) m = voeg(key, { soort: 'munt', titel, code: 'M-' + crypto.randomBytes(2).toString('hex').toUpperCase(), bron: 'munt', saldo: 0 });
    m.saldo += aantal;
    if (ref) m.betalingen = (m.betalingen || []).concat(ref).slice(-50);
    save();
    return { status: 200, ok: true, item: m, prijs: centen / 100, betaaldCenten: centen, bijgeladen: betaald.bijgeladen || 0 };
  }
  function muntWissel(key, b) {
    const items = kijk(key);
    const m = items.find(x => x.id === String(b.id || '') && x.soort === 'munt');
    if (!m) return { status: 404, error: 'Deze munten zitten niet in uw wallet.' };
    const aantal = Math.max(1, Math.round(Number(b.aantal) || 1));
    if (m.saldo < aantal) return { status: 409, error: 'Niet genoeg munten (saldo ' + m.saldo + ').' };
    m.saldo -= aantal;
    save();
    return { status: 200, ok: true, item: m };
  }

  return { walletVoeg: voeg, walletWegBron: wegBron,
    wallet: { lijst, voegZelf, weg, muntKoop, muntWissel } };
}

module.exports = { maakWallet };
