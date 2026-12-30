/* ============================================================================
   DE MENSEN VAN DE LUSSEN -- een klant met geld en een medewerker met een eigen
   account, als rol in de sleutelbos van de herhaalproef.

   WAAROM DIT BESTAAT (30 december 2026). De lussen van december lopen tussen
   MENSEN: een medewerker koopt op rekening van zijn werkgever, een klant betaalt
   zijn rit, een chauffeur herstelt zijn eigen klok. De demopas heeft geen account
   en de demomanager logt in met een pin; geen van tweeen kan zo'n handeling doen,
   en dus kwam geen enkele lusroute voorbij "alleen met een persoonlijke login".

   WAT HIER NIET GEBEURT. Geen poort open, geen veld in een database. Het
   dienstverband ontstaat zoals bij ieder ander: de manager nodigt uit, de mens
   gebruikt de kassacode met zijn eigen wachtwoord, en logt in met zijn eigen pin.
   Lukt een stap niet, dan ontbreekt de rol en zegt `gemist` waarom.

     proefklant   het eerste proeflid (gekeurd paspoort, gebonden toestel)
     proefander   het tweede proeflid
     proefburger  een vierde proeflid, de laatste trede van de pasladder. Een EIGEN
                  mens: die ladder klopt overal aan, ook waar een account zichzelf
                  opheft, en dan mogen de lussen hun medewerker niet verliezen
     proefwerker  een derde proeflid, als lid
     werker:CODE  diezelfde mens, ingelogd bij de zaak CODE
   ========================================================================== */
'use strict';
const { WACHTWOORD } = require('./proeftoestel');
const PIN = '4321';
const WERKPLEKKEN = ['MKKX', 'KIKUNOI'];

async function neemInDienst({ post, tokens, lid, code }) {
  const baas = tokens['zaak:' + code];
  if (!baas) return { fout: 'geen beheerderssessie bij ' + code };
  const zin = (stap, r) => ({ fout: stap + ' gaf ' + (r && r.status) + ': ' + ((r && r.data && r.data.error) || '') });
  const uitnodiging = await post('/api/supplier/staff/invite', { name: 'Proeflid Werker', role: 'staff', func: 'Verkoop' }, baas);
  const kassacode = uitnodiging.data && uitnodiging.data.invite && uitnodiging.data.invite.kassacode;
  if (!kassacode) return zin('uitnodigen', uitnodiging);
  const zaken = await post('/api/suppliers', {}, lid.token);
  const zaak = ((zaken.data && zaken.data.suppliers) || []).find(s => s.code === code);
  const erbij = await post('/api/supplier/staff/join', { bedrijf: (zaak && zaak.name) || code, kassacode,
    login: lid.email, password: WACHTWOORD, pin: PIN });
  const staffId = erbij.data && erbij.data.staffId;
  if (!staffId) return zin('in dienst gaan', erbij);
  const login = await post('/api/supplier/login', { code, staffId, pin: PIN });
  const token = login.data && login.data.token;
  return token ? { token, staffId } : zin('inloggen', login);
}

async function zetActoren({ post, tokens, klant, ander, werker, burger }) {
  const gemist = [], namen = [];
  const zet = (naam, token, reden) => {
    if (token) { tokens[naam] = token; namen.push(naam); } else gemist.push(naam + ': ' + reden);
  };
  zet('proefklant', klant && klant.token, 'geen eerste proeflid');
  zet('proefander', ander && ander.token, 'geen tweede proeflid');
  zet('proefwerker', werker && werker.token, 'geen derde proeflid');
  zet('proefburger', burger && burger.token, 'geen vierde proeflid');
  const staf = {};
  for (const code of werker ? WERKPLEKKEN : []) {
    const r = await neemInDienst({ post, tokens, lid: werker, code });
    zet('werker:' + code, r.token, r.fout);
    if (r.token) staf[code] = r.staffId;
  }
  return { namen, gemist, staf };
}

module.exports = { zetActoren, neemInDienst, WERKPLEKKEN };
