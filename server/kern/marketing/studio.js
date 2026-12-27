/* ============================================================================
   DE REST VAN HET MARKETINGTEAM (MARKETING.md par. 1.2 en 6.6a). Drie agents
   lezen alleen en bewaren niets; twee leggen een voorstel op de balie.

   SCHEDULER: wat er gepland staat over alle klokken heen (voorstellen die nog op
   een besluit wachten, de PR-klok van De Salon, de site). Plannen gebeurt bij
   goedkeuren en alleen voor De Salon.
   COMMENT & DM: een antwoordconcept per Salon-reactie op een post van de zaak.
   Directe berichten aan de zaak zijn de gastchat; die beantwoordt Support.
   TREND SPOTTER: hashtags die bij meer leden opkwamen, alleen vanaf drie leden.
   AUDIENCE RESEARCHER: het publiek in aantallen; onder vijf klanten geen
   verdeling, omdat een klein getal een mens aanwijst.
   (De GRAPHIC DESIGNER, het beeld bij een Salon-post, staat in ./beeld.js.)
   LEAD MAGNET: een link waarmee een lid zich zelf aanmeldt voor post. Geen
   download in ruil voor een adres: aanmelden IS de toestemming. */
'use strict';
const crypto = require('crypto');
const { nu: klokNu } = require('../../lib/klok');
const { spoedIn } = require('./support');
const { PLANBAAR } = require('./uitgangregels');
const telling = require('./telling');
const { WEG } = require('./vorm');

const DAG = 86400000;
const VENSTER = 14;
const MIN_LEDEN = 3;
const klein = require('../kleinaantal');
const MIN_KLANTEN = klein.MIN;
const TAG = /#([\p{L}\p{N}_]{2,40})/gu;

function hashtagsVan(tekst) {
  const uit = new Set();
  for (const m of String(tekst || '').matchAll(TAG)) uit.add(m[1].toLowerCase());
  return uit;
}

/* Een oude Salon-reactie (/api/comment) heeft geen id; dan wijst een vingerafdruk
   van naam en tekst haar aan. Zo vindt het antwoord bij goedkeuren dezelfde reactie. */
function reactieSleutel(c) {
  if (c && c.id != null) return String(c.id);
  return 'h' + crypto.createHash('sha256').update(String((c && c.who) || '') + '|' + String((c && c.text) || '')).digest('hex').slice(0, 12);
}

