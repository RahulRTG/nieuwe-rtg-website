#!/usr/bin/env node
/* DE DEMOZAAK VOOR HET MARKETINGTEAM (MARKETING.md par. 7).

   Wie het marketingscherm in de demostand opent, ziet bij elke afdeling
   "nog niets": een lege balie, een leeg merkdossier, geen klantvraag. Dit
   script vult EEN demozaak -- Sal de Mar (KIKUNOI) -- zodat elke afdeling iets
   te laten zien heeft.

   HOE. Uitsluitend via de gewone voordeur: dezelfde API-routes als de app, met
   de demo-inlog en de demopincode van de manager. Niets schrijft rechtstreeks
   in de opslag, dus elke stap gaat door dezelfde controles, hetzelfde journaal
   en dezelfde huisregels als wanneer een mens hem zet. Wat een route weigert,
   meldt dit script met de reden en dan gaat het door.

   WAT HET NIET DOET. Het verzint geen geschiedenis. Een factuur wordt vandaag
   gemaakt en is dus nog niet vervallen; de Invoice Chaser zegt daarom eerlijk
   dat er niets na te bellen is. Het keurt ook niets goed: alles wat de agents
   maken blijft op de balie wachten, zodat u zelf het besluit neemt.

   ALLEEN LOKAAL EN ALLEEN IN DE DEMOSTAND. Een adres buiten deze machine wordt
   geweigerd, en zonder demostand faalt al de demo-inlog (403).

   Draai: start de server met RTG_MAGNAAT_TEST=1 (npm start), daarna
          node scripts/demo-marketing.js [http://localhost:3000] */
'use strict';

const BASE = String(process.argv[2] || 'http://localhost:3000').replace(/\/+$/, '');
const ZAAK = 'KIKUNOI';

function lokaal(adres) {
  try {
    const h = new URL(adres).hostname;
    return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';
  } catch (e) { return false; }
}

async function api(pad, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + pad, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  let data = {};
  try { data = await r.json(); } catch (e) { data = {}; }
  return { status: r.status, body: data };
}

const verslag = [];
function noteer(stap, r, goed) {
  const ok = r.status === 200 && (!goed || goed(r.body));
  verslag.push((ok ? 'gedaan   ' : 'overgeslagen ') + stap + (ok ? '' : ' -- ' + (r.body.error || ('status ' + r.status))));
  return ok;
}

