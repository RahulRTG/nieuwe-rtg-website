/* ============================================================================
   DE REST VAN HET MARKETINGTEAM (MARKETING.md par. 1.2 en 6.6a). Vier agents
   lezen alleen en bewaren niets; twee leggen een voorstel op de balie.

   SCHEDULER: wat er gepland staat over alle klokken heen (voorstellen met een
   moment, de PR-klok van De Salon, de site). Plannen gebeurt bij goedkeuren.
   COMMENT & DM: een antwoordconcept per Salon-reactie op een post van de zaak.
   Directe berichten aan de zaak zijn de gastchat; die beantwoordt Support.
   TREND SPOTTER: hashtags die bij meer leden opkwamen, alleen vanaf drie leden.
   AUDIENCE RESEARCHER: het publiek in aantallen; onder vijf klanten geen
   verdeling, omdat een klein getal een mens aanwijst.
   GRAPHIC DESIGNER: eigen foto's en beeld "Uit De Salon" (kern/salonpromo.js),
   altijd met naam; niets gemaakt en niets van buiten.
   LEAD MAGNET: een link waarmee een lid zich zelf aanmeldt voor post. Geen
   download in ruil voor een adres: aanmelden IS de toestemming. */
'use strict';

const crypto = require('crypto');
const { spoedIn } = require('./support');
const { salonPromoFotos } = require('../salonpromo');

const PER_KEER = 20;
const DAG = 86400000;
const VENSTER = 14;
const MIN_LEDEN = 3;
const MIN_KLANTEN = 5;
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

  /* ---------- Scheduler ---------- */
  function planOverzicht(code, nu) {
    const t = nu || Date.now();
    const items = [];
    for (const v of balie.lijst(code).voorstellen || []) {
      if (!v.moment || Date.parse(v.moment) < t - DAG) continue;
      items.push({ wanneer: v.moment, kanaal: v.uitgang, wat: String(v.concept || '').slice(0, 90),
        stand: v.status === 'wacht' ? 'wacht op uw besluit' : (v.uitkomst || v.uitgangReden || v.status), voorstel: v.id });
    }
    for (const c of lees('campagnes', code) || []) {
      if (c.status !== 'gepland') continue;
      items.push({ wanneer: c.publiceerOp, kanaal: 'salon', wat: String(c.titel || c.tekst || '').slice(0, 90), stand: 'de PR-klok plaatst hem' });
    }
    const site = lees('sitePlan', code);
    if (site) items.push({ wanneer: site, kanaal: 'website', wat: 'de site gaat online met wat er dan klaarstaat', stand: 'gepland in de website-maker' });
    items.sort((x, y) => String(x.wanneer).localeCompare(String(y.wanneer)));
    return { ok: true, items,
      grens: 'Een voorstel krijgt een moment bij het goedkeuren. Een Salon-post gaat dan op dat moment naar buiten; de andere uitgangen zetten een concept klaar.' };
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
    let gemaakt = 0, overgeslagen = 0, spoed = 0;
    for (const p of lees('zaakPosts', code) || []) {
      const lijst = Array.isArray(p.comments) ? p.comments : [];
      for (const c of lijst) {
        if (c.zaak) continue;
        const sleutel = reactieSleutel(c);
        if (lijst.some((x) => x.zaak === code && x.antwoordOp === sleutel)) continue;
        const id = p.id + ':' + sleutel;
        if (wacht.has(id) || gemaakt >= PER_KEER) { overgeslagen++; continue; }
        const woorden = spoedIn(c.text);
        const r = balie.voorstel(code, { soort: 'reactie', uitgang: 'salonreacties', agent: 'comment-agent',
          concept: reactieTekst(c, vorm) }, 'comment-agent', { reactie: id, klant: c.who, omschrijving: (woorden.length ? 'Spoed (' + woorden.join(', ') + '): ' : '') + c.text });
        if (r.ok) { gemaakt++; if (woorden.length) spoed++; } else overgeslagen++;
      }
    }
    return { ok: true, gemaakt, overgeslagen, spoed,
      grens: 'Alleen reacties op posts van uw zaak. Het antwoord verschijnt pas na uw goedkeuring, onder de naam van de zaak.' };
  }

  /* ---------- Trend Spotter ---------- */
  function trendLezing(code, nu) {
    const t = nu || Date.now();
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
    const t = nu || Date.now();
    const klanten = lees('klanten', code) || [];
    const uit = { ok: true, klanten: klanten.length, volgers: Number(lees('volgers', code)) || 0,
      aangemeld: (lees('aangemeld', code) || []).length, verdeling: null,
      grens: 'Alleen aantallen. Onder ' + MIN_KLANTEN + ' klanten toont dit geen verdeling, omdat een klein getal een mens aanwijst.' };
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

  /* ---------- Graphic Designer ---------- */
  function beeldKeuze(code) {
    const eigen = (lees('fotos', code) || []).slice(0, 12).map((src) => ({ src, naam: null, bron: 'eigen' }));
    // het eigen RTG-campagnebeeld draagt geen naamsvermelding; Salon-beeld altijd
    const salon = salonPromoFotos(lees('db'), 24).map((f) => (f.naam === 'RTG-campagne'
      ? { src: f.src, naam: null, bron: 'campagne' } : { src: f.src, naam: f.naam, bron: 'salon' }));
    return { ok: true, beelden: eigen.concat(salon),
      grens: 'Uw eigen foto\'s en beeld "Uit De Salon", altijd met naam. RTG maakt geen beeld en haalt niets van buiten.' };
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
    const r = balie.voorstel(code, { soort: uitgang === 'website' ? 'pagina' : 'post', uitgang, agent: 'lead-magnet', concept: tekst }, 'lead-magnet');
    return r.error ? r : { ok: true, voorstel: r.voorstel, link };
  }

  return { planOverzicht, reactieVoorstellen, trendLezing, publiekLezing, beeldKeuze, leadMagneet, hashtagsVan };
};
module.exports.reactieSleutel = reactieSleutel;
