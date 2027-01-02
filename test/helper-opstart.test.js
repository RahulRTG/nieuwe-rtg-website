'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer } = require('./helper');
test('een SIGKILL tijdens opstarten wordt als signaal gemeld, niet als drukte', { timeout: 15000 }, async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-opstart-signaal-'));
  const script = path.join(map, 'kind.cjs');
  fs.writeFileSync(script, "process.kill(process.pid, 'SIGKILL');\n");
  try { await assert.rejects(startServer({ script }), /server ontving SIGKILL tijdens opstarten/); }
  finally { fs.rmSync(map, { recursive: true, force: true }); }
});
