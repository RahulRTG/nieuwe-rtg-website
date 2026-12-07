/* DE LIVE-VERBINDING EN DE DOORGIFTE NAAR DE DYNAMISCHE EDGE. */
    if (d.kind === 'accept'){
      const pc = maakPc();
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      API.call('/api/member/call', { toKey: call.withKey, kind: 'offer', payload: offer }).catch(()=>{});
    } else if (d.kind === 'offer'){
      const pc = maakPc();
      await pc.setRemoteDescription(d.payload);
      await flushIce();
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      API.call('/api/member/call', { toKey: call.withKey, kind: 'answer', payload: answer }).catch(()=>{});
    } else if (d.kind === 'answer'){
      await call.pc.setRemoteDescription(d.payload);
      await flushIce();
    } else if (d.kind === 'ice'){
      if (call.pc && call.pc.remoteDescription) { try { await call.pc.addIceCandidate(d.payload); } catch(e){} }
      else call.pendingIce.push(d.payload);
    } else if (d.kind === 'tekst'){
      const m = csBaan();
      if (m && d.payload && d.payload.r) m.voed(d.payload.r, { wie: d.codename, bron: 'mens' });
    } else if (d.kind === 'hangup' || d.kind === 'decline' || d.kind === 'busy'){
      toast(d.kind === 'busy' ? T('sal.bezet','In gesprek.') : d.kind === 'decline' ? T('sal.geweigerd','Oproep geweigerd.') : T('sal.opgehangen','Gesprek beëindigd.'));
      eindeGesprek(false);
    }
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
    bel: (key, naam, video) => snelBel(key, naam, video),
    snap: key => snapKies(key)
  };

  /* ---- het salongesprek: jouw Rahul kletst met die van je vriend ----

     Een gimmick, en zo staat het er ook. De knop zit in de kop van de DM,
     want daar zit je al met precies die ene persoon.

     Twee dingen die hier bewust in het scherm staan en niet alleen in de
     server: de schakelaar (standaard uit) en de zin dat alle plekken
     verzonnen zijn. Wie niet weet dat er iets over zijn dag verteld wordt,
     heeft geen keuze gemaakt, en dan is "aan" geen toestemming. */
  let kletsAan = false;

  async function kletsLaad(){
    try {
      const d = await API.call('/api/klets', {});
      kletsAan = !!d.aan;
      return d;
    } catch(e){ return { aan: false, gesprekken: [], uitleg: '' }; }
  }

  function kletsTekenLeeg(d){
    $('#kletsBody').innerHTML =
      '<p class="stil" style="font-size:.82rem;color:var(--soft);line-height:1.6;">' + escT(d.uitleg || '') + '</p>' +
      '<label style="display:flex;gap:.6rem;align-items:flex-start;margin:0.75rem 0;font-size:.85rem;">' +
        '<input class="h-mt20" type="checkbox" id="kletsSchakel"' + (kletsAan ? ' checked' : '') + '>' +
        '<span>Rahul mag met de Rahul van mijn vrienden kletsen over hoe mijn dag was.' +
        '<br><span style="color:var(--soft);font-size:.78rem;">Uit te zetten wanneer je wilt. Zolang het uit staat, gebeurt er niets.</span></span>' +
      '</label>' +
      '<button class="knop" id="kletsGo"' + (kletsAan ? '' : ' disabled') + '>Laat ze kletsen</button>' +
      (d.gesprekken && d.gesprekken.length
        ? '<div class="s-j1o3rf">' +
          d.gesprekken.slice(0, 8).map(g =>
            '<button class="klets-eerder" data-klets="' + escT(g.id) + '" style="display:block;width:100%;text-align:left;background:none;border:0;color:inherit;padding:.5rem 0;font:inherit;cursor:pointer;">' +
            '<b class="s-13g16je">' + escT(g.metCodenaam) + '</b>' +
            '<span style="display:block;font-size:.82rem;color:var(--soft);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escT(g.eerste) + '</span></button>'
          ).join('') + '</div>'
        : '');
    const schakel = $('#kletsSchakel');
    if (schakel) schakel.addEventListener('change', async () => {
      try { const r = await API.call('/api/klets/zet', { aan: schakel.checked }); kletsAan = !!r.aan; $('#kletsGo').disabled = !kletsAan; }
      catch(e){ toast(e.message); schakel.checked = kletsAan; }
    });
    const go = $('#kletsGo');
    if (go) go.addEventListener('click', kletsStart);
    $('#kletsBody').querySelectorAll('[data-klets]').forEach(b => b.addEventListener('click', async () => {
      try { kletsToon(await API.call('/api/klets/gesprek', { id: b.dataset.klets })); } catch(e){ toast(e.message); }
    }));
  }

  function kletsToon(g){
    if (g.handmatig && g.werkkaart) {
      const kaart = g.werkkaart;
      const velden = (kaart.velden || []).map(v => '<li><b>' + escT(v.label) + '</b>' + (v.verplicht ? ' · nodig' : '') +
        (v.uitleg ? '<br><span style="color:var(--soft);">' + escT(v.uitleg) + '</span>' : '') + '</li>').join('');
      const volgende = (kaart.volgende || []).map(v => escT(v.label)).join(' · ');
      $('#kletsBody').innerHTML = '<div class="klets-draad"><div class="dm-m mine"><b>AI-vrije werkkaart · handmatig</b><br>' +
        escT(kaart.beperking || 'Er is geen gesprek aangemaakt.') + (velden ? '<ul>' + velden + '</ul>' : '') +
        (volgende ? '<span style="color:var(--soft);">Volgende stap: ' + volgende + '</span>' : '') + '</div></div>' +
        '<p class="s-1bpjqct">Herkomst: handmatige kaart · niets gedeeld of bewaard.</p><button class="knop h-mt70" id="kletsTerug">Terug</button>';
      const terug = $('#kletsTerug');
      if (terug) terug.addEventListener('click', async () => kletsTekenLeeg(await kletsLaad()));
      return;
    }
    $('#kletsBody').innerHTML =
      '<div class="klets-draad">' + (g.beurten || []).map(b =>
        '<div class="dm-m' + (b.mij ? ' mine' : '') + '">' + escT(b.tekst) + '</div>').join('') + '</div>' +
      '<p class="s-1bpjqct">' + escT(g.noot || '') +
      (g.echt ? '' : ' Herkomst: ouder automatisch gesprek; vrije AI is niet actief.') + '</p>' +
      '<button class="knop h-mt70" id="kletsTerug">Terug</button>';
    const t = $('#kletsTerug');
    if (t) t.addEventListener('click', async () => kletsTekenLeeg(await kletsLaad()));
  }

  async function kletsStart(){
    if (!dmWith) return;
    const go = $('#kletsGo');
    if (go) { go.disabled = true; go.textContent = 'Ze zijn bezig...'; }
    try { kletsToon(await API.call('/api/klets/start', { vriend: dmWith })); }
    catch(e){ toast(e.message); if (go) { go.disabled = false; go.textContent = 'Laat ze kletsen'; } }
  }

  async function kletsOpen(){
    if (!dmWith) return;
    $('#kletsNaam').textContent = dmNaam || '';
    $('#klets-sheet').classList.add('open'); $('#klets-scrim').classList.add('open');
    $('#kletsBody').innerHTML = '<p class="s-1eltjr2">Laden...</p>';
    kletsTekenLeeg(await kletsLaad());
  }
  const kletsDicht = () => { $('#klets-sheet').classList.remove('open'); $('#klets-scrim').classList.remove('open'); };
  if ($('#dmKlets')) $('#dmKlets').addEventListener('click', kletsOpen);
  if ($('#kletsClose')) $('#kletsClose').addEventListener('click', kletsDicht);
  if ($('#klets-scrim')) $('#klets-scrim').addEventListener('click', kletsDicht);
