/* De samenwerkingslaag: koppelt content creators en leveranciers met EGn knop.

   Twee bewegingen, allebei uitmondend in EGn samenwerking:
   1. EEN KNOP VOOR DE CREATOR: stel een leverancier een samenwerking voor.
   2. EEN KNOP VOOR DE LEVERANCIER: plaats een oproep voor content creators;
      creators reageren en de leverancier kiest er een.

   Een leverancier kan ook rechtstreeks een creator een voorstel sturen. Elke
   samenwerking heeft een status (voorgesteld -> geaccepteerd/afgewezen) en een
   kort bericht. maakSamenwerking(state) volgt het vaste kern-patroon. */

const CONTENT_SOORTEN = ['reel', 'post', 'story', 'video', 'vlog', 'review', 'unboxing', 'livestream', 'fotoshoot', 'campagne'];

function maakSamenwerking({ db, save, crypto, findSupplier, notifySupplier, sseToSupplier, schoon, facturatie, bijeen, inBundel }) {
  const id = (p) => (p || 'x') + crypto.randomBytes(4).toString('hex');
  const nu = () => new Date().toISOString();
  const scho = schoon || ((v, n) => String(v == null ? '' : v).trim().slice(0, n || 200));
  const getal = (v, max) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : 0; };

  function store() {
    if (!Array.isArray(db.data.samenwerkingen)) db.data.samenwerkingen = [];
    if (!Array.isArray(db.data.creatorOproepen)) db.data.creatorOproepen = [];
    return { samenwerkingen: db.data.samenwerkingen, creatorOproepen: db.data.creatorOproepen };
  }
  function isCreator(s) { return !!s && (db.capsVan(s)).includes('creator'); }
  function creatorInfo(s) {
    const c = s.creator || {};
    const opgegevenVolgers = (c.platforms || []).reduce((n, p) => n + (Number(p.volgers) || 0), 0);
    return { code: s.code, name: s.name, city: s.city || null, niche: c.niche || null,
      bereik: opgegevenVolgers, opgegevenVolgers, bereikBron: 'zelf-opgegeven',
      bereikUitleg: 'Som van opgegeven volgers; geen gemeten of uniek bereik.', platforms: (c.platforms || []).length };
  }
  function supplierInfo(s) {
    const t = Object.assign({}, db.data.supplierTypes[s.type] || {}, { caps: db.capsVan(s) });
    return { code: s.code, name: s.name, city: s.city || null, type: s.type, typeLabel: t.label || s.type, icon: t.icon || 'ticket' };
  }

  // Lijsten om te bladeren (met een limiet; voor grote aantallen komt er later
  // zoeken bij, net als elders in het platform).
  function creators(limit) {
    store();
    return db.data.suppliers.filter(isCreator).slice(0, limit || 100).map(creatorInfo);
  }
  function leveranciers(limit) {
    store();
    return db.data.suppliers.filter(s => !isCreator(s)).slice(0, limit || 100).map(supplierInfo);
  }

  function swPubliek(sw, mijnCode) {
    const van = findSupplier(sw.vanCode), naar = findSupplier(sw.naarCode);
    const ander = sw.vanCode === mijnCode ? naar : van;
    return {
      id: sw.id, status: sw.status, bericht: sw.bericht, soort: sw.soort || null, budget: sw.budget || 0,
      richting: sw.vanCode === mijnCode ? 'uit' : 'in', at: sw.at, uitOproep: !!sw.uitOproep,
      ander: ander ? (isCreator(ander) ? creatorInfo(ander) : supplierInfo(ander)) : { code: '?', name: 'onbekend' }
    };
  }

  // EEN KNOP: een samenwerking voorstellen aan een andere partij.
  function stelVoor(vanS, naarCode, data) {
    store();
    naarCode = String(naarCode || '').toUpperCase();
    const naar = findSupplier(naarCode);
    if (!naar || naar.code === vanS.code) return { error: 'Kies een geldige partij om mee samen te werken.' };
    // Makers mogen samen produceren. Gewone handel tussen twee niet-makers
    // blijft van de handelsketen; deze route wordt geen tweede handelsmotor.
    if (!isCreator(vanS) && !isCreator(naar)) return { error: 'Minstens één partij is een maker.' };
    const dubbel = db.data.samenwerkingen.find(x => x.status === 'voorgesteld' &&
      ((x.vanCode === vanS.code && x.naarCode === naarCode) || (x.vanCode === naarCode && x.naarCode === vanS.code)));
    if (dubbel) return { error: 'Er loopt al een openstaand voorstel met deze partij.' };
    const sw = {
      id: id('sw'), vanCode: vanS.code, naarCode, initiatiefCreator: isCreator(vanS),
      bericht: scho(data.bericht, 400), soort: CONTENT_SOORTEN.includes(data.soort) ? data.soort : null,
      budget: Math.round(getal(data.budget, 1e7)), status: 'voorgesteld', at: nu(), uitOproep: false
    };
    if (db.data.samenwerkingen.length >= 5000) return { error: 'Het samenwerkingsarchief is vol; archiveer gecontroleerd voordat u verdergaat.' };
    db.data.samenwerkingen.unshift(sw);
    save();
    if (notifySupplier) notifySupplier(naarCode, { icon: 'rechterhand', title: 'Nieuw samenwerkingsvoorstel', body: vanS.name + ' wil samenwerken.' });
    if (sseToSupplier) sseToSupplier(naarCode, 'sync', { scope: 'samenwerking' });
    return { ok: true, id: sw.id };
  }

  // Beslissen over een binnenkomend voorstel.
  function beslis(s, swId, actie) {
    store();
    const sw = db.data.samenwerkingen.find(x => x.id === swId);
    if (!sw) return { error: 'Voorstel niet gevonden.' };
    if (sw.naarCode !== s.code) return { error: 'Dit voorstel is niet aan u gericht.' };
    if (!['accepteren', 'afwijzen'].includes(actie)) return { error: 'Kies accepteren of afwijzen.' };
    const doel = actie === 'accepteren' ? 'geaccepteerd' : 'afgewezen';
    if (sw.status === doel) return { ok: true, status: sw.status, herhaald: true };
    if (sw.status !== 'voorgesteld') return { error: 'Dit voorstel is al afgehandeld.' };
    sw.status = actie === 'accepteren' ? 'geaccepteerd' : 'afgewezen';
    sw.beslistOp = nu();
    save();
    if (notifySupplier) notifySupplier(sw.vanCode, { icon: sw.status === 'geaccepteerd' ? 'rechterhand' : 'meldingen', title: 'Samenwerking ' + sw.status, body: s.name + ' heeft gereageerd.' });
    if (sseToSupplier) sseToSupplier(sw.vanCode, 'sync', { scope: 'samenwerking' });
    return { ok: true, status: sw.status };
  }

  // Mijn samenwerkingen (in + uit).
  function mijn(s) {
    store();
    const lijst = db.data.samenwerkingen.filter(x => x.vanCode === s.code || x.naarCode === s.code).map(x => swPubliek(x, s.code));
    return { in: lijst.filter(x => x.richting === 'in'), uit: lijst.filter(x => x.richting === 'uit') };
  }

  const { plaatsOproep, sluitOproep, openOproepen, mijnOproepen, reageer, kies } = require('./samenwerking-oproepen')({
    save, findSupplier, notifySupplier, sseToSupplier, isCreator, creatorInfo, supplierInfo,
    oproepen: () => store().creatorOproepen, samenwerkingen: () => store().samenwerkingen,
    bewaarOproep: op => {
      const oproepen = store().creatorOproepen;
      oproepen.unshift(op);
      if (oproepen.length > 3000) oproepen.length = 3000;
    },
    scho, getal, id, nu, CONTENT_SOORTEN
  });

  const uitvoering = require('./samenwerking-uitvoering')({
    samenwerkingen: () => store().samenwerkingen, save, crypto, findSupplier, facturatie, nu, scho
  });
  const vast = typeof bijeen === 'function' ? require('../lib/duurzaam')({ bijeen, save, inBundel, bron: 'samenwerking' }) : null;
  const duurzaam = werk => vast ? vast.antwoord(werk) : Promise.resolve({ status: 503, error: 'Duurzame opslag is niet beschikbaar.' });
  return {
    ...uitvoering,
    dossierActieVast: async (s, data, opties = {}) => {
      if (data.actie !== 'factureren') return duurzaam(() => uitvoering.dossierActie(s, data));
      const eigenaar = typeof facturatie === 'function' ? facturatie() : facturatie;
      if (!eigenaar?.metCollecties) return { status: 503, error: 'De factuurcommit is niet beschikbaar.' };
      return eigenaar.metCollecties({ samenwerkingen: 'lijst' }, opties, (w, motor) => {
        const vind = code => w.suppliers.find(x => x.code === code);
        const huidig = vind(s.code); if (!huidig) return { status: 404, error: 'Zaak niet gevonden.' };
        return require('./samenwerking-uitvoering')({ samenwerkingen: () => w.samenwerkingen,
          save() {}, crypto, findSupplier: vind, facturatie: () => motor, nu, scho }).dossierActie(huidig, data);
      });
    },
    kiesVast: (s, oproep, maker) => duurzaam(() => kies(s, oproep, maker)),
    CONTENT_SOORTEN, isCreator, creators, leveranciers,
    stelVoor, beslis, mijn,
    plaatsOproep, sluitOproep, openOproepen, mijnOproepen, reageer, kies
  };
}

module.exports = { maakSamenwerking };
