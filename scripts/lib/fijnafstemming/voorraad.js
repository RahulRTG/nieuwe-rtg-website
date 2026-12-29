/* DE VOORRAAD TRAININGSVOORBEELDEN: lezen, schrijven, keuren en splitsen.

   Eén JSONL-bestand (finetune/voorbeelden.jsonl), één voorbeeld per regel, in
   git: zo is elke keuring een commit en is terug te vinden wie wat goedkeurde.

   DE KEURING HANGT AAN DE INHOUD. Een goedkeuring bewaart de hash van pas en
   berichten. Wordt het voorbeeld daarna gewijzigd, dan klopt de hash niet meer
   en telt de keuring niet: de export laat het voorbeeld weg en zegt waarom.
   Anders keurt iemand een tekst en traint het model op een andere. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { keurVoorbeeld } = require('./poort');

const WORTEL = path.join(__dirname, '..', '..', '..');
const VOORRAAD = path.join(WORTEL, 'finetune', 'voorbeelden.jsonl');

function inhoudHash(vb) {
  return crypto.createHash('sha256').update(JSON.stringify({ pas: vb.pas, messages: vb.messages })).digest('hex');
}

function lees(bestand) {
  const p = bestand || VOORRAAD;
  if (!fs.existsSync(p)) return [];
  return fs.readFileSync(p, 'utf8').split('\n').filter(r => r.trim()).map((r, i) => {
    try { return JSON.parse(r); } catch (e) { throw new Error(path.basename(p) + ' regel ' + (i + 1) + ' is geen geldige JSON.'); }
  });
}

function schrijf(lijst, bestand) {
  const p = bestand || VOORRAAD;
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, lijst.map(v => JSON.stringify(v)).join('\n') + (lijst.length ? '\n' : ''));
}

/* Waarom telt dit voorbeeld (niet) mee voor training? null = het telt mee. */
function waaromNiet(vb) {
  if (!vb || vb.status !== 'goedgekeurd') return 'niet goedgekeurd (' + ((vb && vb.status) || 'zonder status') + ')';
  const k = vb.keuring || {};
  if (!k.door || !k.op) return 'goedgekeurd zonder keurder of datum';
  if (k.hash !== inhoudHash(vb)) return 'na de keuring gewijzigd; opnieuw keuren';
  const bev = keurVoorbeeld(vb);
  if (bev.length) return 'de poort vindt: ' + bev.map(b => b.code).join(', ');
  return null;
}

function keur(vb, { door, op, akkoord, reden }) {
  if (!door || !String(door).trim()) throw new Error('Een keuring heeft een keurder nodig (--door).');
  const bev = keurVoorbeeld(vb);
  if (akkoord && bev.length) throw new Error('De poort vindt ' + bev.map(b => b.code).join(', ') + '; dit voorbeeld kan niet worden goedgekeurd. Pas het eerst aan.');
  return Object.assign({}, vb, { status: akkoord ? 'goedgekeurd' : 'afgewezen',
    keuring: { door: String(door).trim(), op: op || new Date().toISOString().slice(0, 10), hash: inhoudHash(vb), reden: reden || undefined } });
}

/* Vaste splitsing op de id: hetzelfde voorbeeld valt altijd in hetzelfde deel,
   ook als er voorbeelden bijkomen. Zo lekt de toetsset nooit de training in. */
function inToets(id, deel) {
  const h = crypto.createHash('sha256').update(String(id)).digest();
  return h.readUInt32BE(0) / 0x100000000 < (deel == null ? 0.1 : deel);
}

module.exports = { VOORRAAD, inhoudHash, lees, schrijf, waaromNiet, keur, inToets };
