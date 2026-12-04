/* Data coverage is separate from construction completion. */
(function () {
  const el = (tag, text) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    return node;
  };
  const status = document.getElementById('snap-st');
  if (status) { status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite'); }
  const overview = document.getElementById('overview');
  if (!overview) return;
  const box = el('section');
  box.className = 'io-doors';
  box.id = 'data-quality';
  box.setAttribute('aria-label', 'Полнота данных и источники');
  overview.append(box);

  function render() {
    const systems = dash.data('by_system'), doors = dash.data('doors');
    if (systems.status !== 'ok') return;
    const rows = systems.data.filter(r => r.module === 'Все' && r.floor === 'Все');
    const measured = rows.filter(r => r.applicable > 0).length;
    box.replaceChildren();
    const head = el('div'); head.className = 'io-doors-h';
    head.append(el('b', 'Полнота данных'), el('span', 'Статусы заполнены по ' + measured + ' из ' + rows.length + ' разделов'));
    box.append(head);
    const note = el('p', 'Процент готовности рассчитан только по заполненным статусам. Пустые ячейки и «Не предусмотрено» исключены; это не процент завершения всего объекта.');
    note.className = 'io-doors-n'; box.append(note);
    if (doors.status === 'ok') {
      const missing = doors.data.filter(r => r.span && !r.status).length;
      if (missing) {
        const warning = el('p', 'Без статуса монтажа: ' + missing + ' дверных проёмов. Серый цвет на схеме означает отсутствие статуса.');
        warning.className = 'io-doors-n'; box.append(warning);
      }
    }
    const links = el('div'); links.className = 'io-source-links';
    [
      ['Таблица контроля', 'https://docs.google.com/spreadsheets/d/14pFfwDoLxvkQuQzyZ_8Ydj7DyjbhARkbJvU-Gl-OSwM/edit'],
      ['Фото и документы', 'https://drive.google.com/drive/folders/1nRCv1QHH1r4VHLI0nMeXHUj7aNl3T4RZ'],
      ['Заявка №5: окна и панели', 'https://docs.google.com/spreadsheets/d/1z0yhM3HfiJldvVvtUlJstXUVQhfGV0d_/edit']
    ].forEach(([title, url]) => {
      const a = el('a', title); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; links.append(a);
    });
    box.append(links);
  }
  const style = el('style', '.io-source-links{display:flex;flex-wrap:wrap;gap:12px 24px;padding-top:12px}.io-source-links a{color:var(--blue,#1685d1);text-decoration:underline;text-underline-offset:3px}#data-quality p{max-width:90ch;line-height:1.55}#snap-st{white-space:normal;overflow-wrap:anywhere;max-width:44ch}');
  document.head.append(style);
  dash.onData(render);
  render();
})();
