/* Leren-overhoren, deel "lijsten" (kern/leren): de woordenlijsten - maken,
   ophalen, wissen, de beste score bijhouden en vaste leslijsten kiezen.
   Verbatim afgesplitst uit overhoren.js. */
'use strict';

const { isAiVrij, werkkaart } = require('../../../lib/ai-vrij');
const { eigenVeld } = require('../../util');
module.exports = (ctx) => {
  const { save, sociaalRate, anthropic, leeftijdInstr, rid, nu, schoon, L } = ctx;

  function lijstenVan(mij) {
    return { status: 200, lijsten: Object.values(L().lijsten).filter(l => l.van === mij)
      .sort((a, b) => String(b.at).localeCompare(String(a.at)))
      .map(l => ({ id: l.id, naam: l.naam, aantal: l.paren.length, beste: l.beste || null, at: l.at })) };
  }
  function lijstMaak(mij, { naam, paren }) {
    const p = (Array.isArray(paren) ? paren : []).map(x => ({ v: schoon(x.v, 120), a: schoon(x.a, 120) })).filter(x => x.v && x.a).slice(0, 100);
    if (p.length < 2) return { status: 400, error: 'Een lijst heeft minstens twee vraag-antwoordparen nodig.' };
    if (Object.values(L().lijsten).filter(l => l.van === mij).length >= 50) return { status: 400, error: 'Je hebt al vijftig lijsten; ruim er eerst een op.' };
    const l = { id: rid(5), van: mij, naam: schoon(naam, 60) || 'Mijn lijst', paren: p, at: nu() };
    L().lijsten[l.id] = l; save();
    return { status: 200, ok: true, id: l.id, aantal: p.length };
  }
  function lijstHaal(mij, id) {
    const l = eigenVeld(L().lijsten, id);
    if (!l || l.van !== mij) return { status: 404, error: 'Deze lijst is er niet (meer).' };
    return { status: 200, lijst: { id: l.id, naam: l.naam, paren: l.paren, beste: l.beste || null } };
  }
  function lijstWeg(mij, id) {
    const l = eigenVeld(L().lijsten, id);
    if (!l || l.van !== mij) return { status: 404, error: 'Deze lijst is er niet (meer).' };
    delete L().lijsten[id]; save();
    return { status: 200, ok: true };
  }
  function overhoorKlaar(mij, id, goed, totaal) {
    const l = eigenVeld(L().lijsten, id);
    if (!l || l.van !== mij) return { status: 404, error: 'Deze lijst is er niet (meer).' };
    const g = Math.max(0, Math.min(1000, Math.floor(Number(goed) || 0)));
    const t = Math.max(1, Math.min(1000, Math.floor(Number(totaal) || 0)));
    if (!l.beste || g / t > l.beste.goed / l.beste.totaal) { l.beste = { goed: g, totaal: t, at: nu() }; save(); }
    return { status: 200, ok: true, beste: l.beste };
  }

  /* Een model kan een lijst maken; de modelvrije route kiest alleen een
     herkenbare, gecontroleerde vaste leslijst en raadt nooit een onderwerp. */
  const VASTE_LIJSTEN = [
    { test: /^(hoofdsteden van europa|hoofdsteden)$/i, naam: 'Hoofdsteden van Europa', paren: [
      { v: 'Nederland', a: 'Amsterdam' }, { v: 'Belgie', a: 'Brussel' }, { v: 'Frankrijk', a: 'Parijs' }, { v: 'Duitsland', a: 'Berlijn' },
      { v: 'Spanje', a: 'Madrid' }, { v: 'Italie', a: 'Rome' }, { v: 'Portugal', a: 'Lissabon' }, { v: 'Polen', a: 'Warschau' },
      { v: 'Griekenland', a: 'Athene' }, { v: 'Noorwegen', a: 'Oslo' }] },
    { test: /^(engelse woordjes|engels|english)$/i, naam: 'Engelse woordjes', paren: [
      { v: 'de hond', a: 'dog' }, { v: 'de kat', a: 'cat' }, { v: 'het huis', a: 'house' }, { v: 'de school', a: 'school' },
      { v: 'het boek', a: 'book' }, { v: 'de vriend', a: 'friend' }, { v: 'het water', a: 'water' }, { v: 'de zon', a: 'sun' },
      { v: 'de maan', a: 'moon' }, { v: 'het brood', a: 'bread' }] },
    { test: /^(franse woordjes|frans)$/i, naam: 'Franse woordjes', paren: [
      { v: 'de hond', a: 'le chien' }, { v: 'de kat', a: 'le chat' }, { v: 'het huis', a: 'la maison' }, { v: 'het brood', a: 'le pain' },
      { v: 'de kaas', a: 'le fromage' }, { v: 'het water', a: "l'eau" }, { v: 'de school', a: "l'ecole" }, { v: 'de vriend', a: "l'ami" }] },
    { test: /^(provincies en hoofdsteden|provincies)$/i, naam: 'Provincies en hoofdsteden', paren: [
      { v: 'Noord-Holland', a: 'Haarlem' }, { v: 'Zuid-Holland', a: 'Den Haag' }, { v: 'Utrecht', a: 'Utrecht' }, { v: 'Gelderland', a: 'Arnhem' },
      { v: 'Overijssel', a: 'Zwolle' }, { v: 'Friesland', a: 'Leeuwarden' }, { v: 'Groningen', a: 'Groningen' }, { v: 'Drenthe', a: 'Assen' },
      { v: 'Flevoland', a: 'Lelystad' }, { v: 'Noord-Brabant', a: 'Den Bosch' }, { v: 'Limburg', a: 'Maastricht' }, { v: 'Zeeland', a: 'Middelburg' }] },
    { test: /^(de )?tafels van 6 tot en met 9$/i, naam: 'De tafels van 6 tot en met 9', paren: [
      { v: '6 x 7', a: '42' }, { v: '7 x 8', a: '56' }, { v: '8 x 9', a: '72' }, { v: '6 x 9', a: '54' },
      { v: '7 x 7', a: '49' }, { v: '8 x 8', a: '64' }, { v: '9 x 9', a: '81' }, { v: '6 x 8', a: '48' }] }
  ];
  async function lijstAi(mij, onderwerp, groep, vast = false) {
    if (typeof onderwerp !== 'string' || onderwerp.length > 80 || typeof vast !== 'boolean')
      return { status: 422, error: 'Kies een vaste lijst of een tafel van 1 tot en met 20.' };
    onderwerp = onderwerp.trim();
    if (!onderwerp) return { status: 400, error: 'Zeg waarover de lijst moet gaan.' };
    if (!sociaalRate(mij, 'leren-ai', 30, 3600000)) return { status: 429, error: 'Rustig aan; probeer het over een uurtje weer.' };
    const tafel = /^(?:de )?tafel van ([1-9]|1\d|20)$/i.exec(onderwerp);
    const kk = tafel ? { naam: 'De tafel van ' + tafel[1],
      paren: Array.from({ length: 10 }, (_, i) => ({ v: (i + 1) + ' x ' + tafel[1], a: String((i + 1) * Number(tafel[1])) })) }
      : VASTE_LIJSTEN.find(k => k.test.test(onderwerp));
    if (kk) {
      const uit = lijstMaak(mij, { naam: kk.naam, paren: kk.paren });
      return uit.ok ? Object.assign(uit, { ai: false, modus: tafel ? 'rekenregel' : 'vaste-lijst',
        bron: tafel ? 'tafelregel-v1' : 'gecontroleerde-vaste-lijst', handmatig: false, aangemaakt: true,
        werkkaart: null, toelichting: tafel ? 'Tien vermenigvuldigingen exact berekend, zonder AI.'
          : 'De gekozen vaste leslijst is gekopieerd, zonder AI. Dit is geen vrije onderwerpenmaker.' }) : uit;
    }
    if (vast) return { status: 422, error: 'Buiten de vaste lijstkeuze. Kies een aangeboden leslijst of tafel van 1 tot en met 20. Er is niets aangemaakt.' };
    if (anthropic && !isAiVrij()) {
      try {
        const r = await anthropic.messages.create({ model: 'claude-opus-4-8', max_tokens: 900,
          system: 'Je maakt overhoorlijsten voor leerlingen. Feitelijk juist, korte antwoorden (een woord of getal waar het kan). ' + (leeftijdInstr ? leeftijdInstr(groep) : ''),
          messages: [{ role: 'user', content: 'Maak een overhoorlijst van 10 vraag-antwoordparen over: ' + onderwerp + '. Antwoord ALLEEN met JSON in deze vorm: {"naam":"korte titel","paren":[{"v":"vraag","a":"antwoord"}]}' }] });
        const tekst = (r.content || []).map(b => b.text || '').join('');
        const m = tekst.match(/\{[\s\S]*\}/);
        if (m) {
          const j = JSON.parse(m[0]);
          const uit = lijstMaak(mij, { naam: j.naam || onderwerp, paren: j.paren });
          if (uit.ok) return Object.assign(uit, {
            ai: true, modus: 'model', bron: 'model', handmatig: false, werkkaart: null, aangemaakt: true
          });
        }
      } catch (e) { /* onbekende vrije onderwerpen krijgen alleen de handmatige route */ }
    }
    {
      const antwoord = 'Handmatige lijstkaart: er is geen passende gecontroleerde vaste lijst. Vul zelf een naam en minimaal twee vraag-antwoordparen in.';
      return {
        status: 200, ok: true, aangemaakt: false, ai: false, modus: 'handmatig', bron: 'handmatige-lijstkaart', handmatig: true, antwoord,
        werkkaart: werkkaart({
          capability: 'leren.overhoren.lijst.opstellen', titel: 'Eigen overhoorlijst maken',
          beperking: 'De AI-vrije route verzint of bewaart geen lijst voor een onbekend onderwerp.',
          velden: [
            { id: 'naam', label: 'Naam van de lijst', verplicht: true, uitleg: 'Kies zelf een herkenbare titel.' },
            { id: 'paren', label: 'Vraag-antwoordparen', verplicht: true, uitleg: 'Vul ten minste twee gecontroleerde paren in.' }
          ],
          volgende: [{ type: 'editor', label: 'Maak de lijst handmatig', route: '/apps/foundation/overhoren.html' }],
          tekst: antwoord
        })
      };
    }
  }

  return { lijstenVan, lijstMaak, lijstHaal, lijstWeg, overhoorKlaar, lijstAi };
};
