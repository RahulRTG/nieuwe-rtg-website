/* De onafhankelijke statusassen en klanttijdlijn van RTG Eten. */
'use strict';

const OPEN_KANALEN = ['bezorging', 'afhaal'];
const REGEL_STAND = ['besteld', 'gestart', 'bereid', 'klaar', 'uitgegeven'];
const bedrag = v => Math.round(Math.max(0, Number(v) || 0));
const tijd = v => v ? String(v).slice(11, 16) : null;
const laatste = (lijst, veld) => lijst.map(x => x && x[veld]).filter(Boolean).sort().pop() || null;

function totalen(rek) {
  // dezelfde som als kern/horeca.js: een gecorrigeerde regel telt nul, en wat terugging is niet meer betaald
  const bruto = (rek.regels || []).reduce((n, r) => r.gecorrigeerd ? n : n + bedrag(r.centen) * Math.max(1, Number(r.aantal) || 1), 0);
  let korting = 0;
  for (const k of (rek.kortingen || [])) korting += k.procent ? Math.round(bruto * Number(k.procent) / 100) : bedrag(k.centen);
  korting = Math.min(bruto, korting);
  const fooi = bedrag(rek.fooiCenten);
  const betaald = (rek.betalingen || []).reduce((n, b) => n + bedrag(b.centen), 0)
    - (rek.terugbetalingen || []).reduce((n, x) => n + (x.stand === 'uitgevoerd' ? bedrag(x.centen) : 0), 0);
  return { bruto, korting, fooi, totaal:bruto - korting + fooi, betaald,
    openstaand:bruto - korting + fooi - betaald, valuta:'EUR' };
}

function productieVan(regels) {
  const werk = regels.filter(r => !r.bezorgkosten);
  if (!werk.length) return 'wacht';
  if (werk.every(r => r.stand === 'uitgegeven')) return 'overgedragen';
  if (werk.every(r => r.stand === 'klaar' || r.stand === 'uitgegeven')) return 'klaar';
  if (werk.some(r => r.stand === 'klaar')) return 'bijna-klaar';
  if (werk.some(r => ['gestart','bereid'].includes(r.stand))) return 'in-bereiding';
  return 'wacht';
}

function acceptatieVan(rek, regels) {
  if (rek.status === 'oninbaar' || rek.status === 'geannuleerd' || rek.stopt) return 'geweigerd';
  if (rek.status === 'wacht-akkoord') return 'wacht-akkoord';
  if (regels.some(r => r.bevestiging === 'wacht')) return 'controle';
  if (rek.geaccepteerdAt || regels.some(r => ['gestart','bereid','klaar','uitgegeven'].includes(r.stand))) return 'geaccepteerd';
  return 'ontvangen';
}

function betalingVan(rek, t) {
  const terug = (rek.terugbetalingen || []).length > 0;
  if (rek.status === 'geannuleerd' || rek.stopt) return !(rek.betalingen || []).length ? 'vervallen' : terug && t.betaald <= 0 ? 'terugbetaald' : 'terugbetaling-loopt';
  if (rek.status === 'terugbetaald' || rek.betaalStatus === 'terugbetaald') return 'terugbetaald';
  if (t.openstaand <= 0 || rek.betaalStatus === 'bevestigd') return 'betaald';
  if (rek.betaalSlot || ['wacht','processing','in-behandeling'].includes(rek.betaalStatus)) return 'in-behandeling';
  return 'openstaand';
}

function fulfillmentVan(rek, productie) {
  const expliciet = rek.fulfillment && rek.fulfillment.status;
  if (expliciet) return expliciet;
  const bron = rek.kanaal === 'bezorging' ? rek.bezorg : rek.afhaal;
  const stand = bron && bron.stand;
  if (['geleverd','bezorgd'].includes(stand)) return 'geleverd';
  if (stand === 'onderweg') return 'onderweg';
  if (['overgedragen','opgehaald','uitgegeven'].includes(stand)) return rek.kanaal === 'afhaal' ? 'opgehaald' : 'overgedragen';
  if (productie === 'klaar' || productie === 'overgedragen') return 'klaar-voor-overdracht';
  return rek.kanaal === 'bezorging' ? 'bezorging-gepland' : 'afhaal-gepland';
}

function incidentVan(rek, regels) {
  if (rek.incident && !rek.incident.opgelostAt) return 'open';
  if (regels.some(r => r.bevestiging === 'wacht')) return 'persoonlijke-controle';
  if (regels.some(r => Array.isArray(r.correcties) && r.correcties.length)) return 'gecorrigeerd';
  return 'geen';
}

function hoofdfase(assen) {
  if (assen.acceptatie === 'geweigerd') return 'geannuleerd';
  if (assen.acceptatie === 'wacht-akkoord') return 'wacht-akkoord';
  if (assen.fulfillment === 'geleverd' || assen.fulfillment === 'opgehaald') return 'geleverd';
  if (['onderweg','niet-thuis','retour'].includes(assen.fulfillment)) return assen.fulfillment;
  if (['overgedragen','klaar-voor-overdracht'].includes(assen.fulfillment)) return 'klaar';
  if (assen.productie === 'klaar' || assen.productie === 'bijna-klaar') return 'bijna-klaar';
  if (assen.productie === 'in-bereiding') return 'keuken';
  if (assen.acceptatie === 'geaccepteerd') return 'bevestigd';
  return 'ontvangen';
}