module.exports = ({ dossier, balie, bron }) => {
  const b = bron || {};
  const lees = (naam, ...args) => (typeof b[naam] === 'function' ? b[naam](...args) : null);
  const vormVan = (code) => { const d = dossier.huidig(code); return d && d.voice ? d.voice.aanspreekvorm : 'u'; };

  /* ---------- Scheduler ----------
     Elke geplande post een keer. Wat goedgekeurd is, staat op de PR-klok en komt van
     daar (`campagnes`), met het voorstel erbij als het van de balie kwam; van de balie
     zelf komt alleen wat nog op een besluit wacht en al een moment draagt. */
  function planOverzicht(code) {
    const items = [];
    for (const v of balie.lijst(code).voorstellen || []) {
      if (v.status !== 'wacht' || !v.moment || !PLANBAAR.includes(v.uitgang)) continue;
      items.push({ wanneer: v.moment, kanaal: v.uitgang, wat: String(v.concept || '').slice(0, 90), stand: 'wacht op uw besluit', voorstel: v.id });
    }
    for (const c of lees('campagnes', code) || []) {
      if (!['gepland', 'tegengehouden'].includes(c.status)) continue;
      items.push({ wanneer: c.publiceerOp, kanaal: 'salon', wat: String(c.titel || c.tekst || '').slice(0, 90), voorstel: c.balie || null,
        stand: c.status === 'gepland' ? 'gaat op dat moment naar De Salon' : 'niet geplaatst: ' + c.reden });
    }
    const site = lees('sitePlan', code);
    if (site) items.push({ wanneer: site, kanaal: 'website', wat: 'de site gaat online met wat er dan klaarstaat', stand: 'gepland in de website-maker' });
    items.sort((x, y) => String(x.wanneer).localeCompare(String(y.wanneer)));
    for (const x of items) x.tijd = lees('moment', code, x.wanneer) || x.wanneer;
    return { ok: true, items,
      grens: 'Een moment kiest u bij het goedkeuren, en dat kan alleen voor De Salon. Zolang een post niet geplaatst is, kunt u hem terugnemen op de balie.' };
  }

  /* ---------- Comment & DM Agent ---------- */
  function reactieTekst(c, vorm) {
    const u = vorm !== 'je';
    return (u ? 'Dank voor uw reactie' : 'Dank voor je reactie') + (c.who ? ', ' + c.who : '') + '. ' +
      (u ? 'Wij lezen alles en komen er graag op terug.' : 'We lezen alles en komen er graag op terug.');
  }
  function reactieVoorstellen(code) {
    const wacht = new Set((balie.lijst(code).voorstellen || []).filter((v) => v.reactie && v.status === 'wacht').map((v) => v.reactie.id));
    const vorm = vormVan(code);
    const t = telling();
    let spoed = 0;
    for (const p of lees('zaakPosts', code) || []) {
      const lijst = Array.isArray(p.comments) ? p.comments : [];
      for (const c of lijst) {
        if (c.zaak || c.who === WEG) continue; // wie wegging, krijgt geen antwoord meer
        const sleutel = reactieSleutel(c);
        if (lijst.some((x) => x.zaak === code && x.antwoordOp === sleutel)) continue;
        const id = p.id + ':' + sleutel;
        const woorden = spoedIn(c.text);
        if (t.leg(wacht.has(id) ? 'er al een antwoord op de balie wacht' : null, () => balie.voorstel(code, { soort: 'reactie', uitgang: 'salonreacties',
          agent: 'comment-agent', concept: reactieTekst(c, vorm) }, 'comment-agent', { reactie: id, klant: c.who,
          omschrijving: (woorden.length ? 'Spoed (' + woorden.join(', ') + '): ' : '') + c.text })) && woorden.length) spoed++;
      }
    }
    return { ok: true, ...t.uit(), spoed,
      grens: 'Alleen reacties op posts van uw zaak. Het antwoord verschijnt pas na uw goedkeuring, onder de naam van de zaak.' };
  }

  /* ---------- Trend Spotter ---------- */
  function trendLezing(code, nu) {
    const t = nu || klokNu();
    const nuW = new Map(), vorig = new Map();
    for (const p of lees('allePosts') || []) {
      const at = Date.parse(p.at);
      if (!Number.isFinite(at) || at > t || at < t - 2 * VENSTER * DAG) continue;
      const doel = at >= t - VENSTER * DAG ? nuW : vorig;
      const wie = p.authorKey || p.partnerCode || p.author || '';
      for (const tag of hashtagsVan(p.text)) {
        if (!doel.has(tag)) doel.set(tag, new Set());
        doel.get(tag).add(wie);
      }
    }
    const trends = [...nuW.entries()].filter(([, s]) => s.size >= MIN_LEDEN)
      .map(([tag, s]) => ({ tag: '#' + tag, leden: s.size, vorige: vorig.has(tag) ? vorig.get(tag).size : 0 }))
      .filter((x) => x.leden > x.vorige)
      .sort((x, y) => (y.leden - y.vorige) - (x.leden - x.vorige) || x.tag.localeCompare(y.tag)).slice(0, 8);
    return { ok: true, venster: VENSTER, trends,
      grens: 'Alleen hashtags die ' + MIN_LEDEN + ' of meer verschillende leden gebruikten, als aantal leden. Geen namen en geen posts.' };
  }

  /* ---------- Audience Researcher ---------- */
  function publiekLezing(code, nu) {
    const t = nu || klokNu();
    const klanten = lees('klanten', code) || [];
    const uit = { ok: true, klanten: klanten.length, volgers: Number(lees('volgers', code)) || 0,
      aangemeld: klein.getal((lees('aangemeld', code) || []).length), verdeling: null,
      aangemeldTekst: klein.woorden((lees('aangemeld', code) || []).length, 'aangemeld voor post') + ' (stand van gisteren)',
      grens: 'Alleen aantallen. Onder ' + MIN_KLANTEN + ' klanten toont dit geen verdeling en geen aantal aanmeldingen, omdat een klein getal een mens aanwijst.' };
    if (klanten.length < MIN_KLANTEN) return uit;
    const recent = (k) => Number.isFinite(Date.parse(k.laatste)) && Date.parse(k.laatste) >= t - 90 * DAG;
    uit.verdeling = {
      eenmalig: klanten.filter((k) => (k.aantal || 0) <= 1).length,
      terugkerend: klanten.filter((k) => (k.aantal || 0) >= 2 && (k.aantal || 0) < 5).length,
      vast: klanten.filter((k) => (k.aantal || 0) >= 5).length,
      actief90: klanten.filter(recent).length
    };
    return uit;
  }

  /* ---------- Lead Magnet ---------- */
  function leadMagneet(code) {
    const d = dossier.huidig(code);
    if (!d) return { error: 'Leg eerst het merkdossier vast: elk voorstel wordt daarop gebouwd.', status: 409 };
    const uitgang = d.uitgangen.includes('website') ? 'website' : (d.uitgangen.includes('salon') ? 'salon' : null);
    if (!uitgang) return { error: 'Zet De Salon of de website aan in het merkdossier; daar komt de aanmeldlink.', status: 400 };
    const u = vormVan(code) !== 'je';
    const naam = lees('naam', code) || 'onze zaak';
    const link = '/apps/mijnmall.html?postvan=' + encodeURIComponent(code);
    const tekst = (uitgang === 'website' ? '# Post van ' + naam + '\n' : '') +
      (u ? 'Wilt u horen wat er bij ' + naam + ' nieuw is? Meld u aan voor onze post. U kunt zich altijd weer afmelden.'
        : 'Wil je horen wat er bij ' + naam + ' nieuw is? Meld je aan voor onze post. Je kunt je altijd weer afmelden.') +
      '\nAanmelden: ' + link;
    const r = balie.voorstel(code, { soort: uitgang === 'website' ? 'pagina' : 'post', uitgang, agent: 'lead-magnet', concept: tekst }, 'lead-magnet', { werkwijze: 'opzet' });
    return r.error ? r : { ok: true, voorstel: r.voorstel, link };
  }

  return { planOverzicht, reactieVoorstellen, trendLezing, publiekLezing, leadMagneet, hashtagsVan };
};
module.exports.reactieSleutel = reactieSleutel;
