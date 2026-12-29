/* DE LIVE-VERBINDING EN DE DOORGIFTE NAAR DE DYNAMISCHE EDGE. */
    if (d.kind === 'accept'){
      if (eigenaar.pc || eigenaar.richting !== 'uit') return;
      const pc = maakPc();
      const offer = await pc.createOffer();
      if (call !== eigenaar) return;
      await pc.setLocalDescription(offer);
      if (call !== eigenaar) return;
      await API.call('/api/member/call', { toKey: eigenaar.withKey, kind: 'offer', payload: offer });
    } else if (d.kind === 'offer'){
      if (eigenaar.pc || eigenaar.richting !== 'in') return;
      const pc = maakPc();
      await pc.setRemoteDescription(d.payload);
      if (call !== eigenaar) return;
      await flushIce(eigenaar);
      if (call !== eigenaar) return;
      const answer = await pc.createAnswer();
      if (call !== eigenaar) return;
      await pc.setLocalDescription(answer);
      if (call !== eigenaar) return;
      await API.call('/api/member/call', { toKey: eigenaar.withKey, kind: 'answer', payload: answer });
    } else if (d.kind === 'answer'){
      if (!eigenaar.pc || eigenaar.richting !== 'uit') return;
      await eigenaar.pc.setRemoteDescription(d.payload);
      await flushIce(eigenaar);
    } else if (d.kind === 'ice'){
      if (eigenaar.pc && eigenaar.pc.remoteDescription) await eigenaar.pc.addIceCandidate(d.payload);
      else eigenaar.pendingIce.push(d.payload);
    } else if (d.kind === 'tekst'){
      const m = csBaan();
      if (m && d.payload && d.payload.r) m.voed(d.payload.r, { wie: d.codename, bron: 'mens' });
    } else if (d.kind === 'hangup' || d.kind === 'decline' || d.kind === 'busy'){
      toast(d.kind === 'busy' ? T('sal.bezet','In gesprek.') : d.kind === 'decline' ? T('sal.geweigerd','Oproep geweigerd.') : T('sal.opgehangen','Gesprek beëindigd.'));
      eindeGesprek(false);
    }
    } catch(e){ belFout(e, eigenaar); }
  }

  window.addEventListener('rtg-edge-visual-action',function(event){
    const x=event.detail||{};
    if(x.kind==='incoming-call'){if(x.action==='accept')neemOp();if(x.action==='decline')$('#ciNee').click();return;}
    if(x.kind!=='active-call'||!call)return;
    if(x.action==='decline')eindeGesprek(true);else if(x.action==='microphone')$('#csMute').click();
    else if(x.action==='speaker')$('#csRemote').muted=!$('#csRemote').muted;
  });

  function opSociaal(d){
    if (d.kind === 'request'){ toast('' + d.from + ' ' + T('sal.wilverbinden','wil verbinden')); loadSocial(); }
    else if (d.kind === 'accepted'){ toast('' + d.by + ' ' + T('sal.accepteerde','accepteerde uw verzoek')); loadSocial(); }
    else if (d.kind === 'dm'){
      if (dmWith === d.from && $('#dm-sheet').classList.contains('open')){
        const gesprek = API.call('/api/member/dm', { withKey: d.from }).catch(()=>null);
        if (d.postId == null) dmToevoegen({ from: d.from, text: d.text, post: d.post, at: d.at });
        else gesprek.then(r => {
          const lijst = (r && r.messages) || [];
          const m = lijst.slice().reverse().find(x => x.from === d.from && x.post && x.post.id === d.postId);
          dmToevoegen(m || { from: d.from, text: d.text, post: null, at: d.at });
        });
      } else {
        toast('' + d.codename + ': ' + (d.text || '↗').slice(0, 60));
        loadSocial();
      }
    }
  }


  /* seam voor de RTG OS-laag: de eigen Bellen-, Videobellen- en Snaps-apps
     openen hiermee een kiezer en starten dan direct het gesprek of de snap */
  window.RTGSocial = {
    ok: () => socialOK,
    lijst: () => (social.connections || []),
    callState: belStaat,
    bel: (key, naam, video) => beginGesprek(!!video, { key, naam }),
    // Comm (ook in de persistente Command-frame) gebruikt dezelfde eigenaar.
    // Los een codenaam alleen op binnen de actuele, toegestane connecties.
    belNaam: async (naam, video) => {
      const d = await API.call('/member/connections');
      const matches = (d.connections || []).filter(c => c.codename === naam);
      if (matches.length !== 1) throw new Error('Bellen kan alleen met een eenduidige, bestaande connectie.');
      return beginGesprek(!!video, { key: matches[0].key, naam: matches[0].codename });
    },
    snap: key => snapKies(key)
  };

  /* Een oproep die binnenkwam op een ander RTG-scherm (public/ds/edge-gesprek.js).
     Hij wordt hier de gewone inkomende oproep: opnemen blijft een eigen tik, en
     pas dan vraagt de app een microfoon. Ouder dan 45 seconden telt niet meer. */
  function neemOproepOver(){
    let o = null;
    try { o = JSON.parse(sessionStorage.getItem('rtg.edge.oproep')); sessionStorage.removeItem('rtg.edge.oproep'); } catch(e) {}
    if (!o || typeof o.from !== 'string' || !Number.isFinite(o.om)) return;
    const oud = Date.now() - o.om;
    if (oud < 0 || oud > 45000) { toast(T('sal.oproepverlopen','Deze oproep is verlopen.')); return; }
    opBelsignaal({ kind: 'ring', from: o.from, codename: String(o.codename || ''), video: !!o.video });
  }

  function belVanBerichten(){
    neemOproepOver();
    const url = new URL(location.href), naam = url.searchParams.get('bel');
    if (!naam || !API.live) return;
    const video = url.searchParams.get('video') === '1';
    url.searchParams.delete('bel'); url.searchParams.delete('video');
    history.replaceState(history.state, '', url.href);
    let intent = null;
    try { const saved = sessionStorage.getItem('rtg.comm.call-intent'); sessionStorage.removeItem('rtg.comm.call-intent'); intent = JSON.parse(saved); } catch(e) {}
    if (!intent || intent.naam !== naam || intent.video !== video || !Number.isFinite(intent.at) || Date.now() - intent.at < 0 || Date.now() - intent.at > 120000) {
      toast(T('sal.oproepnietgestart','Oproep niet gestart. Kies bellen vanuit Berichten.')); return;
    }
    window.RTGSocial.belNaam(naam, video).catch(e => toast(e.message));
  }
