  /* De stafvraag: vrije invoer naar de bestaande assistent, los van bordmutaties. */
  $('#aiStuur').addEventListener('click', async () => {
    const q = $('#aiVraag').value.trim();
    if (!q) return;
    $('#aiVraag').value = '';
    const chat = $('#aiChat');
    chat.insertAdjacentHTML('beforeend', '<div class="bb ik">' + esc(q) + '</div>');
    try {
      const r = await api('def/ai', { q });
      chat.insertAdjacentHTML('beforeend', '<div class="bb">' + esc((r.ai ? '' : 'AI-vrije werkkaart · ' + r.bron + ' · ') + r.antwoord) + '</div>');
    } catch (e) { chat.insertAdjacentHTML('beforeend', '<div class="bb">' + esc(e.message) + '</div>'); }
    chat.scrollTop = chat.scrollHeight;
  });
  $('#aiVraag').addEventListener('keydown', e => { if (e.key === 'Enter') $('#aiStuur').click(); });
