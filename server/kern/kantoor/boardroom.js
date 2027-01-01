/* DE BOARDROOM-POORT -- de kamer van de eigenaar, en een eigen bestand.

   Hij stond in ./index.js, tot dat bestand over de tienkilobytegrens van
   keuringsregel 13 groeide. De naad ligt waar ./kluispoort.js en ./metrics.js
   hem al hadden gelegd: index.js draagt de backofficedeur zelf (officeAuth, de
   stand en de KYC-wachtrij), en elke STRENGERE poort erachter woont naast hem.

   Dit is de strengste van de drie: waar officeAuth een anonieme kantoorcode
   toelaat, vraagt de boardroom een IDENTITEIT -- en dat verschil is de hele
   reden dat hij niet als vlag op officeAuth is gebouwd.
   ========================================================================== */
'use strict';

module.exports = function maakBoardroom({ db, sessionFor, accounts, eigenaar, officeAuth, envelop }) {
/* ---- de boardroom-poort: de kamer van de eigenaar ----
   De boardroom is van de eigenaar (Rahul Imran Ismail) alleen; hij kan
   anderen toegang geven en die ook weer intrekken. Toegang vraagt dus een
   IDENTITEIT: het eigen RTG-account (direct, of als kantoor-rol via het
   ene account). Een anonieme backoffice-code heeft geen identiteit en
   komt er daarom nooit in; de rest van het kantoor blijft gewoon open. */
const eigen = require('../eigencollectie')({ db, domein: 'kern/kantoor/boardroom', bezit: { boardroomToegang: 'lijst' } });
function boardroomLijst() { return eigen.bak('boardroomToegang'); }
function boardroomWie(req) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return null;
  const sess = sessionFor(token);
  if (sess && sess.role === 'office') return sess.lidKey || null;
  try { const u = accounts.verifyToken(token); if (u) return 'user-' + u.id; } catch (e) {}
  return null;
}
// De bestaande identiteitsdeur als gebonden, opnieuw leesbare bron. Dit
// verleent geen werkplek- of boardroomrecht: die eigenaar beslist apart.
function boardroomAuthority(req) {
  const header = req.get('authorization') || '', token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const key = boardroomWie(req), baas = boardroomBaas(key), sess = token && sessionFor(token);
  const kantoor = sess?.role === 'office', sid = sess?.sid;
  const ref = !kantoor && token ? accounts.maakSessiereferentie?.(token) : null;
  let dicht = !key;
  const authority = () => {
    try {
      const nu = token && sessionFor(token);
      dicht = dicht || req.get('authorization') !== header || boardroomWie(req) !== key || boardroomBaas(key) !== baas ||
        (kantoor && (!nu || nu.role !== 'office' || nu.sid !== sid || nu.lidKey !== key));
    } catch (_) { dicht = true; }
    return !dicht;
  };
  authority.ververs = async () => {
    if (!authority()) return false;
    try {
      if (kantoor) await require('../intreksignaal').controleerGedeeld(token, sid);
      else if (!ref || 'user-' + ref.accountId !== key || await accounts.controleerSessiereferentie(ref) !== true) dicht = true;
    } catch (_) { dicht = true; }
    return authority();
  };
  return Object.freeze({ key, baas, authority });
}
function boardroomBaas(key) {
  if (!key || !String(key).startsWith('user-')) return false;
  const u = accounts.getUserById(Number(String(key).slice(5)));
  return eigenaar.isEigenaar(accounts, u);
}
function magBoardroom(key) {
  return boardroomBaas(key) || (!!key && eigen.kijk('boardroomToegang').some(t => t.key === key));
}
function boardroomAuth(req, res, next) {
  officeAuth(req, res, () => {
    const key = boardroomWie(req);
    if (!magBoardroom(key)) {
      return res.status(403).json({ error: 'De boardroom is gesloten: alleen de eigenaar komt binnen, of wie van hem toegang heeft gekregen. Log in met het eigen RTG-account.' });
    }
    /* req.boardroomKey is weg (TAKEN.md 4.72): wie er handelt staat in de envelop
       hieronder, en daar leest envelop.wie(req) hem generiek uit. */
    req.boardroomBaas = boardroomBaas(key);
    // scherper dan officeAuth: een sleutel EN waar de bevoegdheid vandaan komt
    /* De HARDHEID van de identiteit neemt deze poort over van officeAuth, die
       hem net heeft vastgesteld (passkey = bewezen, anders opNaam); de boardroom
       weet WIE en waar het gezag vandaan komt, niet met welke sleutel. Een
       tweede oordeel hier zou `bewezen` zeggen over een wachtwoordsessie. */
    const vorige = envelop.van(req);
    envelop.zet(req, { soort: req.boardroomBaas ? 'eigenaar' : 'kantoor', id: key,
      identiteit: (vorige && vorige.actor && vorige.actor.identiteit) || 'onbekend', gezagBron: req.boardroomBaas ? 'eigenaar' : 'toegekend',
      gezagBaas: !!req.boardroomBaas });
    next();
  });
}

  Object.defineProperty(boardroomWie, 'bindGezag', { value: boardroomAuthority });
  return { boardroomLijst, boardroomWie, boardroomBaas, magBoardroom, boardroomAuth };
};
