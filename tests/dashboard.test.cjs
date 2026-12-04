const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const core = scripts.find(s => s.includes('const RAW='));
const model = core.slice(0, core.indexOf('/* ===== Drawing ===== */'));
const cell = value => ({ formattedValue: String(value) });
const grid = rows => ({ data: [{ rowData: rows.map(r => ({ values: r.map(cell) })) }] });
function fixture() {
  const rows = [['Модуль','Этаж','Дата обхода','Помещение','Наименование','Площадь','Норма','Периметр'], ['МЧП1',1,'04.12.2026','1.15.24','Шлюз',10,6,12]];
  const contractor = ['Модуль','Этаж','Помещение','Наименование'];
  const tables = {
    'Помещения': rows,
    'Нормативы': [['Помещение','Наименование','Площадь','Норма','Проходит'], ['1.15.24','Шлюз',10,6,'Да']],
    'Бригады': [['Система','Бригада','Помещения','Комментарий']],
    'МИП-НАНО': [[...contractor,'Антибак'], ['МЧП1',1,'1.15.24','Шлюз','Готово']],
    'МОНАРТ': [[...contractor,'Черновые стены'], ['МЧП1',1,'1.15.24','Шлюз','В работе']],
    'Воздухозаборки': [['Помещение','Тип','Расход','Лицевая','Корыто','Высота','Количество']],
    'Двери': [['№','Проём','Маркировка', ...Array(15).fill(''), 'Статус монтажа']],
    'Персонал': [['Сотрудник','Должность','Раздел']]
  };
  return tables;
}
function harness({ tables = fixture(), failed = [], delayed = false } = {}) {
  let requests = 0;
  const pending = [], timeouts = [], status = { textContent: '' }, errors = [];
  const context = {
    console: { error: e => errors.push(e) },
    document: {
      getElementById: id => id === 'snap-st' ? status : null,
      createElement: () => ({ remove() {} }),
      head: { appendChild(script) {
        requests++;
        const url = new URL(script.src);
        const name = url.searchParams.get('sheet');
        const cb = url.searchParams.get('tqx').split(':')[1];
        const respond = () => {
          if (failed.includes(name)) { script.onerror(); return; }
          const [headers, ...rows] = tables[name];
          context[cb]({ status: 'ok', table: { cols: headers.map(label => ({ label })), rows: rows.map(r => ({ c: r.map(v => ({ v })) })) } });
        };
        if (delayed) pending.push(respond); else queueMicrotask(respond);
      } }
    },
    setTimeout: (f, delay) => { if(delay === 12000) timeouts.push(f); const timer = setTimeout(f, delay); if (delay > 1000) timer.unref(); return timer; },
    clearTimeout, URL, Date, Promise
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(model, context);
  return { context, dash: context.dash, status, errors, pending, timeouts, get requests() { return requests; } };
}

test('all eight sheets load and source counts reconcile with calculations', async () => {
  const h = harness();
  await h.context.__boot();
  assert.equal(h.requests, 8);
  assert.match(h.status.textContent, /Онлайн · все 8 листов/);
  const room = h.dash.data('rooms').data[0];
  assert.equal(room.antibac, 'Готово');
  assert.equal(room.walls, 'В работе');
  const sum = h.dash.data('summary').data.find(r => r.module === 'Все' && r.floor === 'Все');
  assert.equal(sum.ready_pct, 50);
  assert.equal(sum.work_pct, 50);
  assert.equal(sum.rooms, 1);
});

test('unavailable contractor preserves the entire previous snapshot and names failed sheet', async () => {
  const h = harness({ failed: ['МИП-НАНО'] });
  await h.context.__boot();
  assert.equal(h.dash.data('rooms').data.length, 58);
  assert.match(h.status.textContent, /резервные данные на 13.10.2026/);
  assert.match(h.status.textContent, /МИП-НАНО/);
  assert.doesNotMatch(h.status.textContent, /Онлайн/);
});

test('second failed refresh retains successful data and its actual timestamp', async () => {
  const failed = [], h = harness({ failed });
  await h.context.__boot();
  const before = h.dash.data('rooms').data;
  failed.push('Двери');
  await h.dash.refresh('rooms');
  assert.equal(h.dash.data('rooms').data, before);
  assert.match(h.status.textContent, /последнее полное обновление/);
  assert.match(h.status.textContent, /Двери/);
});

test('overlapping refreshes share one request batch', async () => {
  const h = harness({ delayed: true });
  const first = h.context.__boot();
  await new Promise(resolve => setImmediate(resolve));
  const second = h.dash.refresh('rooms');
  const third = h.dash.refresh('rooms');
  assert.equal(second, third);
  assert.equal(h.requests, 8);
  h.pending.forEach(f => f());
  await first; await second;
  assert.match(h.status.textContent, /Онлайн/);
});

test('timeouts retain cached data and late JSONP responses cannot commit stale data', async () => {
  const h = harness({ delayed: true });
  const boot = h.context.__boot();
  await new Promise(resolve => setImmediate(resolve));
  h.timeouts.forEach(f => f());
  await boot;
  assert.equal(h.dash.data('rooms').data.length, 58);
  assert.doesNotThrow(() => h.pending.forEach(f => f()));
  assert.equal(h.dash.data('rooms').data.length, 58);
  assert.match(h.status.textContent, /Нет связи/);
});

test('duplicate room keys abort commit after parsing without corrupting cached data', async () => {
  const tables = fixture(); tables['Помещения'].push(tables['Помещения'][1]);
  const h = harness({ tables });
  await h.context.__boot();
  assert.equal(h.dash.data('rooms').data.length, 58);
  assert.match(h.status.textContent, /Повторяются номера/);
});

test('changed source schema cannot silently zero readiness', async () => {
  const tables = fixture(); tables['МИП-НАНО'][0][4] = 'переименовано';
  const h = harness({ tables });
  await h.context.__boot();
  assert.equal(h.dash.data('rooms').data.length, 58);
  assert.match(h.status.textContent, /МИП-НАНО/);
});

test('moved room columns abort refresh rather than joining the wrong identifiers', async () => {
  const tables = fixture();
  [tables['Помещения'][0][3], tables['Помещения'][0][4]] = [tables['Помещения'][0][4], tables['Помещения'][0][3]];
  const h = harness({ tables }); await h.context.__boot();
  assert.equal(h.dash.data('rooms').data.length, 58);
  assert.match(h.status.textContent, /изменена структура/);
});

test('a missing contractor room cannot vanish from the readiness denominator', async () => {
  const tables = fixture(); tables['МИП-НАНО'].pop();
  const h = harness({ tables }); await h.context.__boot();
  assert.equal(h.dash.data('rooms').data.length, 58);
  assert.match(h.status.textContent, /МИП-НАНО/);
});

test('empty source values remain missing while numeric zero remains zero', async () => {
  const h = harness(); await h.context.__boot();
  // Exercise the real registered loader with an alternate answer via the loader registry.
  let loader;
  const capture = { window: { WORKS: [] }, dash: { loader: (name, spec) => { if(name === 'airbox') loader = spec; } } };
  vm.runInNewContext(core.slice(core.indexOf("dash.loader('airbox'"), core.indexOf("dash.loader('norms'")), capture);
  const result = loader.fn({ answer: { values: [[], ['1.15.24','Вытяжка','','','',0,0]] } });
  assert.equal(result.rows[0].flow, null);
  assert.equal(result.rows[0].hood, 0);
  assert.equal(result.rows[0].qty, 0);
});

test('every inline script and extracted vendor script parses', () => {
  for (const script of scripts) new vm.Script(script);
  new vm.Script(fs.readFileSync(path.join(__dirname, '../assets/vendor/d3.v7.9.0.min.js'), 'utf8'));
  new vm.Script(fs.readFileSync(path.join(__dirname, '../assets/quality.js'), 'utf8'));
});
