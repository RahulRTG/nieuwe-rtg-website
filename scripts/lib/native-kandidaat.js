'use strict';
const fs = require('node:fs'), path = require('node:path');
const native = require('./native-artifact');
const { canoniek } = require('../imageherkomst');
const PREFIX = '.release/native/';
const REL = Object.freeze({
  nativeArchive:PREFIX + 'candidate.rtgp', nativeAttestation:PREFIX + 'candidate.rtgp.attestation.json',
  nativeRuntime:PREFIX + 'RUNTIME-PROOF.json', nativeRollback:PREFIX + 'ROLLBACK-PROOF.json',
  nativePrevious:PREFIX + 'previous.rtgp', nativePreviousAttestation:PREFIX + 'previous.rtgp.attestation.json',
  nativeHost:PREFIX + 'HOST-CONFIG.json',
  releaseBewijs:PREFIX + 'app-release-bewijs.json'
});
const read = (root, name) => JSON.parse(fs.readFileSync(path.join(root, name)));
function topologyProven(proof, commit) {
  const controls = ['restrict', 'isolate', 'scan', 'restore', 'verify-audit'];
  return proof.topology === 'sentinel-trio-v1' && proof.steps?.some(s => s.commit === commit &&
    s.topology === 'sentinel-trio-v1' && s.status === 'PASS' &&
    Array.isArray(s.processes) && s.processes.length === 3 && new Set(s.processes).size === 3 &&
    s.processes.every(pid => Number.isInteger(pid) && pid > 1) && s.processes.includes(s.stoppedPid) &&
    Number.isInteger(s.replacementPid) && s.replacementPid > 1 && s.replacementPid !== s.stoppedPid &&
    Number.isInteger(s.restartedPid) && s.restartedPid > 1 && s.restartedPid !== s.stoppedPid &&
    Number.isFinite(s.failoverMs) && s.failoverMs >= 0 && s.failoverMs <= 3000 &&
    controls.every(c => s.sentinel?.includes(c))) === true;
}
function controleer(root, commit) {
  const attestation = read(root, REL.nativeAttestation);
  const candidate = native.verify(path.join(root, REL.nativeArchive), attestation, root, commit);
  const source = read(root, '.release/bron-release-bewijs.json');
  const sourceCheck = require('../bron-release-bewijs').controleer(root, source, commit);
  if (!sourceCheck.ok || candidate.manifest.tree !== source.boom ||
      candidate.manifest.sourceInventorySha256 !== source.inventarisSha256)
    throw Error('Native artifact is niet aan de exacte gecontroleerde Git-boom gebonden.');
  const runtime = read(root, REL.nativeRuntime), runtimeHash = native.hashFile(path.join(root, REL.nativeRuntime));
  if (attestation.statement.runtimeProofSha256 !== runtimeHash || runtime.status !== 'PASS' ||
      runtime.commit !== commit || runtime.archiveSha256 !== candidate.archiveSha256 ||
      runtime.manifestSha256 !== candidate.manifestSha256)
    throw Error('Native runtimebewijs is niet door BUILD aan exact het artifact gebonden.');
  if (!topologyProven(runtime, commit)) throw Error('Native runtimebewijs mist de echte Sentinel/trio-topologie.');
  const release = candidate.manifest.files.find(f => f.path === 'app/release-bewijs.json');
  if (!release || release.sha256 !== native.hashFile(path.join(root, REL.releaseBewijs)))
    throw Error('Native app-inhoudsbewijs wijkt af van het bevroren pakket.');
  const previousAttestation = read(root, REL.nativePreviousAttestation);
  const previous = native.verify(path.join(root, REL.nativePrevious), previousAttestation, root, previousAttestation.statement.commit);
  if (previous.archiveSha256 === candidate.archiveSha256) throw Error('Dezelfde artifact herstarten is geen rollback.');
  const rollback = read(root, REL.nativeRollback), rollbackHash = native.hashFile(path.join(root, REL.nativeRollback));
  const external = require('../../server/config/external-release').controleerReleaseRoot(root, commit);
  if (!external.ok || !external.bewijsBestanden.some(b => b.controle === 'deploymentRollback' && b.sha256 === rollbackHash))
    throw Error('Native rollbackbytes zijn niet in het bevoegde externe dossier beoordeeld.');
  const phases = ['previous-baseline', 'candidate-mutation', 'rollback-previous', 'schema-integrity', 'candidate-again'];
  if (rollback.schema !== 'rtg-native-rollback-v1' || rollback.status !== 'PASS' || rollback.commit !== commit ||
      rollback.archiveSha256 !== candidate.archiveSha256 || rollback.previousSha256 !== previous.archiveSha256 ||
      !topologyProven(rollback, commit) || !topologyProven(rollback, previous.manifest.commit) ||
      !phases.every(name => rollback.steps?.some(s => s.name === name && s.status === 'PASS')) ||
      rollback.dataPreserved !== true || rollback.previousKnownGood !== true)
    throw Error('Native rollback mist artifact-, schema- of databehoudbewijs.');
  const hashes = Object.fromEntries(Object.entries(REL).map(([name, rel]) => [name, native.hashFile(path.join(root, rel))]));
  return { ok:true, soort:'native', commit, bewijsSha256:native.digest(canoniek(hashes)),
    artifact:{ digest:'sha256:' + candidate.archiveSha256, manifestSha256:candidate.manifestSha256,
      buildId:candidate.manifest.buildId, platform:candidate.manifest.platform, arch:candidate.manifest.arch,
      runtimeProofSha256:runtimeHash, attestationSha256:hashes.nativeAttestation },
    rollback:{ previousCommit:previous.manifest.commit, previousDigest:'sha256:' + previous.archiveSha256,
      proofSha256:rollbackHash, externalEvidenceBound:true } };
}
function geldig(k) {
  const hash = v => /^[a-f0-9]{64}$/.test(String(v || ''));
  const id = v => /^sha256:[a-f0-9]{64}$/.test(String(v || ''));
  return !!k && k.soort === 'native' && k.artifact?.platform === 'darwin' && k.artifact?.arch === 'arm64' &&
    id(k.artifact.digest) && hash(k.artifact.manifestSha256) && hash(k.artifact.runtimeProofSha256) &&
    hash(k.artifact.attestationSha256) && id(k.rollback?.previousDigest) && hash(k.rollback?.proofSha256) &&
    k.rollback.externalEvidenceBound === true && k.rollback.previousDigest !== k.artifact.digest;
}
module.exports = { REL, controleer, geldig, topologyProven };
