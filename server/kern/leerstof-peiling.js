/* RTG School: de startcheck -- "kijk wat ik al kan".

   De regels staan in ./leerstof-startpunt.js; hier lopen de vragen. Per leerdoel
   twee opgaven, en een misser is genoeg om een stap terug te gaan: liever iets
   doen wat je al half kon dan vastlopen op iets wat je mist.

   Tussendoor staat er niet of een antwoord goed was. Dat maakt er een toets van,
   en wie al jaren niet op school zat, haakt daarop af. "Weet ik nog niet" is een
   gewoon antwoord. */
const { MAX_STAPPEN, gekend, vakLijn, peilDoel, beginDoel } = require('./leerstof-startpunt');
const PER_DOEL = 2;

function maakPeiling({ onderwijs, sessies, sessieVan, save, opgave, DOELEN, nu, norm }) {
  /* Een lopende check ligt op dezelfde plek als een oefensessie: er loopt er een
     tegelijk, en bij het wissen van een account gaat hij vanzelf mee. */
  const lopendeCheck = (key) => { const s = sessieVan(key); return s && s.peiling ? s : null; };

  function zetDoel(s, doel) {
    s.doel = doel; s.stap += 1; s.nr += 1;
    s.vragen = Array.from({ length: PER_DOEL }, (x, i) => opgave(DOELEN[doel].gen, i));
  }
  const alsVraag = (s) => ({ ok: true, klaar: false, vak: s.vak, nr: s.nr, stap: s.stap, hooguit: MAX_STAPPEN,
    vraag: s.vragen[0].v, opties: s.vragen[0].opties || null });

  function peilStart(key, d) {
    const pas = onderwijs.mijn(key);
    if (!pas.fase) return { status: 400, error: 'Kies eerst een fase: waar wil je naartoe? Daarna kijken we waar je het best begint.' };
    const vak = String((d && d.vak) || '');
    const lijn = vakLijn(vak, pas.fase.id, DOELEN).filter(id => !pas.doelen[id]);
    const s = { peiling: true, vak, fase: pas.fase.id, lijn, kent: [], niet: [], stap: 0, nr: 0, at: nu() };
    const doel = peilDoel(Object.assign({ doelen: DOELEN }, s));
    if (!doel) return { status: 409, error: 'Voor dit vak valt er niets te checken. Je kunt gewoon beginnen.' };
    zetDoel(s, doel);
    sessies()['lid:' + key] = s;
    save();
    return alsVraag(s);
  }

  function peilAntwoord(key, d) {
    const s = lopendeCheck(key);
    if (!s) return { status: 400, error: 'Begin eerst een startcheck.' };
    /* Een dubbele tik mag geen tweede antwoord zijn. */
    if (Number(d && d.nr) !== s.nr) return { status: 409, error: 'Deze vraag is al beantwoord. Ga verder met de vraag die er nu staat.' };
    const vraag = s.vragen.shift();
    const goed = norm(d.antwoord) !== '' && norm(d.antwoord) === norm(vraag.a);
    if (goed && s.vragen.length) { s.nr += 1; save(); return alsVraag(s); }
    (goed ? s.kent : s.niet).push(s.doel);
    const doel = s.stap < MAX_STAPPEN ? peilDoel(Object.assign({ doelen: DOELEN }, s)) : null;
    if (doel) { zetDoel(s, doel); save(); return alsVraag(s); }

    delete sessies()['lid:' + key];
    onderwijs.startpuntZet(key, s.vak, { kent: s.kent, niet: s.niet }); // bewaart ook de sessie: zelfde opslag
    const pas = onderwijs.mijn(key);
    const eerst = beginDoel(s.vak, s.fase, gekend(pas.doelen, pas.startpunt, DOELEN), DOELEN, s.niet);
    const naam = (id) => ({ doel: id, naam: DOELEN[id].naam });
    return { ok: true, klaar: true, vak: s.vak, getoond: s.kent.map(naam), begin: eerst ? naam(eerst) : null,
      slot: eerst ? 'Je kunt het best beginnen met ' + DOELEN[eerst].naam + '. Dat staat nu klaar bij Vandaag.'
        : 'Je liet alles zien waar we naar vroegen. Kies een hogere fase, of oefen wat je in je paspoort wilt hebben.',
      eerlijk: 'Dit is een startpunt en geen bewijs of cijfer. Een leerdoel komt pas in je paspoort als je het hebt geoefend. Je kunt de check altijd opnieuw doen.' };
  }

  return { leerstofPeilStart: peilStart, leerstofPeilAntwoord: peilAntwoord };
}

module.exports = { maakPeiling };