async function main() {
  if (!lokaal(BASE)) throw new Error('Alleen tegen een server op deze machine (localhost); kreeg ' + BASE);

  /* De demo-inlog bestaat alleen in de demostand: dit is meteen de poort. */
  const lid = await api('/api/login', { tier: 'rtg', pasApp: 'rtg' });
  const zakelijk = await api('/api/login', { tier: 'business' });
  if (lid.status !== 200 || !lid.body.token) {
    throw new Error('Geen demo-inlog (' + lid.status + '). Start de server in Magnaat Test (RTG_MAGNAAT_TEST=1).');
  }

  const rooster = (await api('/api/supplier/roster', { code: ZAAK })).body;
  const man = (rooster.staff || []).find((x) => x.role === 'manager');
  if (!man) throw new Error('Demozaak ' + ZAAK + ' heeft geen manager in het rooster.');
  const m = (await api('/api/supplier/login', { code: ZAAK, staffId: man.id, pin: '1234' })).body.token;
  if (!m) throw new Error('De manager van ' + ZAAK + ' kon niet inloggen met de demopincode.');

  /* 1. Het merkdossier: de stem waar elke agent naar schrijft. */
  /* Staat er al een dossier, dan is de demozaak al gevuld (of in gebruik):
     dan niets dubbel op de balie leggen. */
  const versie = Number((await api('/api/supplier/marketing/dossier', {}, m)).body.versie) || 0;
  if (versie > 0) {
    console.log('De demozaak ' + ZAAK + ' heeft al een merkdossier (versie ' + versie + '): er is niets bijgezet.');
    return;
  }
  noteer('merkdossier vastgelegd', await api('/api/supplier/marketing/dossier/zet', {
    versie: 0,
    voice: { aanspreekvorm: 'u', welWoorden: ['zee', 'seizoen', 'aan tafel'], nietWoorden: ['goedkoop', 'mega'] },
    publiek: 'Gasten die rustig willen eten aan het water, vaak met familie of vrienden.',
    aanbod: 'Vis van de dag, een seizoenskaart en een tafel bij zonsondergang.',
    regels: ['Noem nooit een prijs zonder de kaart erbij.'],
    uitgangen: ['salon', 'rtmail', 'website', 'extern']
  }, m));

  /* 2. Wat klanten zelf doen: aanmelden voor post, een vraag stellen, reageren. */
  noteer('demolid meldt zich aan voor post van de zaak',
    await api('/api/member/zaakpost/zet', { zaak: ZAAK, aan: true }, lid.body.token));
  noteer('gast stelt een vraag in de gastchat', await api('/api/partner/chat/send', {
    supplierCode: ZAAK, dept: 'Team',
    text: 'Wij komen zaterdag met zes personen. Mijn dochter is allergisch voor schaaldieren; kan de keuken daar rekening mee houden?'
  }, lid.body.token));
  const post = await api('/api/supplier/salon/post', { text: 'De winterkaart staat klaar: vis van de dag, en elke vrijdag een tafel bij zonsondergang.' }, m);
  noteer('de zaak plaatst een bericht op De Salon', post, (b) => !!b.postId);
  if (zakelijk.body.token && post.body.postId) {
    noteer('een zakelijk lid reageert op dat bericht', await api('/api/salon/reageer',
      { id: post.body.postId, tekst: 'Mooi! Kunnen we daar in februari met twaalf personen terecht?' }, zakelijk.body.token));
  }

  /* 3. Een open factuur, vandaag gemaakt (dus nog niet vervallen). */
  noteer('open factuur gemaakt', await api('/api/supplier/facturen/maak', {
    soort: 'dienst', koperNaam: 'Demogezelschap', omschrijving: 'Diner voor zes, aanbetaling', aantal: 1, bedrag: 180
  }, m));

  /* Een site op het RTG-web, via de website-maker, zodat de Page Updater en de
     SEO Writer iets hebben. Alleen als de zaak er nog geen heeft. */
  if ((await api('/api/supplier/marketing/vindbaarheid', {}, m)).body.site == null) {
    const gen = await api('/api/supplier/site/genereer', {}, m);
    if (noteer('website-maker maakt een site', gen, (b) => b.design && b.design.id)) {
      noteer('site staat op het RTG-web', await api('/api/supplier/site/publiceer', { id: gen.body.design.id, adres: 'sal-de-mar-demo' }, m));
    }
  }

  /* 4. De agents aan het werk. Alles komt op de balie en wacht op u. */
  noteer('Post Writer schrijft een Salon-bericht', await api('/api/supplier/marketing/agent', {
    agent: 'post', uitgang: 'salon', onderwerp: 'Vrijdag aan het water',
    kern: 'Elke vrijdag dekken wij een lange tafel bij zonsondergang, met vis van de dag.', oproep: 'Reserveer via de app.'
  }, m));
  noteer('Email Writer schrijft een mail', await api('/api/supplier/marketing/agent', {
    agent: 'mail', uitgang: 'rtmail', onderwerp: 'De winterkaart staat klaar',
    kern: 'Vanaf deze week serveren wij de winterkaart, met vis van de dag en soepen uit eigen keuken.'
  }, m));
  noteer('Page Updater stelt een paginatekst voor', await api('/api/supplier/marketing/agent', {
    agent: 'pagina', uitgang: 'website', onderwerp: 'Winter aan zee',
    kern: 'Een seizoenskaart met wat de zee vandaag brengt.'
  }, m));
  noteer('Support beantwoordt de gastvraag', await api('/api/supplier/marketing/support/antwoorden', {}, m));
  noteer('Comment & DM beantwoordt de reactie', await api('/api/supplier/marketing/salon/reacties', {}, m));
  noteer('Invoice Chaser kijkt naar vervallen facturen', await api('/api/supplier/marketing/finance/herinneringen', {}, m));
  noteer('Lead Magnet zet een aanmeldtekst klaar', await api('/api/supplier/marketing/leadmagnet', {}, m));
  noteer('Nurture-draaiboek voor aangemelde klanten', await api('/api/supplier/marketing/draaiboek/start', {
    draaiboek: 'nurture', onderwerp: 'Welkom aan tafel', kern: 'Fijn dat u post van ons wilt. Dit is wat er deze maand op de kaart staat.'
  }, m));
  noteer('SEO Writer stelt een beschrijving voor', await api('/api/supplier/marketing/vindbaarheid/voorstel', {}, m));

  const balie = (await api('/api/supplier/marketing/balie', {}, m)).body;
  const wacht = (balie.voorstellen || []).filter((v) => v.status === 'wacht').length;
  console.log('Demozaak ' + ZAAK + ' (Sal de Mar) op ' + BASE + '\n');
  for (const r of verslag) console.log('  ' + r);
  console.log('\nOp de balie wachten nu ' + wacht + ' voorstellen op een besluit.');
  console.log('Open de zaak-app, log in als manager (pincode 1234) en kies Meer > Marketing.');
}

main().catch((e) => { console.error('demo-marketing: ' + e.message); process.exit(1); });
