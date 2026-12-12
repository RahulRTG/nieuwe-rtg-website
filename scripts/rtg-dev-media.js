/* Lokale foto-uitvoering gebruikt dezelfde opslag, beeldcontrole en scanner.
   Tijdelijke ontwikkelinhoud is geen productieopslag of productiekwalificatie. */
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
module.exports = function devMedia(kern, toegang, vervang) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-dev-media-'));
  const antivirus = require('../server/kern/antivirus')();
  antivirus.keurDataUrl = require('../server/kern/uploadquarantaine').maakUploadquarantaine({ dir, antivirus }).keurDataUrl;
  const media = require('../server/media').maakMedia({ dir, env: {} });
  const data = {}; Object.defineProperty(data, 'appstore', { enumerable: true, get: () => kern.S(), set: vervang });
  const db = { data, writable: true }, save = () => fs.writeFileSync(path.join(dir, 'staat.json'), JSON.stringify(data));
  const bewerkCollectie = require('../server/db/collectie-bewerken')({ store: 'ontwikkeling', db, save });
  const appMedia = require('../server/kern/appstore/media-inhoud').maakAppMedia({ kern, media, antivirus, toegang, bewerkCollectie, store: 'ontwikkeling' });
  return { appMedia, stop() { appMedia.stop(); fs.rmSync(dir, { recursive: true, force: true }); } };
};
