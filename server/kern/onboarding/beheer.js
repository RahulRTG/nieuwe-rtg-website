/* Onboarding (deelmodule): het beheer: de publieke configuratie, velden
   normaliseren en zetten, de AI-aanpassing in gewone taal (met ingebouwde
   terugval) en de lijst van ondertekenaars. Krijgt de gedeelde context een
   keer bij het opstarten vanuit kern/onboarding.js. */
const { bevoegdheidswacht } = require('../../ai-context');
module.exports = (ctx) => {
  const { db, save, crypto, accounts, anthropic, schoon,
    ALLE_WIE, PAS_WIE, VELD_TYPES, DEFAULT_CONTRACT,
    nu, standaardVelden, standaardMoment, standaardScope, store, scopeVan, profielVan, profielId, scopeLezen } = ctx;
  /* Het moment ('nu' of 'later') reist overal mee. Dat is geen sierlijkheid: een
     voorstel dat het veld niet kent, zou elk veld weer op 'nu' zetten en dan
     staat de hele intake stilletjes terug in de poort na het inloggen. */
  function publiekeConfig(sc) {
    return { velden: sc.velden.map(v => ({ id: v.id, label: v.label, type: v.type, voorWie: [...(v.voorWie || [])], moment: v.moment || 'nu' })),
      contract: { versie: sc.contract.versie, titel: sc.contract.titel, tekst: sc.contract.tekst, bijgewerkt: sc.contract.bijgewerkt } };
  }
  function config(scope) { return publiekeConfig(scopeLezen(scope)); }

  /* Een voorgestelde config valideren/normaliseren voordat we hem toepassen.
     `huidig` is de scope zoals hij nu is: daaruit komt het moment terug als het
     voorstel er geen noemt. */
  function normaliseerVelden(lijst, huidig) {
    const nuMoment = new Map(((huidig && huidig.velden) || []).map(v => [v.id, v.moment]));
    const uit = [];
    const gezien = new Set();
    for (const v of (Array.isArray(lijst) ? lijst : []).slice(0, 40)) {
      if (!v || typeof v !== 'object') continue;
      let id = schoon(String(v.id || v.label || ''), 40).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
      if (!id || gezien.has(id)) continue;
      gezien.add(id);
      const type = VELD_TYPES.includes(v.type) ? v.type : 'text';
      let voorWie = Array.isArray(v.voorWie) ? v.voorWie.filter(w => ALLE_WIE.includes(w)) : [...ALLE_WIE];
      if (!voorWie.length) voorWie = [...ALLE_WIE];
      /* Behoud een bestaand of standaardmoment als het voorstel dit weglaat.
         Zo trekt een oudere client of AI privacyvelden niet naar de voordeur.
         Nieuwe velden vallen op 'nu', tenzij expliciet 'later' gekozen is. */
      const moment = v.moment === 'later' || v.moment === 'nu' ? v.moment
        : (nuMoment.get(id) || standaardMoment(id) || 'nu');
      uit.push({ id, label: schoon(String(v.label || id), 60) || id, type, voorWie, moment });
    }
    return uit.length ? uit : null;
  }
  // De getoonde titel en tekst horen samen bij één onveranderlijke versie.
  function zetConfig(scope, voorstel) {
    const sc = scopeLezen(scope); // een kopie: pas een echte wijziging komt in de opslag
    let gewijzigd = false;
    if (voorstel && voorstel.velden) {
      const v = normaliseerVelden(voorstel.velden, sc);
      if (v && JSON.stringify(v) !== JSON.stringify(sc.velden)) { sc.velden = v; gewijzigd = true; }
    }
    if (voorstel && voorstel.contract) {
      const c = voorstel.contract;
      const titel = c.titel != null ? schoon(String(c.titel), 100) || sc.contract.titel : sc.contract.titel;
      let tekst = sc.contract.tekst;
      if (c.tekst != null) {
        const kandidaat = String(c.tekst).slice(0, 20000);
        if (kandidaat.trim().length >= 20) tekst = kandidaat;
      }
      if (titel !== sc.contract.titel || tekst !== sc.contract.tekst) {
        require('./ontvangst').bewaarContract(sc);
        sc.contract = { ...sc.contract, titel, tekst, versie: sc.contract.versie + 1 };
        gewijzigd = true;
      }
    }
    /* Een transportretry van exact dezelfde gewenste configuratie is geen
       tweede beheerhandeling. Laat ook `bijgewerkt` staan: anders ziet een
       herhaling eruit als een nieuwe contract- of intakewijziging. */
    if (!gewijzigd) return config(scope);
    sc.contract.bijgewerkt = nu();
    Object.assign(scopeVan(scope), sc);
    save();
    return config(scope);
  }

  /* Pas de beheeropdracht direct toe, via model of lokale regelparser.
     Ook de regeluitwijk vereist actuele bevoegdheid. Intrekking is geen
     modelstoring en mag nooit een terugvalwijziging veroorzaken. */
  async function aiPasAan(scope, opdracht, aiAan) {
    const bevoegd = bevoegdheidswacht(); bevoegd();
    const sc = scopeLezen(scope);
    const huidig = publiekeConfig(sc);
    const bronConfig = c => JSON.stringify([c.velden, c.contract.versie, c.contract.titel, c.contract.tekst]);
    let voorstel = null, uitleg = '', bron = 'ingebouwd';
    if (anthropic && aiAan !== false) {
      try {
        const sys = 'Je beheert de verplichte intake (vereiste velden) en het contract van een reisplatform. ' +
          'Pas de config aan volgens de opdracht van de beheerder. Veldtypes: ' + VELD_TYPES.join(', ') + '. ' +
          'voorWie is een deelverzameling van ' + ALLE_WIE.join(', ') + ' (guest = gratis gast). ' +
          'moment is "nu" (bij de intake) of "later" (pas als een handeling erom vraagt); ' +
          'houd het moment van bestaande velden ongewijzigd tenzij de opdracht er expliciet om vraagt. ' +
          'Antwoord met een korte uitleg in het Nederlands en DAARNA exact EEN codeblok:\n' +
          '```json\n{"velden":[{"id":"..","label":"..","type":"..","voorWie":["guest","rtg"],"moment":"nu"}],"contract":{"titel":"..","tekst":".."}}\n```';
        const r = await anthropic.messages.create({ model: 'claude-opus-4-8', max_tokens: 2000, system: sys,
          messages: [{ role: 'user', content: 'Huidige config:\n' + JSON.stringify(huidig) + '\n\nOpdracht: ' + String(opdracht || '') }] });
        const txt = (r && r.content && r.content[0] && r.content[0].text) || '';
        const m = txt.match(/```json\s*([\s\S]*?)```/);
        if (m) { try { voorstel = JSON.parse(m[1]); } catch (e) {} }
        uitleg = txt.replace(/```json[\s\S]*?```/, '').trim();
        bron = 'claude';
      } catch (e) {
        if (e.code === 'AI_BEVOEGDHEID_INGETROKKEN') throw e;
        voorstel = null;
      }
    }
    bevoegd();
    if (bronConfig(config(scope)) !== bronConfig(huidig))
      throw Object.assign(new Error('De configuratie is gewijzigd. Probeer opnieuw.'), { code: 'ONBOARDING_BRON_GEWIJZIGD' });
    if (!voorstel) { const c = cannedVoorstel(sc, String(opdracht || '')); voorstel = c.voorstel; if (!uitleg) uitleg = c.uitleg; }
    zetConfig(scope, voorstel);
    return { ok: true, uitleg: uitleg || 'Aangepast.', bron, config: config(scope) };
  }

  // Ingebouwde regel-parser (zonder AI-sleutel): dekt de meest gevraagde acties.
  function cannedVoorstel(sc, opdracht) {
    const t = opdracht.toLowerCase();
    const velden = sc.velden.map(v => ({ id: v.id, label: v.label, type: v.type, voorWie: [...(v.voorWie || [])], moment: v.moment || 'nu' }));
    const contract = { titel: sc.contract.titel, tekst: sc.contract.tekst };
    let uitleg = 'Aangepast op basis van uw instructie.';
    const noemt = (w) => t.includes(w);
    // paspoort (of een genoemd veld) ook voor gasten verplichten
    if ((noemt('paspoort') || noemt('gast')) && (noemt('gast') || noemt('iedereen'))) {
      const p = velden.find(v => v.id === 'paspoort');
      if (p && !p.voorWie.includes('guest')) { p.voorWie.push('guest'); uitleg = 'Paspoort is nu ook voor gratis gasten verplicht.'; }
    }
    // veld verwijderen (een enkele veldnaam)
    let m = t.match(/(?:verwijder|haal weg|schrap|weg met)\s+(?:het\s+veld\s+)?"?([a-z][a-z0-9_]{1,30})"?/);
    if (m) { const doel = m[1].trim(); const i = velden.findIndex(v => v.id === doel || v.label.toLowerCase().includes(doel)); if (i >= 0) { uitleg = 'Veld "' + velden[i].label + '" verwijderd.'; velden.splice(i, 1); } }
    // veld toevoegen (een enkele veldnaam, met of zonder "toe")
    m = t.match(/(?:voeg|vraag|extra)\s+(?:het\s+veld\s+|ook\s+|veld\s+)?"?([a-z][a-z0-9_]{1,30})"?(?:\s+toe)?/);
    if (m) {
      const id = m[1].trim();
      if (id && !velden.some(v => v.id === id)) { velden.push({ id, label: id.charAt(0).toUpperCase() + id.slice(1), type: 'text', voorWie: [...ALLE_WIE] }); uitleg = 'Veld "' + id + '" toegevoegd voor iedereen.'; }
    }
    // een regel aan het contract toevoegen
    m = opdracht.match(/(?:zet in het contract(?: dat)?|voeg aan het contract toe|contractregel)[:\s]+(.{5,300})/i);
    if (m) { contract.tekst = sc.contract.tekst.trimEnd() + '\n\n' + m[1].trim(); uitleg = 'Regel aan het contract toegevoegd (nieuwe versie).'; }
    // contracttitel wijzigen
    m = opdracht.match(/(?:contract)?titel\s+(?:wordt|naar|is)\s+(.{3,80})/i);
    if (m) { contract.titel = m[1].trim(); }
    return { voorstel: { velden, contract }, uitleg };
  }

  // Wie tekende er binnen een scope (voor de leverancier/eigenaar): overzicht.
  function ondertekenaars(scope) {
    const profielen = (db.data.onboarding && db.data.onboarding.profielen) || {};
    const uit = [];
    for (const [pid, p] of Object.entries(profielen)) {
      const o = (p.ondertekend || {})[scope];
      if (o) uit.push({ wie: pid, naam: o.naam, versie: o.versie, at: o.at });
    }
    return uit.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }

  return { publiekeConfig, config, normaliseerVelden, zetConfig, aiPasAan, cannedVoorstel, ondertekenaars };
};
