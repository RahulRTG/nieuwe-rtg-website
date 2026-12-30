/* OPNEMEN, OPRUIMEN EN DE BELSIGNALEN; -11 gaat verder in opBelsignaal. */
  async function neemOp(){
    if (!inkomend || call || belStart) return false;
    const wie = inkomend, start = belStart = {};
    $('#callIncoming').classList.remove('open');
    belMeld();
    await haalIce();
    if (belStart !== start || inkomend !== wie) return false;
    const stream = await pakMedia(wie.video);
    if (belStart !== start || inkomend !== wie){ stopBelMedia(stream); return false; }
    belStart = null; inkomend = null;
    if (!stream){
      belUI(false);
      API.call('/api/member/call', { toKey: wie.from, kind: 'decline' }).catch(e => toast(e.message));
      return false;
    }
    const eigenaar = call = { withKey: wie.from, naam: wie.codename, video: !!wie.video, richting: 'in', pendingIce: [], stream, t0: 0 };
    $('#csLocal').srcObject = stream;
    toonGesprek(wie.codename, wie.video);
    try { await API.call('/api/member/call', { toKey: wie.from, kind: 'accept' }); return call === eigenaar; }
    catch(e){ belFout(e, eigenaar); return false; }
  }
  // deze drie knoppen waren leeg: alleen een title, en die zie je op een telefoon niet
  [['#dmBel', 'bellen'], ['#dmVideo', 'videobellen'], ['#dmBlok', 'schild']].forEach(([k, g]) => { $(k).innerHTML = RTGGlyf.svgHTML(g, { klasse: 'gl-inline ds-icoon' }); $(k).setAttribute('aria-label', $(k).title); });
  $('#ciJa').addEventListener('click', neemOp);
  $('#ciNee').addEventListener('click', () => {
    $('#callIncoming').classList.remove('open');
    if (inkomend) API.call('/api/member/call', { toKey: inkomend.from, kind: 'decline' }).catch(e => toast(e.message));
    inkomend = null; belStart = null;
    if(window.RTGAdaptiveEdgeVisual)RTGAdaptiveEdgeVisual.close();
    belMeld();
  });

  function eindeGesprek(zeggen){
    belStart = null;
    inkomend = null;
    $('#callIncoming').classList.remove('open');
    if (!call) { belUI(false); return; }
    const eigenaar = call;
    call = null;
    if (zeggen) API.call('/api/member/call', { toKey: eigenaar.withKey, kind: 'hangup' }).catch(e => toast(e.message));
    clearInterval(eigenaar.timer);
    stopBelMedia(eigenaar.stream);
    if (eigenaar.pc) eigenaar.pc.close();
    belUI(false);
  }
  $('#csWeg').addEventListener('click', () => eindeGesprek(true));
  $('#csMute').addEventListener('click', () => {
    if (!call) return;
    const t = call.stream.getAudioTracks()[0]; if (!t) return;
    t.enabled = !t.enabled;
    $('#csMute').classList.toggle('dicht', !t.enabled);
    $('#csMute').setAttribute('aria-pressed', String(!t.enabled));
    belMeld();
  });
  $('#csCam').addEventListener('click', () => {
    if (!call) return;
    const t = call.stream.getVideoTracks()[0]; if (!t) return;
    t.enabled = !t.enabled;
    $('#csCam').classList.toggle('dicht', !t.enabled);
    $('#csCam').setAttribute('aria-pressed', String(!t.enabled));
    belMeld();
  });
  window.addEventListener('pagehide', () => eindeGesprek(false));
  window.addEventListener('rtg-call-action', e => {
    if (!call) return;
    const action = e.detail && e.detail.action;
    if (action !== 'minimize' && action !== 'show') return;
    // Verkleinen wijzigt uitsluitend de presentatie, nooit de mediastreams.
    $('#callScreen').classList.toggle('open', action === 'show'); belMeld();
  });
  async function flushIce(eigenaar){
    if (call !== eigenaar || !eigenaar.pc || !eigenaar.pc.remoteDescription) return;
    for (const c of eigenaar.pendingIce.splice(0)) {
      if (call !== eigenaar) return;
      await eigenaar.pc.addIceCandidate(c);
    }
  }
  async function opBelsignaal(d){
    if (d.kind === 'ring'){
      if (call || belStart || inkomend){ API.call('/api/member/call', { toKey: d.from, kind: 'busy' }).catch(e => toast(e.message)); return; }
      inkomend = { from: d.from, codename: d.codename, video: d.video };
      $('#ciAv').textContent = initCN(d.codename);
      $('#ciNaam').textContent = d.codename;
      $('#ciSoort').textContent = d.video ? T('sal.videogesprek','Videogesprek') : T('sal.spraakoproep','Spraakoproep');
      $('#callIncoming').classList.add('open');
      belMeld();
      const wie = inkomend; toonRand({kind:'incoming-call',name:d.codename}, () => inkomend === wie);
      return;
    }
    if (d.kind === 'hangup' && inkomend && d.from === inkomend.from){ eindeGesprek(false); return; }
    if (!call || d.from !== call.withKey) return;
    const eigenaar = call;
    try {
