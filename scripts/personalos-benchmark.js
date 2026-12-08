#!/usr/bin/env node
'use strict';
/* Microbenchmark van alleen de deterministische warme compositiefunctie. Dit
   is geen scherm-, database- of netwerkmeting en wordt dus ook niet zo gemeld. */
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const engine = require('../server/kern/personalos/engine');
const catalog = require('../server/kern/personalos/catalog');
const { normaliseer } = require('../server/kern/personalos/contract');

const hash = s => crypto.createHash('sha256').update(s).digest('hex');
const basisCatalogus = catalog.preview();
const grootte = Math.floor(Math.max(basisCatalogus.length, Math.min(Number(process.argv[3]) || basisCatalogus.length, 10000)));
const meetCatalogus = Array.from({ length: grootte }, (_, i) => {
  const c = basisCatalogus[i % basisCatalogus.length];
  return i < basisCatalogus.length ? c : { ...c, id: c.id + '-synthetisch-' + i };
});
const args = { catalog: meetCatalogus,
  preferences: { ...normaliseer({ goals: ['ondernemen', 'reizen', 'bijdragen'],
    pinnedCapabilities: ['onderneming', 'connect'] }, catalog.allIds()), revision: 8 },
  contextRef: 'private:benchmark', subjectRef: 'member:BENCHMARK', authorityRevision: 'a_benchmark',
  catalogVersion: 'benchmark', now: () => '2026-11-10T10:00:00.000Z', hash };
const rondes = Math.floor(Math.max(1000, Math.min(Number(process.argv[2]) || 10000, 100000)));
for (let i = 0; i < 500; i++) engine.maak(args);
const voor = process.memoryUsage().heapUsed;
const cpuVoor = process.cpuUsage();
const wandVoor = process.hrtime.bigint();
const tijden = [];
for (let i = 0; i < rondes; i++) {
  const start = process.hrtime.bigint(); engine.maak(args);
  tijden.push(Number(process.hrtime.bigint() - start) / 1e6);
}
const cpu = process.cpuUsage(cpuVoor);
const wandMs = Number(process.hrtime.bigint() - wandVoor) / 1e6;
const na = process.memoryUsage().heapUsed;
tijden.sort((a, b) => a - b);
const p = n => tijden[Math.min(tijden.length - 1, Math.floor(tijden.length * n / 100))];
console.log(JSON.stringify({ scope: 'pure-hot-composition', rounds: rondes,
  runtime: { node: process.version, platform: process.platform, arch: process.arch, cpus: os.cpus().length },
  engineSha256: hash(fs.readFileSync(path.join(__dirname, '../server/kern/personalos/engine.js'))),
  catalogSize: meetCatalogus.length, syntheticExpansion: meetCatalogus.length > basisCatalogus.length,
  p50Ms: Number(p(50).toFixed(4)), p95Ms: Number(p(95).toFixed(4)), p99Ms: Number(p(99).toFixed(4)),
  maxMs: Number(tijden[tijden.length - 1].toFixed(4)), heapDeltaBytes: na - voor,
  successfulActions: rondes, cpuUserUs: cpu.user, cpuSystemUs: cpu.system,
  cpuUsPerSuccessfulAction: Number(((cpu.user + cpu.system) / rondes).toFixed(4)),
  wallMs: Number(wandMs.toFixed(3)),
  measurementBoundary: 'Synchronous composition plus timer/sample overhead; heap delta is not peak memory or allocation volume.',
  unmeasured: ['energy', 'money cost', 'HTTP', 'database', 'TLS', 'LCP', 'INP', 'production load'],
  mandatoryAiCalls: 0, databaseRoundTrips: 0 }, null, 2));
