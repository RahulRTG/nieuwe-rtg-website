'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '../..');
function read(n) {
  const file = 'public/apps/app-main/app-main-' + n + '.js';
  return process.env.RTG_CALL_TEST_REF
    ? execFileSync('git', ['show', process.env.RTG_CALL_TEST_REF + ':' + file], {cwd: root, encoding: 'utf8'})
    : fs.readFileSync(path.join(root, file), 'utf8');
}
const start = read('10'), finish = read('11');
const source = start.slice(start.indexOf('  let call = null;')) + read('10a') +
  finish.slice(0, finish.indexOf('  /* ---- het salongesprek:') < 0 ? finish.length : finish.indexOf('  /* ---- het salongesprek:'));
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return {promise, resolve, reject};
}
function mediaStream(video = true) {
  const track = kind => ({kind, enabled: true, stopped: 0, stop() { this.stopped++; }});
  const tracks = [track('audio'), ...(video ? [track('video')] : [])];
  return {getTracks: () => tracks, getAudioTracks: () => tracks.filter(t => t.kind === 'audio'), getVideoTracks: () => tracks.filter(t => t.kind === 'video')};
}
function harness(options = {}) {
  const nodes = new Map(), events = {}, requests = [], mediaRequests = [], messages = [], pcs = [], streams = [];
  function node(id) {
    if (!nodes.has(id)) {
      const classes = new Set(), listeners = {};
      nodes.set(id, {style: {}, attrs: {}, srcObject: null, textContent: '', muted: false,
        classList: {add: k => classes.add(k), remove: k => classes.delete(k), contains: k => classes.has(k), toggle(k, on) { const yes = on === undefined ? !classes.has(k) : on; if (yes) classes.add(k); else classes.delete(k); }},
        setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(k, fn) { listeners[k] = fn; }, appendChild() {},
        click() { return listeners.click && listeners.click(); }});
    }
    return nodes.get(id);
  }
  class Peer {
    constructor() { this.connectionState = 'new'; this.closed = 0; pcs.push(this); }
    addTrack() {}
    async createOffer() { if (options.offerError) throw new Error('Aanbod mislukt'); return {type: 'offer'}; }
    async createAnswer() { return {type: 'answer'}; }
    async setLocalDescription(d) { this.localDescription = d; }
    async setRemoteDescription(d) { this.remoteDescription = d; }
    async addIceCandidate() { if (options.iceError) throw new Error('ICE mislukt'); }
    close() { this.closed++; this.connectionState = 'closed'; if (this.onconnectionstatechange) this.onconnectionstatechange(); }
  }
  const context = {console, URL, Date, Promise, CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } }, setInterval: () => 1, clearInterval() {}, setTimeout() {},
    sessionStorage: new class { constructor() { this.values = new Map(); } getItem(k) { return this.values.get(k) || null; } setItem(k,v) { this.values.set(k,v); } removeItem(k) { this.values.delete(k); } },
    $: node, dmWith: 'first', dmNaam: 'Eerste', socialOK: true, social: {connections: []},
    T: (key, fallback) => fallback, initCN: name => name.slice(0, 2), toast: text => messages.push(text),
    RTCPeerConnection: Peer,
    RTGMedia: {async vraag(constraints) {
      mediaRequests.push(JSON.parse(JSON.stringify(constraints)));
      if (options.media) return options.media(constraints);
      const stream = mediaStream(!!constraints.video); streams.push(stream); return stream;
    }},
    API: {live: true, async call(url, body) {
      requests.push({url, body});
      if (options.api) { const answer = options.api(url, body); if (answer !== undefined) return answer; }
      if (url === '/api/ice') return {iceServers: []};
      if (url === '/member/connections') return {connections: [{key: 'first', codename: 'Eerste'}]};
      return {};
    }},
    location: {href: options.href || 'https://rtg.test/apps/app.html'},
    history: {state: null, replaceState(state, title, href) { context.location.href = href; }},
    addEventListener: (name, fn) => { events[name] = fn; },
    dispatchEvent: e => { if (events[e.type]) events[e.type](e); }
  };
  context.window = context;
  vm.runInNewContext(source + '\nglobalThis.owner={begin:beginGesprek,accept:neemOp,end:eindeGesprek,signal:opBelsignaal,query:typeof belVanBerichten==="function"?belVanBerichten:null,state:()=>call,incoming:()=>inkomend,setTarget:(key,naam)=>{dmWith=key;dmNaam=naam;}};', context);
  return {owner: context.owner, social: context.RTGSocial, context, node, events, requests, mediaRequests, messages, pcs, streams};
}
module.exports = {harness, deferred, mediaStream};
