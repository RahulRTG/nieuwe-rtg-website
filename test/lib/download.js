'use strict';
// Een browser op de CI-host heeft geen lokaal pad op de testhost.
module.exports = async download => {
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  return Buffer.concat(chunks);
};
