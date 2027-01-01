/* EEN DIENSTZAAK DIE ELKE DAG WERKT. Een zaak is standaard van maandag tot en met vrijdag
   open. Een toets die "morgen" boekt, zakte daardoor elke vrijdag en zaterdag. De manager
   zet hier de werkdagen zoals hij dat zelf doet; de agenda wordt niet omzeild.
   `post(pad, body, token)` geeft { status, data }. */
'use strict';
const assert = require('node:assert/strict');

module.exports = async function zaakElkeDagOpen(post, code) {
  const wie = (await post('/api/supplier/roster', { code })).data.staff.find(s => s.role === 'manager');
  const in_ = await post('/api/supplier/login', { code, staffId: wie.id, pin: '1234' });
  assert.equal(in_.status, 200, 'manager van ' + code + ': ' + JSON.stringify(in_.data));
  const r = await post('/api/supplier/vak/uren-zet', { dagen: [true, true, true, true, true, true, true] }, in_.data.token);
  assert.equal(r.status, 200, 'werkdagen van ' + code + ': ' + JSON.stringify(r.data));
};
