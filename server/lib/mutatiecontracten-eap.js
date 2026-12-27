/* Protocol routes remain inside /doe: the model cannot approve itself. The
   qualification of a domain is separate from route mutation classification. */
'use strict';
const op='2026-12-27';
const afgetekend={door:'Codex; lokale toetsen, niet onafhankelijk gekwalificeerd',op};
const base={herkomst:'mens',toegang:{klasse:'AUTHENTICATED',deur:'auth'},afgetekend};
const CONTRACTEN={};
for(const name of ['confirm','revoke','reconcile']) CONTRACTEN['POST /api/member/doe/eap/'+name]={...base,
  mutatieId:'edge.eap.'+name,semantiek:{klasse:'idempotent'},stand:'PROTECTED',
  bewijs:{op,gemeten:'test/edge-eap-http.test.js, test/edge-eap-crash.test.js en test/edge-eap-protocol.test.js: duurzame eenmalige claim; herhaling voert niet opnieuw uit. Geen universele exactly-once garantie.'}};
for(const name of ['status','list']) CONTRACTEN['POST /api/member/doe/eap/'+name]={...base,
  mutatieId:'edge.eap.'+name,semantiek:{klasse:'idempotent'},stand:'NOT_APPLICABLE',
  nagekeken:'Leest uitsluitend eigen uitvoeringsenveloppen via de bestaande collectiepoort.',
  bewijs:{op,gemeten:'test/edge-eap-http.test.js: eigen status en lijst na harde herstart.'}};
CONTRACTEN['POST /api/member/doe/eap/prepare']={...base,mutatieId:'edge.eap.prepare',
  semantiek:{klasse:'sleutelVereist'},stand:'INTENTIONALLY_NON_IDEMPOTENT',
  waarom:'Elke voorbereiding krijgt een nieuwe identiteit. Maximaal acht geldige open voorstellen per eigenaar; geen zakelijke mutatie.',
  bewijs:{op,gemeten:'test/edge-eap-http.test.js: voorstel is duurzaam, geen aanvraag voor bevestiging.'}};
CONTRACTEN['POST /api/member/doe/plan']={...base,mutatieId:'edge.plan',semantiek:{klasse:'idempotent'},stand:'NOT_APPLICABLE',
  nagekeken:'Compileert en controleert uitsluitend topologie; verleent geen toestemming.',
  bewijs:{op,gemeten:'test/edge-uitvoering-http.test.js: Rust-controle en beleidsweigering zonder zakelijke mutatie.'}};
module.exports={CONTRACTEN};
