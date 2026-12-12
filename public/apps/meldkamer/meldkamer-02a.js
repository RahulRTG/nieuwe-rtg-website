  /* Werkhulp: vrije vragen en de afzonderlijke vaste bordtelling. Deze
     bediening deelt alleen de bestaande API en chat; ze wijst niets toe. */
  $('#aiStuur').addEventListener('click', async () => {
    const q = $('#aiVraag').value.trim();
    if (!q) return;
    $('#aiVraag').value = '';
    const chat = $('#aiChat');
    chat.insertAdjacentHTML('beforeend', '<div class="b ik">' + esc(q) + '</div>');
    try {
      const r = await api('hulp/ai', { q });
      chat.insertAdjacentHTML('beforeend', '<div class="b">' + esc((r.ai ? '' : 'AI-vrije werkkaart · ' + r.bron + ' · ') + r.antwoord) + '</div>');
    } catch (e) { chat.insertAdjacentHTML('beforeend', '<div class="b">' + esc(e.message) + '</div>'); }
    chat.scrollTop = chat.scrollHeight;
  });
  $('#aiVraag').addEventListener('keydown', e => { if (e.key === 'Enter') $('#aiStuur').click(); });
  $('#aiFeiten').addEventListener('click', async () => {
    const knop = $('#aiFeiten'), chat = $('#aiChat');
    knop.disabled = true;
    const uit = document.createElement('div'); uit.className = 'b'; uit.textContent = 'Bordoverzicht ophalen…'; chat.appendChild(uit);
    try {
      const r = await api('hulp/ai', { opdracht: 'bordoverzicht' });
      uit.textContent = 'Automatisch zonder AI · bron: ' + r.bron + ' · ' + r.antwoord;
    } catch (e) { uit.textContent = e.message; }
    finally { knop.disabled = false; }
    chat.scrollTop = chat.scrollHeight;
  });
