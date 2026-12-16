/* 每日学习记录：闪卡、两个打字测验、口语练习共用。
   按天存在这台设备的浏览器里：jp-day-YYYY-MM-DD → { v:1, items:{ "<来源>|<key>": 条目 } }
   条目：{ a 来源(fc 闪卡 / ta 全部单词打字 / td 大地打字 / sp 口语), k, t:'w' 单词 | 's' 句子,
          ja, kana, zh, nw:1 当天新学, ok, bad, mine:[{a 我答的, d 题型, n 次数}], md 练习方式(c 卡片 t 打字 p 口语),
          t0 当天第一次, t1 当天最后一次, bf:1 补录的 }
   「备份与恢复」按 jp- 前缀导出，所以这些记录会一起备份。 */
(function(){
'use strict';

var PRE = 'jp-day-', KEEP = 90;
var KR = /([0-9０-９一-鿿々〆ヶ]+)\{(!?)([^}]+)\}/g;
var WEEK = '日一二三四五六';
var DIR = { zj: '看中文打日语', jz: '看日语打中文', sl: '默写', mk: '造句', sp: '口语' };

function pad(n){ return (n < 10 ? '0' : '') + n; }
function dayStr(d){ d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function dayDate(day){ var p = String(day).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function shift(day, n){ var d = dayDate(day); d.setDate(d.getDate() + n); return dayStr(d); }
function label(day){ var d = dayDate(day); return day + '（周' + WEEK[d.getDay()] + '）'; }
function clone(x){ return JSON.parse(JSON.stringify(x)); }

/* 漢字{かんじ} 记号：surface 去掉读音，reading 全部换成假名，speakText 给朗读用 */
function surface(ja){ return String(ja || '').replace(KR, '$1'); }
function reading(ja){ return String(ja || '').replace(KR, '$3'); }
function speakText(ja){ return String(ja || '').replace(KR, function(m, b, bang, r){ return bang ? r : b; }); }
function pairs(ja){ var out = []; String(ja || '').replace(KR, function(m, b, bang, r){ out.push([b, r]); return m; }); return out; }

/* ---------- 读写 ---------- */
function load(day){
  try { var j = JSON.parse(localStorage.getItem(PRE + day) || 'null'); if (j && j.items && typeof j.items === 'object') return j; } catch (e) {}
  return { v: 1, items: {} };
}
function dayKeys(){
  var out = [];
  try {
    for (var i = 0; i < localStorage.length; i++){
      var k = localStorage.key(i);
      if (k && k.indexOf(PRE) === 0 && /^\d{4}-\d\d-\d\d$/.test(k.slice(PRE.length))) out.push(k.slice(PRE.length));
    }
  } catch (e) {}
  return out.sort();
}
function store(day, j){
  if (!Object.keys(j.items).length){ try { localStorage.removeItem(PRE + day); } catch (e) {} return; }
  var s = JSON.stringify(j);
  for (var tries = 0; tries < 4; tries++){
    try { localStorage.setItem(PRE + day, s); return; }
    catch (e) {
      /* 存满了：把最早的四分之一天数删掉再试 */
      var ks = dayKeys().filter(function(d){ return d !== day; });
      if (!ks.length) return;
      ks.slice(0, Math.max(1, Math.ceil(ks.length / 4))).forEach(function(d){ try { localStorage.removeItem(PRE + d); } catch (e2) {} });
    }
  }
}
function prune(){
  var cut = shift(dayStr(), -KEEP);
  dayKeys().forEach(function(d){ if (d < cut){ try { localStorage.removeItem(PRE + d); } catch (e) {} } });
}

/* 记一笔。返回的东西交给 restore() 可以撤销这一笔。
   o: { a, k, t, ja, kana, zh, nw, res:'ok'|'bad', mine（答错时我写的；'' 表示不会）, dir, md, at, bf } */
function add(o){
  if (!o || !o.a || o.k === undefined || o.k === null) return null;
  var at = o.at || Date.now(), day = dayStr(new Date(at)), id = o.a + '|' + o.k;
  var j = load(day), had = j.items[id], prev = had ? clone(had) : null;
  var e = had || (j.items[id] = { a: o.a, k: String(o.k), t: o.t === 's' ? 's' : 'w', ja: '', zh: '', ok: 0, bad: 0, t0: at });
  if (o.ja) e.ja = String(o.ja);
  if (o.zh) e.zh = String(o.zh);
  if (o.kana && o.kana !== e.ja) e.kana = String(o.kana);
  if (o.nw) e.nw = 1;
  if (o.res === 'ok') e.ok++; else if (o.res === 'bad') e.bad++;
  if (o.mine !== undefined && o.mine !== null){
    var a = String(o.mine).slice(0, 120), d = o.dir || '';
    e.mine = e.mine || [];
    var m = e.mine.filter(function(x){ return x.a === a && x.d === d; })[0];
    if (m) m.n = (m.n || 1) + 1; else if (e.mine.length < 8) e.mine.push({ a: a, d: d });
  }
  if (o.md && (e.md || '').indexOf(o.md) < 0) e.md = (e.md || '') + o.md;
  if (o.bf){ if (!had) e.bf = 1; } else if (e.bf) delete e.bf;
  if (at < e.t0) e.t0 = at;
  e.t1 = Math.max(e.t1 || 0, at);
  store(day, j);
  return { day: day, id: id, prev: prev };
}
function restore(tok){
  if (!tok || !tok.day || !tok.id) return;
  var j = load(tok.day);
  if (tok.prev) j.items[tok.id] = tok.prev; else delete j.items[tok.id];
  store(tok.day, j);
}

/* ---------- 取出来看 ---------- */
function days(){ return dayKeys().reverse(); }
function isWrong(e){ return (e.bad || 0) > 0 || !!(e.mine && e.mine.length); }

/* 几天合在一起，同一个词（不管在哪个程序里练的）并成一条 */
function merged(dayList){
  var map = {}, out = [];
  var order = { fc: 0, td: 1, ta: 2, sp: 3 };
  (Array.isArray(dayList) ? dayList : [dayList]).forEach(function(day){
    var j = load(day);
    Object.keys(j.items).map(function(id){ return j.items[id]; })
      .sort(function(x, y){ return (order[x.a] || 0) - (order[y.a] || 0); })
      .forEach(function(e){
        if (!e || !e.ja) return;
        var s = surface(e.ja), key = e.t + '|' + s + '|' + (e.t === 's' ? '' : (e.kana || s));
        var m = map[key];
        if (!m){
          m = map[key] = { key: key, t: e.t, ja: e.ja, kana: e.kana || '', zh: e.zh || '', nw: 0, ok: 0, bad: 0, mine: [], src: [], md: '', t0: e.t0 || 0, t1: e.t1 || 0, bf: 0, days: [] };
          out.push(m);
        }
        if (!m.zh && e.zh) m.zh = e.zh;
        if (!m.kana && e.kana) m.kana = e.kana;
        if (e.nw) m.nw = 1;
        if (e.bf && e.a === 'fc') m.bf = 1;
        m.ok += e.ok || 0; m.bad += e.bad || 0;
        (e.mine || []).forEach(function(x){
          var h = m.mine.filter(function(y){ return y.a === x.a && y.d === x.d; })[0];
          if (h) h.n += x.n || 1; else m.mine.push({ a: x.a, d: x.d, n: x.n || 1 });
        });
        if (m.src.indexOf(e.a) < 0) m.src.push(e.a);
        String(e.md || '').split('').forEach(function(c){ if (m.md.indexOf(c) < 0) m.md += c; });
        if (e.t0 && (!m.t0 || e.t0 < m.t0)) m.t0 = e.t0;
        if (e.t1 && e.t1 > m.t1) m.t1 = e.t1;
        if (m.days.indexOf(day) < 0) m.days.push(day);
      });
  });
  out.forEach(function(m){ m.wrong = m.bad > 0 || m.mine.length > 0; });
  return out.sort(function(a, b){ return (a.t === b.t ? 0 : a.t === 'w' ? -1 : 1) || (a.t0 - b.t0); });
}
function count(day){ return merged([day]).length; }

/* ---------- 整理成能复制的文字 ---------- */
function lineOf(x){
  var s = surface(x.ja);
  if (x.t === 's') return s + ' ＝ ' + x.zh;
  return s + (x.kana && x.kana !== s ? '（' + x.kana + '）' : '') + ' ＝ ' + x.zh;
}
function wrongLine(x){
  var how = x.mine.length
    ? '我答的：' + x.mine.map(function(m){
        return (m.a ? '「' + m.a + '」' : '（不会）') + (m.n > 1 ? '×' + m.n : '') + (DIR[m.d] ? '（' + DIR[m.d] + '）' : '');
      }).join('、')
    : '没记住' + (x.bad > 1 ? ' ×' + x.bad : '');
  return lineOf(x) + '｜' + how + (x.nw ? '｜新学' : '');
}
function block(title, list, fn){
  if (!list.length) return [];
  var w = list.filter(function(x){ return x.t === 'w'; }), s = list.filter(function(x){ return x.t === 's'; });
  var out = ['', '■ ' + title + '（' + list.length + '）'];
  if (w.length && s.length){
    out.push('[单词]'); w.forEach(function(x){ out.push('・' + fn(x)); });
    out.push('[句子]'); s.forEach(function(x){ out.push('・' + fn(x)); });
  } else list.forEach(function(x){ out.push('・' + fn(x)); });
  return out;
}
var PROMPT = [
  '——',
  '请根据上面这份记录和我练日语口语，规则：',
  '1. 每轮 10 题，一次只出一题，等我回答了再出下一题。',
  '2. 先考答错的，再考新学的，最后才是复习过的。',
  '3. 词题：给我中文，我说日语词。句题：给一个很短的中文句子，或者用日语问我一个问题，我回答时必须用上目标词，说一句短的就行。',
  '4. 我是用语音输入回答的，可能有识别出来的错字，同音的错字不算错。',
  '5. 每题只纠关键错误，不展开讲。',
  '6. 一轮结束后列出这轮我错的词。'
].join('\n');

/* opts: { nw 新学, rv 复习, wr 答错和我的错误答案, prompt 附口语练习说明 }，不传就全要 */
function text(dayList, opts){
  opts = opts || {};
  var on = function(k){ return opts[k] !== false; };
  var list = (Array.isArray(dayList) ? dayList : [dayList]).slice().sort();
  var parts = [], any = false;
  list.forEach(function(day){
    var all = merged([day]);
    var W = all.filter(function(x){ return x.wrong; });
    var N = all.filter(function(x){ return x.nw && !(on('wr') && x.wrong); });
    var R = all.filter(function(x){ return !x.nw && !(on('wr') && x.wrong); });
    var nNew = all.filter(function(x){ return x.nw; }).length;
    var head = '【日语学习记录】' + label(day);
    if (!all.length){ parts.push(head + '\n这天没有记录。'); return; }
    var lines = [head, '一共练了 ' + all.length + ' 个：新学 ' + nNew + '｜复习 ' + (all.length - nNew) + '｜答错或没记住 ' + W.length];
    if (all.some(function(x){ return x.bf; })) lines.push('＊这天有一部分是事后补录的，闪卡里分不出新学还是复习，都算在复习里。');
    var body = [];
    if (on('wr')) body = body.concat(block('答错或没记住的', W, wrongLine));
    if (on('nw')) body = body.concat(block('新学的', N, lineOf));
    if (on('rv')) body = body.concat(block('复习过的', R, lineOf));
    if (body.length) any = true; else body = ['', '（选中的几类里这天没有内容）'];
    parts.push(lines.concat(body).join('\n'));
  });
  var out = parts.join('\n\n');
  if (on('prompt') && any) out += '\n\n' + PROMPT;
  return out;
}

/* ---------- 补录：这个功能上线之前的几天 ----------
   闪卡的错题、两个打字测验最近的答题记录里本来就带时间，能补回来。只跑一次。 */
function lsJson(k){ try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function backfill(){
  var FLAG = 'jp-daylog-bf1';
  try { if (localStorage.getItem(FLAG)) return Promise.resolve(); localStorage.setItem(FLAG, String(Date.now())); } catch (e) { return Promise.resolve(); }
  var since = Date.now() - 30 * 86400000;
  try {
    (lsJson('jp-mistakes-v1') || []).forEach(function(m){
      if (!m || !m.key || !m.t || m.t < since) return;
      var word = m.kind === 'word';
      add({ a: 'fc', k: m.key, t: word ? 'w' : 's',
        ja: word ? (m.word || m.key.slice(2)) : m.key.slice(m.key.indexOf('|') + 1),
        kana: word ? m.answer : '', zh: m.prompt || '',
        res: 'bad', mine: m.mine || '', dir: word ? 'sl' : 'mk', md: 't', at: m.t, bf: 1 });
    });
  } catch (e) {}
  var jobs = [['dc-', 'td', 'data/typing-daichi-lessons.json'], ['all-', 'ta', 'data/typing-all-lessons.json']].map(function(c){
    var prog = lsJson(c[0] + 'vq-progress');
    if (!prog || !Array.isArray(prog.log) || !prog.log.length) return Promise.resolve();
    return fetch(c[2], { cache: 'no-cache' }).then(function(r){ return r.ok ? r.json() : {}; }).catch(function(){ return {}; }).then(function(base){
      var L = Object.assign({}, base, lsJson(c[0] + 'vq-lessons') || {}), byId = {};
      Object.keys(L).forEach(function(n){ ((L[n] || {}).words || []).forEach(function(w){ if (w && w.id) byId[w.id] = w; }); });
      prog.log.forEach(function(x){
        var w = x && byId[x.w];
        if (!w || !x.t || x.t < since) return;
        var zh = Array.isArray(w.zh) ? w.zh.join('／') : (w.zh || '');
        add({ a: c[1], k: w.id, t: 'w', ja: w.kanji || w.kana, kana: w.kana, zh: zh,
          res: x.ok ? 'ok' : 'bad', mine: x.ok ? undefined : (x.a || ''), dir: x.d, md: 't', at: x.t, bf: 1 });
      });
    });
  });
  return Promise.all(jobs).catch(function(){});
}

window.DAYLOG = {
  add: add, restore: restore, days: days, load: load, merged: merged, count: count, text: text,
  today: function(){ return dayStr(); }, dayStr: dayStr, shift: shift, label: label,
  surface: surface, reading: reading, speakText: speakText, pairs: pairs, isWrong: isWrong,
  backfill: backfill, ready: null, DIR: DIR, PROMPT: PROMPT
};
try { prune(); } catch (e) {}
window.DAYLOG.ready = backfill();
})();
