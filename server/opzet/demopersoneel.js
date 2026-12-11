/* Opstarteigenaar: demopersoneel. Ontvangt uitsluitend de hieronder genoemde
   afhankelijkheden; de aanroep in server.js bewaart de registratievolgorde. */
'use strict';
module.exports = ({ db, accounts, DEMO }) => {
/* Het demopersoneel per leverancier staat als pure data in een kern-module. */
const STAFF_SEED = Object.assign({}, require('../kern/staffseed').STAFF_SEED, require('../kern/staffseed2').STAFF_SEED);
// demopersoneel bestaat alleen in demostand; in productie komt personeel
// uitsluitend via de eigen zaak binnen (uitnodiging + eigen pincode)
if (DEMO) {
  /* Later toegevoegde demo-zaken (zoals De Ibiza Bode) ook op bestaande
     demo-databases aanvullen; de verse seed draait immers maar een keer. */
  for (const s of require('../seed/leveranciers').suppliers) {
    if (!db.data.suppliers.some(x => x.code === s.code)) db.data.suppliers.push(JSON.parse(JSON.stringify(s)));
  }
  for (const [code, people] of Object.entries(STAFF_SEED)) {
    /* heling: bij een allereerste start kunnen de drie werkers tegelijk
       countStaff 0 zien en elk seeden; dubbele seed-rijen (zelfde naam+rol)
       worden hier bij elke start weer opgeruimd */
    const seedNamen = new Set(people.map(p => p[0] + '|' + p[1]));
    const gezien = new Set();
    for (const st of accounts.listStaff(code)) {
      const k = st.name + '|' + st.role;
      if (seedNamen.has(k) && gezien.has(k)) accounts.deactivateStaff(st.id); else gezien.add(k);
    }
    if (accounts.countStaff(code) === 0) {
      /* createStaffZaai en niet createStaffSync: dit zijn 183 rijen met een
         pincode die twee regels hierboven te lezen is. Op volle scrypt-kosten
         duurde deze lus alleen al twintig seconden voor 'listen' -- zie
         server/accounts/wachtwoord.js bij hashDemoSync voor het waarom en de
         drie grendels eromheen. */
      people.forEach(([name, role, func], i) => accounts.createStaffZaai({ supplierCode: code, name, role, func, pin: i === 0 ? '1234' : '5678' }));
    }
  }
  // het restaurant en de beachclub zijn verbonden in het personeelsnetwerk,
  // zodat het wisselen van afdeling (geaccrediteerd personeel) te proberen is
  const net = db.data.supplierNet = db.data.supplierNet || { links: [], gesprek: {} };
  if (!Array.isArray(net.links)) net.links = [];
  if (!net.links.some(l => [String(l.a), String(l.b)].sort().join('|') === 'KIKUNOI|VORA')) {
    net.links.push({ a: 'KIKUNOI', b: 'VORA', status: 'akkoord', doorCode: 'KIKUNOI', at: new Date().toISOString(), beslistAt: new Date().toISOString() });
  }
  // Demo van de "1x aanmelden"-inlog: een RTG-lid dat bij twee bedrijven op het
  // rooster staat. Log in de personeels-app in met nora@rtg.example / werk en je
  // landt meteen bij Sal de Mar, met Vora Beach Club als tweede werkplek om naar
  // te wisselen. De personeelsrijen bestaan al (Nora Prins); we koppelen ze aan
  // dit account via member_id, zodat de inlog ze allebei vindt.
  try {
    let nora = accounts.findByLogin('nora@rtg.example');
    if (!nora) {
      nora = accounts.createUserZaai({ username: 'nora', email: 'nora@rtg.example', password: process.env.DEMO_STAFF_PASS || 'werk', tier: 'rtg', realName: 'Nora Prins', phone: '+31600000002' });
      accounts.setVerification(nora.id, 'verified');
    }
    for (const c of ['KIKUNOI', 'VORA']) {
      const rij = accounts.listStaff(c).find(m => m.name === 'Nora Prins');
      if (rij && rij.member_id == null) accounts.setStaffMember(rij.id, nora.id, nora.tier);
    }
  } catch (e) { /* demo-koppeling is optioneel */ }
}
  return { STAFF_SEED };
};
