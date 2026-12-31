/* EEN MAATREGEL NA EEN GEGRONDE MELDING (besluit van de eigenaar, 30 december 2026). Hoort bij
   ./moderatie.js; daar beslist een medewerker over de melding, hier over het lid.

   Inhoud weghalen kon al. Daarnaast kiest een mens op naam, per geval en met een reden:
   - waarschuwing   het lid leest wat niet kan; na de looptijd telt zij niet meer;
   - schorsing      het sociale deel dicht tot een datum (./sociaal/rust.js zegt wat dat is);
   - beeindigen     een VOORSTEL. Een tweede medewerker beslist, het lid krijgt veertien dagen
                    voor bezwaar, en daarna loopt het via de gewone opzegweg.

   NIETS HIER GAAT VANZELF OMHOOG. Er is geen teller en geen reeks: een derde melding doet niets
   wat een mens niet besluit. Vanzelf gaat alleen iets VOORBIJ.

   BEZWAAR loopt over dezelfde weg als bij weggehaalde inhoud (./moderatie-bezwaar.js) en komt
   nooit bij iemand die al besliste. Zolang er bezwaar loopt, wordt er niets opgezegd: een
   opgezegd contract is niet te heropenen.

   DE MELDER hoort dat er iets is gedaan en niet wat. ALLEEN EEN LID MET EEN EIGEN ACCOUNT kan
   een maatregel krijgen: een gezinsprofiel niet, daar is de ouder de weg. */
'use strict';
const crypto = require('crypto');
const klok = require('../lib/klok');
const { loopt, dag } = require('./sociaal/rust');

const DAG = 86400000, WACHT_DAGEN = 14;
const SOORTEN = Object.freeze({ __proto__: null,
  waarschuwing: { naam: 'Waarschuwing', dagen: [30, 90, 180] },
  schorsing: { naam: 'Sociale deel tijdelijk dicht', dagen: [1, 7, 14, 30, 90] },
  beeindigen: { naam: 'Lidmaatschap beëindigen', dagen: null }
});
const LID = /^user-\d+$/, SCHERM = '/apps/app.html';

