#!/usr/bin/env node
'use strict';
// Compatibele opdrachtregelingang. De gedeelde hostlease is de enige eigenaar
// van startidentiteit, signalen en groepsopruiming; geen los numeriek groepskill.
const fs = require('fs');
const slots = require('./voorbereidingsslot');
const proc = require('./procinfo');
async function hoofd() {
  const [ms, groepen, uitslag, werkmap, opdracht, ...args] = process.argv.slice(2);
  const env = JSON.parse(fs.readFileSync(0, 'utf8'));
  const ouder = { pid: process.ppid, start: proc.procesStart(process.ppid) };
  const controller = new AbortController();
  const wacht = setInterval(() => {
    if (process.ppid !== ouder.pid || proc.procesStart(ouder.pid) !== ouder.start) controller.abort();
  }, 200);
  try {
    return await slots.metHost(werkmap, async () => {
      const r = await slots.proces(opdracht, args, { cwd: werkmap, env, timeout: Number(ms),
        signaal: controller.signal, stdio: ['ignore', 'inherit', 'inherit'] });
      if (r.groep) fs.appendFileSync(groepen, JSON.stringify(r.groep) + '\n');
      const uit = { status: r.status, signal: r.signal, verlopen: r.error?.code === 'ETIMEDOUT', fout: r.error?.message };
      fs.writeFileSync(uitslag, JSON.stringify(uit));
      return r.error || r.signal ? 1 : r.status;
    });
  } finally { clearInterval(wacht); }
}
async function waak(invoer) {
  const { ouder, groep } = JSON.parse(invoer);
  for (;;) {
    await new Promise(resolve => setTimeout(resolve, 200));
    if (proc.procesStart(ouder.pid) === ouder.start) continue;
    await require('./voorbereidingsproces').ruimGroep(groep);
    return 0;
  }
}
if (require.main === module) (process.argv[2] === '--waak' ? waak(process.argv[3]) : hoofd()).then(code => { process.exitCode = code; })
  .catch(e => { console.error('[procesgroep] ' + e.message); process.exitCode = e.exitcode || 1; });
module.exports = { hoofd };