const FASE_TEKST = {
  'wacht-akkoord':['Wacht op akkoord','Je bedrijf beslist eerst. De zaak weet nog van niets.'],
  ontvangen:['Ontvangen','De bestelling staat veilig bij de zaak.'],
  bevestigd:['Bevestigd','De zaak heeft de bestelling aangenomen.'],
  keuken:['In de keuken','De gerechten worden bereid en op elkaar afgestemd.'],
  'bijna-klaar':['Bijna klaar','De laatste onderdelen worden gecontroleerd en verpakt.'],
  klaar:['Klaar','De bestelling wacht op een zorgvuldige overdracht.'],
  onderweg:['Onderweg','De bezorger is met de bestelling onderweg.'],
  geleverd:['Geleverd','De bestelling is afgerond. Eet smakelijk.'],
  'niet-thuis':['Niet afgeleverd','Er deed niemand open. De zaak beslist of de bestelling opnieuw komt.'],
  retour:['Terug bij de zaak','De bestelling wordt niet meer bezorgd.'],
  geannuleerd:['Niet doorgegaan','Deze bestelling is gestopt. Bekijk het logboek voor de reden.']
};

function tijdlijnVan(rek, assen, fase) {
  const regels = (rek.regels || []).filter(r => !r.bezorgkosten);
  const klaarAt = laatste(regels, 'klaarAt'), uitAt = laatste(regels, 'uitAt');
  const gebeurtenissen = [
    { id:'ontvangen', label:'Ontvangen', at:rek.geopendAt || rek.at, klaar:regels.length > 0 },
    { id:'bevestigd', label:'Bevestigd', at:rek.geaccepteerdAt || (assen.acceptatie === 'geaccepteerd' ? laatste(regels, 'at') : null), klaar:assen.acceptatie === 'geaccepteerd' },
    { id:'keuken', label:'Keuken', at:laatste(regels, 'startAt'), klaar:['in-bereiding','bijna-klaar','klaar','overgedragen'].includes(assen.productie) },
    { id:'bijna-klaar', label:'Bijna klaar', at:klaarAt, klaar:['bijna-klaar','klaar','overgedragen'].includes(assen.productie) },
    { id:'klaar', label:'Klaar', at:klaarAt, klaar:['klaar','overgedragen'].includes(assen.productie) },
    { id:'onderweg', label:rek.kanaal === 'afhaal' ? 'Afgehaald' : 'Onderweg', at:(rek.fulfillment && rek.fulfillment.onderwegAt) || (assen.fulfillment === 'opgehaald' ? uitAt : null), klaar:['onderweg','geleverd','opgehaald'].includes(assen.fulfillment) },
    { id:'geleverd', label:rek.kanaal === 'afhaal' ? 'Afgerond' : 'Geleverd', at:(rek.fulfillment && rek.fulfillment.geleverdAt) || (assen.fulfillment === 'opgehaald' ? uitAt : null), klaar:['geleverd','opgehaald'].includes(assen.fulfillment) }
  ];
  return gebeurtenissen.map(g => Object.assign(g, { actief:g.id === fase, om:tijd(g.at) }));
}

function resterendeMinuten(h, regels, menu) {
  const kaart = new Map((menu || []).map(m => [String(m.id), m]));
  let totaal = 0;
  for (const r of regels) {
    if (r.bezorgkosten || r.stand === 'klaar' || r.stand === 'uitgegeven') continue;
    const m = kaart.get(String(r.itemId || ''));
    const basis = Number(r.prepMin || (m && m.prepMin)) || (r.station === 'bar' ? 3 : 12);
    totaal += (r.stand === 'gestart' || r.stand === 'bereid' ? Math.ceil(basis / 2) : basis) * Math.max(1, Number(r.aantal) || 1);
  }
  return Math.max(0, Math.ceil(totaal / Math.max(1, Number((h.instel || {}).kokken) || 3)));
}

/* Wat van een teruggaverecht nog niet terugging en ook niet onderweg is. */
const openTerug = (rek, c) => Math.max(0, c.teruggave.centen - (rek.terugbetalingen || []).reduce((n, t) =>
  t.correctieId === c.id && ['uitgevoerd','bij-provider','controle'].includes(t.stand) ? n + bedrag(t.centen) : n, 0));

/* De klacht en de correcties zoals gast en zaak ze allebei zien. Wie van de zaak
   iets deed staat er niet bij: dat is niets voor de gast (HORECA.md). */
function herstelVan(rek) {
  const i = rek.incident;
  return { klacht:i ? { tekst:i.tekst || null, at:i.at, opgelostAt:i.opgelostAt || null,
    uitkomst:i.uitkomst || null, antwoord:i.antwoord || null } : null,
  correcties:(rek.correcties || []).filter(c => !c.heleBestelling).map(c => ({ id:c.id, regelId:c.regelId, naam:c.naam, reden:c.reden, centen:c.centen,
    terugCenten:c.teruggave ? c.teruggave.centen : 0, openCenten:c.teruggave ? openTerug(rek, c) : 0,
    uitgevoerd:!!(c.teruggave && c.teruggave.uitgevoerd) })),
  betalingen:(rek.betalingen || []).map(x => ({ id:x.id, wijze:x.wijze, centen:x.centen,
    over:x.centen - (rek.terugbetalingen || []).reduce((n, t) => t.betalingId === x.id && ['uitgevoerd','bij-provider','controle'].includes(t.stand) ? n + bedrag(t.centen) : n, 0) })) };
}

module.exports = { openTerug, herstelVan, OPEN_KANALEN, REGEL_STAND, totalen, productieVan, acceptatieVan,
  betalingVan, fulfillmentVan, incidentVan, hoofdfase, FASE_TEKST, tijdlijnVan, resterendeMinuten };