module.exports = ({ db, save, notify, opzeggen, pasVan, audit = () => {} }) => {
  const S = require('./sociaal/opslag')({ db });
  const rijen = () => (S.aanwezig(['gedragsmaatregelen']).length ? S.lijst('gedragsmaatregelen') : []);
  const nu = () => klok.nu(), iso = t => new Date(t).toISOString();
  const link = m => SCHERM + '#bezwaar=maatregel.' + m.id;
  const zeg = (m, title, body) => { if (!notify) return;
    try { notify(m.key, { icon: 'schild', title, body, link: link(m) }); } catch (e) { /* het besluit staat; een bericht is een extra */ } };
  const bezwaarLoopt = m => !!(m.bezwaar && !m.bezwaar.besluit);
  // wat er nu geldt voor dit lid, zodat een medewerker niet blind beslist
  const actief = key => rijen().filter(m => m.key === key && loopt(m, nu())).map(m => ({ soort: m.soort, tot: m.tot }));
  const lopendEinde = key => rijen().find(m => m.key === key && m.soort === 'beeindigen' && ['voorstel', 'maatregel'].includes(m.besluit) && !m.uitgevoerd);

  /* Mag dit, en wat gebeurt er dan? Legt nog niets vast: eerst moet het besluit over de melding
     zelf slagen. Geeft { error } of { leg }. */
  function plan({ wens, besluit, door, reden, lid }) {
    const soort = String((wens || {}).soort || ''), S1 = SOORTEN[soort];
    if (!S1) return { status: 400, error: 'Kies een geldige maatregel.' };
    if (besluit === 'terugzetten') return { status: 400, error: 'Blijft het staan, dan is de melding niet gegrond en past er geen maatregel bij.' };
    if (!lid || !LID.test(String(lid.key || ''))) return { status: 409, error: String((lid || {}).key || '').startsWith('rtf:')
      ? 'Dit is een profiel uit een gezin; een maatregel kan hier niet. Kies "Gegrond"; dan hoort de ouder het.'
      : 'Een maatregel kan alleen bij een lid met een eigen account.' };
    if (lid.key === door) return { status: 403, error: 'Dit gaat over u zelf. Een andere medewerker beslist.' };
    const dagen = Number(wens.dagen);
    if (S1.dagen && !S1.dagen.includes(dagen)) return { status: 400, error: 'Kies hoe lang: ' + S1.dagen.join(', ') + ' dagen.' };
    if (soort === 'beeindigen') {
      if (pasVan(lid.key) === 'guest') return { status: 409, error: 'Dit lid heeft geen betaald lidmaatschap. Kies een waarschuwing of schorsing.' };
      if (lopendEinde(lid.key)) return { status: 409, error: 'Er ligt al een voorstel om dit lidmaatschap te beëindigen.' };
    }
    return { leg(waarover) {
      const t = nu(), m = { id: 'mt_' + crypto.randomBytes(9).toString('hex'), key: lid.key, codenaam: lid.codenaam || null, soort, waarover,
        door, reden, at: iso(t), gedeeld: true, besluit: soort === 'beeindigen' ? 'voorstel' : 'maatregel' };
      if (S1.dagen) m.tot = iso(t + dagen * DAG);
      S.lijst('gedragsmaatregelen').push(m); save();
      audit(door, 'Maatregel ' + soort + ' (' + m.id + ')' + (m.tot ? ' tot ' + m.tot.slice(0, 10) : ', wacht op een tweede medewerker'));
      if (soort === 'waarschuwing') zeg(m, 'Een waarschuwing van RTG', 'Een medewerker heeft een melding over u bekeken en geeft u een waarschuwing. Zij geldt tot ' + dag(m.tot) + '. Lees waarom, en maak bezwaar als u het er niet mee eens bent.');
      if (soort === 'schorsing') zeg(m, 'Het sociale deel is tijdelijk dicht', 'Een medewerker heeft een melding over u bekeken. Tot ' + dag(m.tot) + ' kunt u niet plaatsen, reageren of een gesprek beginnen. Boekingen, betalen en hulp blijven gewoon werken. Lees waarom, en hoe u bezwaar maakt.');
      return m;
    } };
  }

  // wacht op een tweede medewerker
  const open = door => rijen().filter(m => m.besluit === 'voorstel').map(m => ({ soort: 'maatregel', voorstel: true, naam: 'Voorstel: lidmaatschap beëindigen',
    id: m.id, codenaam: m.codenaam, tekst: '', melders: 0, redenen: [], verborgen: false, sinds: m.at, eerderBesluit: null,
    eersteReden: m.reden, nietVoorU: !!door && m.door === door, maatregelen: actief(m.key) }));

  /* De tweede medewerker. Null = dit is geen voorstel (dan is het misschien een bezwaar). */
  function tweede({ id, besluit, door, reden }) {
    const m = rijen().find(x => x.id === String(id));
    if (!m || m.bezwaar) return null;
    if (m.besluit !== 'voorstel') return { status: 409, error: 'Over dit voorstel is al beslist.' };
    if (!['bevestigen', 'afwijzen'].includes(besluit)) return { status: 400, error: 'Kies bevestigen of afwijzen.' };
    if (m.door === door) return { status: 403, error: 'U deed dit voorstel. Een andere medewerker beslist.' };
    if (m.key === door) return { status: 403, error: 'Dit gaat over u zelf. Een andere medewerker beslist.' };
    const t = nu(), ja = besluit === 'bevestigen';
    Object.assign(m, { tweede: door, tweedeReden: reden, voorgesteldAt: m.at, at: iso(t), besluit: ja ? 'maatregel' : 'afgewezen' });
    if (ja) m.uitvoerAt = iso(t + WACHT_DAGEN * DAG);
    save();
    audit(door, 'Voorstel tot beëindigen ' + (ja ? 'bevestigd' : 'afgewezen') + ' (' + m.id + ')');
    if (ja) zeg(m, 'RTG wil uw lidmaatschap beëindigen', 'Twee medewerkers hebben dit besloten na een melding over u. Op ' + dag(m.uitvoerAt) +
      ' zeggen wij uw lidmaatschap op, met de gewone opzegtermijn. Tot die dag kunt u bezwaar maken; dan kijkt een andere medewerker opnieuw.');
    return { status: 200, ok: true, soort: 'maatregel', id: m.id, besluit };
  }

  // wat ./moderatie-bezwaar.js nodig heeft om het lid te laten lezen en bezwaar te laten maken
  const dossiers = () => rijen().filter(m => !['voorstel', 'afgewezen', 'vervallen'].includes(m.besluit)).map(m => ({ soort: 'maatregel',
    naam: SOORTEN[m.soort].naam, id: m.id, key: m.key, codenaam: m.codenaam,
    tekst: '', d: m, scherm: SCHERM, dicht: !!m.uitgevoerd,
    maatregel: { soort: m.soort, tot: m.tot || null, uitvoerAt: m.uitvoerAt || null, uitgevoerd: m.uitgevoerd ? m.uitgevoerd.eindigtOp || m.uitgevoerd.at : null,
      loopt: m.soort === 'beeindigen' ? !m.uitgevoerd && m.besluit === 'maatregel' : loopt(m, nu()) },
    terug: () => !m.uitgevoerd, definitief() {} }));

  // wat voorbij is, en wat twee medewerkers al besloten: ./moderatie-maatregel-ronde.js
  const ronde = require('./moderatie-maatregel-ronde')({ S, rijen, save, zeg, audit, opzeggen, bezwaarLoopt, nu, iso });

  return { plan, open, tweede, dossiers, ronde, actief, vanLid: eigenMaatregelen({ db }), keuzes: Object.entries(SOORTEN).map(([id, s]) => ({ id, naam: s.naam, dagen: s.dagen })) };
};

/* Voor de gegevensuitvoer: zijn eigen maatregelen, zonder wie besliste. Alleen lezen, dus
   los van de laag hierboven die besluiten vastlegt. */
function eigenMaatregelen({ db }) {
  const S = require('./sociaal/opslag')({ db });
  return key => (S.aanwezig(['gedragsmaatregelen']).length ? S.lijst('gedragsmaatregelen') : []).filter(m => m.key === key).map(m => ({ soort: m.soort, reden: m.reden, at: m.at, tot: m.tot || null,
    besluit: m.besluit, bezwaar: m.bezwaar ? { tekst: m.bezwaar.tekst, at: m.bezwaar.at, uitkomst: (m.bezwaar.besluit || {}).besluit || null } : null }));
}
Object.assign(module.exports, { SOORTEN, WACHT_DAGEN, eigenMaatregelen });
