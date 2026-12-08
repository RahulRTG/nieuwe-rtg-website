'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {harness} = require('./lib/call-owner');
test('een losse, verlopen of gewijzigde bel-URL kan geen oproep starten', async () => {
  const intents = [null, '{', {naam: 'Ander', video: true, at: Date.now()},
    {naam: 'Eerste', video: false, at: Date.now()}, {naam: 'Eerste', video: true, at: Date.now() - 180000},
    {naam: 'Eerste', video: true, at: Date.now() + 180000}];
  for (const intent of intents) {
    const h = harness({href: 'https://rtg.test/apps/app.html?bel=Eerste&video=1'});
    if (intent) h.context.sessionStorage.setItem('rtg.comm.call-intent', typeof intent === 'string' ? intent : JSON.stringify(intent));
    h.owner.query();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(h.mediaRequests.length, 0);
    assert.equal(h.requests.length, 0);
    assert.equal(h.context.sessionStorage.getItem('rtg.comm.call-intent'), null);
    assert.equal(h.context.location.href, 'https://rtg.test/apps/app.html');
    assert.match(h.messages[0], /Oproep niet gestart/);
  }
});
