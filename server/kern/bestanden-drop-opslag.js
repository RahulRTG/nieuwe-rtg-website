/* Drop writes only Bestanden. Admission reads the social owner's collections
   under the same database transaction; no process-cache decision or new graph. */
'use strict';
const { overdracht } = require('./sociaal/toelating');
module.exports = bewerkCollectie => (name, work, options) => {
  if (name !== 'bestanden') throw new Error('Onbekende Drop-collectie.');
  return bewerkCollectie({ bestanden: 'kaart', connections: 'lijst', blocks: 'lijst', connectionBlocks: 'kaart' },
    data => work(data.bestanden, (sender, recipient) => overdracht(data, sender, recipient)), options);
};
