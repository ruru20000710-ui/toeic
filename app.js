/* 多益 700 衝刺 — static site, progress kept in this browser (localStorage). */
(() => {
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addD = (s, k) => { const d = parseD(s); d.setDate(d.getDate() + k); return ymd(d); };
const diffD = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
const WK = '日一二三四五六';
const fmtD = s => { const d = parseD(s); return (d.getMonth() + 1) + '/' + d.getDate() + '（' + WK[d.getDay()] + '）'; };
const short = s => { const d = parseD(s); return (d.getMonth() + 1) + '/' + d.getDate(); };
const TODAY = ymd(new Date());
const L = 'ABCD';
const PARTN = {2:'Part 2 應答問題',5:'Part 5 句子填空',6:'Part 6 段落填空',7:'Part 7 閱讀理解'};
const KEY = 'toeic700-site-v1';

/* ---------- state ---------- */
const S = { bank: [], view: 'today', n: 1, hideZh: false, retry: null, wbAns: {}, show: {}, q: '', filter: 'all', pv: null, msg: '' };
let P = load();
function load() {
  let p = {};
  try { p = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
  if (!p.start) p.start = TODAY;
  return migrate(p);
}
/* plan 2: one day = 3 old lessons. Old day n, question qK -> day ceil(n/3), question LnqK. */
function migrate(p) {
  p.prog = p.prog || {};
  if (p.plan === 2) return p;
  const out = {};
  for (const [n, o] of Object.entries(p.prog)) {
    const t = out[Math.ceil(n / 3)] || (out[Math.ceil(n / 3)] = { answers: {}, known: [] });
    for (const [id, r] of Object.entries(o.answers || {})) t.answers['L' + n + id] = r;
    t.known = [...new Set([...t.known, ...(o.known || [])])];
  }
  p.prog = out; p.plan = 2;
  return p;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) { S.msg = '這個瀏覽器無法儲存進度（可能是私密瀏覽模式）。'; } }
const prog = n => P.prog[n] || (P.prog[n] = { answers: {}, known: [] });
const dateOf = n => addD(P.start, n - 1);
const todayN = () => diffD(P.start, TODAY) + 1;
const day = n => S.bank[n - 1];
/* study target: P.until is a date picked by the user; without it the target is the end of the bank */
const goalN = () => P.until ? Math.max(1, diffD(P.start, P.until) + 1) : S.bank.length;
const lackN = () => Math.max(0, goalN() - S.bank.length);
const askText = () => { const k = lackN(), d = day(1); return `補題庫到 Day ${goalN()}（${P.until}）。目前到 Day ${S.bank.length}，還差 ${k} 天：${k * d.words.length} 個單字、${k * d.grammar.length} 個文法。`; };
const gTitles = d => d.grammar.map(g => g.title.replace(/（.*?）/g, '').trim());

/* ---------- speech ---------- */
let voice = null;
function pickVoice() {
  try {
    const vs = speechSynthesis.getVoices();
    voice = vs.find(v => /en[-_]US/i.test(v.lang) && /google|samantha|aria|jenny|natural/i.test(v.name)) || vs.find(v => /en[-_]US/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null;
  } catch (e) {}
}
const canSpeak = () => 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
if (canSpeak()) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function say(lines, rate) {
  if (!canSpeak()) { S.msg = '這個瀏覽器不支援語音，請點「查字典・真人發音」收聽。'; render(); return; }
  speechSynthesis.cancel();
  lines.forEach(t => { const u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; if (voice) u.voice = voice; u.rate = rate || 0.95; speechSynthesis.speak(u); });
}

/* ---------- helpers ---------- */
function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function perm(n, seed) { const a = [...Array(n).keys()]; let x = seed || 1; for (let i = n - 1; i > 0; i--) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; const j = x % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const pct = (c, a) => a ? Math.round(c / a * 100) : 0;
function dayStats(n) { const d = day(n); const A = prog(n).answers; let a = 0, c = 0; d.qs.forEach(q => { const r = A[q.id]; if (r) { a++; if (r.ok) c++; } }); return { a, c, t: d.qs.length }; }
const unlocked = () => Math.min(Math.max(todayN(), 1), S.bank.length);
function allStats() {
  let a = 0, c = 0, words = 0, known = 0; const part = {};
  for (let n = 1; n <= unlocked(); n++) {
    const d = day(n), p = P.prog[n]; words += d.words.length; if (!p) continue; known += p.known.length;
    d.qs.forEach(q => { const r = p.answers[q.id]; if (!r) return; a++; if (r.ok) c++; const x = part[q.part] || (part[q.part] = { a: 0, c: 0 }); x.a++; if (r.ok) x.c++; });
  }
  let streak = 0, s = TODAY; const act = d => { const n = diffD(P.start, d) + 1; return P.prog[n] && Object.keys(P.prog[n].answers).length; };
  if (!act(s)) s = addD(s, -1);
  while (act(s)) { streak++; s = addD(s, -1); }
  return { a, c, words, known, part, streak };
}
function wrongList() {
  const out = [];
  for (let n = unlocked(); n >= 1; n--) { const p = P.prog[n]; if (!p) continue; day(n).qs.forEach(q => { const r = p.answers[q.id]; if (r && !r.ok && !r.fixed) out.push([n, q]); }); }
  return out;
}
const ICON = {
  today: '<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>',
  words: '<path d="M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z"/><path d="M8 9h8M8 13h6"/>',
  grammar: '<path d="M4 19V5l8 3 8-3v14l-8 3z"/><path d="M12 8v14"/>',
  quiz: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>',
  preview: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M12 13l3 2-3 2"/>',
  review: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  stats: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'
};
const svg = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
const spk = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M19 5.5a9 9 0 0 1 0 13"/></svg>';
const TABS = [['today','今日'],['words','單字'],['grammar','文法'],['quiz','測驗'],['preview','預習'],['review','複習'],['stats','進度']];

/* ---------- render ---------- */
function render() {
  $('#tabs').innerHTML = TABS.map(([k, l]) => `<button data-act="tab" data-v="${k}" ${S.view === k ? 'aria-current="page"' : ''}>${svg(k)}${l}</button>`).join('');
  if (P.exam) { const left = diffD(TODAY, P.exam); $('#cd').innerHTML = (left >= 0 ? left : '—') + '<span>天後考試</span>'; }
  else $('#cd').innerHTML = '設定<span>考試日期</span>';
  const tn = todayN();
  $('#sub').textContent = fmtD(TODAY) + (tn >= 1 && tn <= S.bank.length ? '・Day ' + tn : '');
  $('#ban').innerHTML = S.n !== unlocked() && ['today','words','grammar','quiz'].includes(S.view)
    ? `<div class="banner"><div class="wrap"><span>正在複習 ${esc(fmtD(dateOf(S.n)))}・Day ${S.n}</span><button class="btn sm alt" data-act="gotoday">回到今天</button></div></div>` : '';
  let h = '';
  if (!S.bank.length) h = '<p class="note">題庫載入失敗，請檢查網路後重新整理。</p>';
  else if (S.view === 'today') h = vToday();
  else if (S.view === 'words') h = vWords(S.n);
  else if (S.view === 'grammar') h = grams(S.n, '文法課', true);
  else if (S.view === 'quiz') h = vQuiz(S.n);
  else if (S.view === 'preview') h = vPreview();
  else if (S.view === 'review') h = vReview();
  else if (S.view === 'stats') h = vStats();
  $('#app').innerHTML = (S.msg ? `<p class="msg" role="status">${esc(S.msg)}</p>` : '') + h;
  if (S.view === 'review') drawResults();
}

function vToday() {
  const tn = todayN();
  if (tn > S.bank.length) {
    return `<section class="hero"><div class="a"><div class="day">${esc(fmtD(TODAY))}</div><h2>題庫已經用完了</h2><p>目前題庫有 ${S.bank.length} 天，都已經解鎖。回到 Claude 的對話說「補題庫」，新的一批就會加進網站。</p><div class="acts"><button class="btn" data-act="tab" data-v="review">複習之前的內容</button></div></div></section>`;
  }
  const n = S.n, d = day(n), st = dayStats(n), kn = prog(n).known.length, isT = n === unlocked();
  const left = S.bank.length - unlocked();
  return `<section class="hero"><div class="a"><div class="day">Day ${n}・${esc(fmtD(dateOf(n)))}</div><h2>${d.words.length} 個單字・${d.grammar.length} 個文法</h2><ol class="gl">${gTitles(d).map(t => `<li>${esc(t)}</li>`).join('')}</ol>
  <div class="acts"><button class="btn" data-act="tab" data-v="quiz">${st.a < st.t ? (st.a ? '繼續作答' : '開始做題') : '查看詳解'}</button><button class="btn alt" data-act="tab" data-v="words">背單字</button></div></div>
  <div class="b"><div class="stat"><span class="big">${st.a}/${st.t}</span><small>題已作答</small></div><div class="stat"><span class="big">${pct(st.c, st.a)}%</span><small>正確率</small></div><div class="stat"><span class="big">${kn}/${d.words.length}</span><small>單字熟記</small></div></div></section>
  <section class="sec"><h3>${isT ? '今天的學習' : '這一天的內容'}</h3><div class="tiles">
  <button class="tile" data-act="tab" data-v="words"><span><b>${d.words.length} 個單字</b><span>${esc(d.words.slice(0, 4).map(w => w.w).join('・'))}…</span></span><i>›</i></button>
  <button class="tile" data-act="tab" data-v="grammar"><span><b>${d.grammar.length} 個文法</b><span>${esc(gTitles(d).join('／'))}</span></span><i>›</i></button>
  <button class="tile" data-act="tab" data-v="quiz"><span><b>${st.t} 題模擬題</b><span>${esc([...new Set(d.qs.map(q => 'Part ' + q.part))].join('・'))}，全部附詳解</span></span><i>›</i></button>
  <button class="tile" data-act="tab" data-v="preview"><span><b>預習明天</b><span>${unlocked() < S.bank.length ? esc(gTitles(day(unlocked() + 1)).join('／')) : '題庫已到最後一天'}</span></span><i>›</i></button></div>
  ${left <= 7 && !(P.until && goalN() <= S.bank.length) ? `<p class="msg">題庫還剩 ${left} 天。回到 Claude 的對話說「補題庫」，就會加上下一批。</p>` : ''}</section>`;
}

function wordCards(words, n, known) {
  return words.map((w, i) => `<article class="wcard ${known && known.has(w.w) ? 'known' : ''}">
  <div class="wtop"><div><h4>${esc(w.w)}<span class="pos">${esc(w.pos)}</span></h4><div class="kk">${esc(w.kk)}</div><div class="zh">${esc(w.zh)}</div></div>
  <div class="row" style="flex-wrap:nowrap"><button class="icon" data-act="sayw" data-n="${n}" data-i="${i}" aria-label="播放 ${esc(w.w)}">${spk}</button><button class="icon" data-act="sayw" data-n="${n}" data-i="${i}" data-r="0.6" aria-label="慢速播放 ${esc(w.w)}">慢</button></div></div>
  <div class="ex">${esc(w.ex)}<button class="exbtn" data-act="sayex" data-n="${n}" data-i="${i}" aria-label="播放例句">${spk}</button><i>${esc(w.exZh)}</i>${w.col ? `<div class="lbl">搭配：${esc(w.col)}</div>` : ''}</div>
  <div class="wfoot">${known ? `<label class="chk"><input type="checkbox" data-act="known" data-n="${n}" data-w="${esc(w.w)}" ${known.has(w.w) ? 'checked' : ''}>已熟記</label>` : '<span></span>'}<a class="dict" href="https://tw.dictionary.yahoo.com/search?p=${encodeURIComponent(w.w)}" target="_blank" rel="noopener">查字典・真人發音 ›</a></div></article>`).join('');
}
function vWords(n) {
  return `<div class="row" style="justify-content:space-between"><h2 class="h2">Day ${n} 單字</h2><label class="chk"><input type="checkbox" data-act="hidezh" ${S.hideZh ? 'checked' : ''}>遮住中文</label></div>
  <div class="${S.hideZh ? 'hidezh' : ''}">${wordCards(day(n).words, n, new Set(prog(n).known))}</div>`;
}
function grams(n, label, quiz) {
  const gs = day(n).grammar;
  return gs.map((g, i) => gram(g, `Day ${n} ${label} ${i + 1}/${gs.length}`, quiz && i === gs.length - 1, i)).join('');
}
function gram(g, label, quiz, i) {
  return `<article class="gram" id="g${i}"><div class="h"><div style="font-size:14px;opacity:.9">${esc(label)}</div><h2>${esc(g.title)}</h2></div><div class="bd"><p>${esc(g.summary)}</p>
  <h3>規則重點</h3><ol>${g.points.map(p => `<li>${esc(p)}</li>`).join('')}</ol>
  <h3>例句</h3>${g.examples.map(e => `<div class="exl"><b>${esc(e.en)}</b><br>${esc(e.zh)}</div>`).join('')}
  ${g.traps.length ? `<div class="trap"><b>多益陷阱</b>${g.traps.map(esc).join('<br>')}</div>` : ''}
  ${quiz ? '<div class="acts"><button class="btn" data-act="tab" data-v="quiz">去做題目</button></div>' : ''}</div></article>`;
}

function qCard(n, q, ctx, shown) {
  const d = day(n), key = ctx + '|' + n + '|' + q.id;
  const A = ctx === 'main' ? prog(n).answers : ctx === 'retry' ? S.retry.ans : S.wbAns;
  const ak = ctx === 'wb' ? n + '|' + q.id : q.id; const r = A[ak];
  const order = ctx === 'main' ? q.opts.map((_, i) => i) : perm(q.opts.length, hash(key + (ctx === 'retry' ? S.retry.seed : '')));
  let h = '';
  if (q.pid && !shown.has(q.pid)) { const p = (d.passages || []).find(x => x.id === q.pid); if (p) { shown.add(q.pid); h += `<div class="psg"><b>${esc(PARTN[p.part])} 短文</b>${esc(p.text)}</div>`; } }
  const isL = q.part === 2, showTxt = !isL || r || S.show[key] || !canSpeak();
  h += `<article class="q" id="${esc(key)}"><span class="tag">${esc(PARTN[q.part])}</span>${ctx === 'wb' ? `<span class="tag">${esc(short(dateOf(n)))}・Day ${n}</span>` : ''}`;
  if (isL) h += `<div class="row" style="margin-top:8px"><button class="btn sm" data-act="sayq" data-k="${esc(key)}" data-n="${n}" data-q="${q.id}" data-c="${ctx}">▶ 播放題目</button>${!showTxt ? `<button class="btn sm alt" data-act="showtxt" data-k="${esc(key)}">顯示文字</button>` : ''}</div>`;
  h += `<div class="stem">${showTxt ? esc(q.q) : '請聽題目，選出最適當的回應。'}</div><div class="opts">`;
  order.forEach((oi, pos) => {
    let cls = ''; if (r) { if (oi === q.ans) cls = 'ok'; else if (oi === r.c) cls = 'no'; }
    h += `<button class="opt ${cls}" data-act="ans" data-n="${n}" data-q="${q.id}" data-o="${oi}" data-c="${ctx}" ${r ? 'disabled' : ''}><b>(${L[pos]})</b><span>${showTxt ? esc(q.opts[oi]) : ''}</span></button>`;
  });
  h += '</div>';
  if (r) {
    const ok = r.c === q.ans;
    h += `<div class="res"><div class="v ${ok ? 'good' : 'bad'}">${ok ? '答對了！' : '答錯了，正確答案是 (' + L[order.indexOf(q.ans)] + ')'}</div>
    ${isL ? `<div class="lbl">聽力原文</div><p><b>${esc(q.q)}</b></p>` : ''}
    ${q.zh ? `<div class="lbl">中譯</div><p>${esc(q.zh)}</p>` : ''}
    ${q.focus ? `<div class="lbl">考點</div><p>${esc(q.focus)}</p>` : ''}
    <div class="lbl">解析</div><p>${esc(q.exp)}</p>
    ${q.why && q.why.length ? `<div class="lbl">各選項分析</div><ul>${order.map((oi, pos) => q.why[oi] ? `<li>(${L[pos]}) ${esc(q.why[oi])}</li>` : '').join('')}</ul>` : ''}</div>`;
  }
  return h + '</article>';
}
function vQuiz(n) {
  const d = day(n), rt = S.retry && S.retry.n === n, ctx = rt ? 'retry' : 'main';
  const st = rt ? { a: Object.keys(S.retry.ans).length, c: Object.values(S.retry.ans).filter(v => v.ok).length, t: d.qs.length } : dayStats(n);
  const shown = new Set();
  return `<div class="row" style="justify-content:space-between"><h2 class="h2">${rt ? '重新練習' : 'Day ' + n + ' 測驗'}</h2>
  ${rt ? '<button class="btn sm alt" data-act="endretry">結束重練</button>' : (st.a === st.t ? '<button class="btn sm alt" data-act="retry">打亂選項重做</button>' : '')}</div>
  ${rt ? '<p class="note" style="margin-top:-6px">選項已重新排列，這次的作答不會覆蓋第一次的紀錄。</p>' : ''}
  <div class="score"><b>${st.a}/${st.t}・答對 ${st.c}</b><div class="bar"><i style="width:${pct(st.a, st.t)}%"></i></div></div>
  ${d.qs.map(q => qCard(n, q, ctx, shown)).join('')}`;
}

function vPreview() {
  const base = unlocked();
  if (S.pv) {
    const n = S.pv, d = day(n);
    return `<div class="row" style="margin-bottom:14px"><button class="btn sm alt" data-act="pvback">‹ 預習清單</button><b>${esc(fmtD(dateOf(n)))}・Day ${n}</b></div>
    ${grams(n, '文法預習', false)}
    <div class="row" style="justify-content:space-between;margin-top:24px"><h2 class="h2">預習單字</h2><label class="chk"><input type="checkbox" data-act="hidezh" ${S.hideZh ? 'checked' : ''}>遮住中文</label></div>
    <div class="${S.hideZh ? 'hidezh' : ''}">${wordCards(d.words, n, new Set(prog(n).known))}</div>
    <p class="note">測驗題會在 ${esc(fmtD(dateOf(n)))} 當天開放。</p>`;
  }
  const goal = goalN(), lack = lackN();
  const list = []; for (let n = base + 1; n <= Math.min(goal, S.bank.length); n++) list.push(n);
  return `<h2 class="h2">預習</h2><p class="note" style="margin-top:-6px">可以先看之後每一天的單字和文法課，測驗題到當天才開放。</p>
  <section class="goal"><h3>我要準備到哪一天？</h3>
  <div class="goalrow"><div class="field"><label for="goaln">總天數</label><input type="number" id="goaln" min="1" step="1" inputmode="numeric" value="${goal}"></div>
  <div class="field"><label for="until">或選日期</label><input type="date" id="until" min="${esc(P.start)}" value="${esc(dateOf(goal))}"></div></div>
  <div class="row">${P.exam && P.exam > P.start ? '<button class="btn sm alt" data-act="goalexam">到考試前一天</button>' : ''}${P.until ? '<button class="btn sm alt" data-act="goalclear">顯示全部題庫</button>' : ''}</div>
  ${lack ? `<div class="msg"><b>題庫目前到 Day ${S.bank.length}，還差 ${lack} 天。</b><br>複製下面這句話，貼到 Claude 的對話，就會幫你補：<p id="ask">${esc(askText())}</p><button class="btn sm" data-act="copyask">複製</button></div>` : `<p class="note">題庫已經足夠，到 ${esc(fmtD(dateOf(goal)))} 共 ${goal} 天。</p>`}</section>
  ${list.length ? list.map(n => `<button class="drow" data-act="pv" data-v="${n}"><span class="dt">${esc(short(dateOf(n)))}</span><span><b>Day ${n}・${esc(gTitles(day(n)).join('／'))}</b><small>${esc(day(n).words.map(w => w.w).join('・'))}</small></span><span class="go">›</span></button>`).join('')
    : '<p class="note">目前沒有可以預習的內容，把天數調多就能看到更多。</p>'}`;
}

function vReview() {
  return `<h2 class="h2">複習與搜尋</h2>
  <div class="search"><input id="sq" type="search" enterkeyhint="search" placeholder="單字、中文、文法、日期 12/15" value="${esc(S.q)}" aria-label="搜尋"><input id="sd" type="date" aria-label="選擇日期" value=""></div>
  <div class="chips">${[['all','全部'],['words','單字'],['grammar','文法'],['qs','題目'],['wrong','錯題本 ' + wrongList().length]].map(([k, l]) => `<button data-act="filter" data-v="${k}" aria-pressed="${S.filter === k}">${l}</button>`).join('')}</div>
  <div id="results"></div>`;
}
function hl(text, q) { const e = esc(text); if (!q) return e; const qe = esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return e.replace(new RegExp(qe, 'gi'), m => '<mark>' + m + '</mark>'); }
function dateMatch(q, s) {
  const [y, mo, d] = s.split('-').map(Number); let m;
  if ((m = q.match(/^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?$/))) return +m[1] === y && +m[2] === mo && (!m[3] || +m[3] === d);
  if ((m = q.match(/^(\d{1,2})[/.月-](\d{1,2})日?$/))) return +m[1] === mo && +m[2] === d;
  if ((m = q.match(/^day\s*(\d+)$/i))) return null;
  return undefined;
}
function drawResults() {
  const el = $('#results'); if (!el) return;
  const q = S.q.trim(), f = S.filter, max = unlocked();
  if (f === 'wrong') {
    const wl = wrongList();
    el.innerHTML = wl.length ? '<p class="note">選項已重新排列；再答對一次就會移出錯題本。</p>' + wl.map(([n, x]) => qCard(n, x, 'wb', new Set())).join('') : '<p class="note">目前沒有錯題，繼續保持！</p>';
    return;
  }
  const ns = []; for (let n = max; n >= 1; n--) ns.push(n);
  const dm = q ? q.match(/^day\s*(\d+)$/i) : null;
  const isDate = q && (dateMatch(q, TODAY) !== undefined);
  const row = n => { const s = dayStats(n); return `<button class="drow" data-act="open" data-v="${n}"><span class="dt">${esc(short(dateOf(n)))}</span><span><b>Day ${n}・${esc(gTitles(day(n)).join('／'))}</b><small>${esc(day(n).words.map(w => w.w).join('・'))}</small></span><span class="go">${s.a ? pct(s.c, s.a) + '%' : '›'}</span></button>`; };
  if (!q || isDate || dm) {
    const list = dm ? ns.filter(n => n === +dm[1]) : isDate ? ns.filter(n => dateMatch(q, dateOf(n))) : ns;
    el.innerHTML = list.length ? list.map(row).join('') : '<p class="note">找不到這一天（只能搜尋今天以前的內容，之後的請看「預習」）。</p>';
    return;
  }
  const ql = q.toLowerCase(), has = s => String(s || '').toLowerCase().includes(ql);
  let out = '', cnt = 0;
  ns.forEach(n => {
    const d = day(n), dl = `<button class="btn sm alt" data-act="open" data-v="${n}">${esc(short(dateOf(n)))}・Day ${n}</button>`;
    if (f === 'all' || f === 'words') d.words.filter(w => has(w.w) || has(w.zh) || has(w.ex) || has(w.col)).forEach(w => { cnt++; out += `<div class="hit"><div class="k">單字</div><b>${hl(w.w, q)}</b> <span class="kk" style="font-size:15px">${esc(w.kk)}</span> ${esc(w.pos)} ${hl(w.zh, q)}<br><span class="note">${hl(w.ex, q)}</span><div class="row">${dl}<button class="btn sm" data-act="openv" data-n="${n}" data-v="words">看單字</button></div></div>`; });
    d.grammar.forEach((g, i) => { if ((f === 'all' || f === 'grammar') && [g.title, g.summary, g.tag, ...g.points, ...g.traps, ...g.examples.map(e => e.en + e.zh)].some(has)) { cnt++; out += `<div class="hit"><div class="k">文法</div><b>${hl(g.title, q)}</b><br><span class="note">${hl([g.summary, ...g.points].find(has) || g.summary, q)}</span><div class="row">${dl}<button class="btn sm" data-act="openv" data-n="${n}" data-v="grammar" data-g="${i}">看文法課</button></div></div>`; } });
    if (f === 'all' || f === 'qs') d.qs.filter(x => [x.q, x.zh, x.exp, x.focus, ...x.opts].some(has)).forEach(x => { cnt++; out += `<div class="hit"><div class="k">${esc(PARTN[x.part])}</div>${hl(x.q, q)}<br><span class="note">考點：${hl(x.focus, q)}</span><div class="row">${dl}<button class="btn sm" data-act="openv" data-n="${n}" data-v="quiz">看題目與詳解</button></div></div>`; });
  });
  el.innerHTML = cnt ? `<p class="note">找到 ${cnt} 筆</p>` + out : '<p class="note">找不到相關內容，換個關鍵字試試。</p>';
}

function vStats() {
  const s = allStats(), parts = [2, 5, 6, 7].filter(p => s.part[p]);
  return `<h2 class="h2">學習進度</h2>
  <div class="grid2"><div class="box"><b>${Math.max(0, Math.min(todayN(), S.bank.length))}</b><span>已解鎖天數</span></div><div class="box"><b>${s.streak}</b><span>連續學習天數</span></div><div class="box"><b>${s.a}</b><span>已作答題數</span></div><div class="box"><b>${pct(s.c, s.a)}%</b><span>整體正確率</span></div><div class="box"><b>${s.known}/${s.words}</b><span>單字已熟記</span></div><div class="box"><b>${wrongList().length}</b><span>錯題待複習</span></div></div>
  <section class="sec"><h3>各大題正確率</h3>${parts.length ? parts.map(p => { const v = pct(s.part[p].c, s.part[p].a); return `<div class="prow"><span>${esc(PARTN[p])}</span><div class="bar"><i style="width:${v}%"></i></div><b>${v}%</b></div>`; }).join('') : '<p class="note">開始做題後會顯示。</p>'}
  <p class="note">參考方向：想穩定拿到 700 分，各大題正確率大約要維持在 7 成以上。</p></section>
  <section class="sec"><h3>設定</h3>
  <div class="field"><label for="exam">多益考試日期</label><input type="date" id="exam" value="${esc(P.exam || '')}"></div>
  <div class="field"><label for="start">Day 1 的日期</label><input type="date" id="start" value="${esc(P.start)}"><span class="note">每天會解鎖一天的內容。改這個日期可以調整進度，例如往前調就能提早解鎖。</span></div></section>
  <section class="sec"><h3>備份</h3><p class="note" style="margin-top:0">進度存在這支手機的瀏覽器裡。換手機或清除瀏覽器資料前，請先匯出備份。</p>
  <div class="acts"><button class="btn" data-act="export">匯出備份檔</button><label class="btn alt" style="display:grid;place-items:center;cursor:pointer">匯入備份檔<input type="file" id="imp" accept="application/json,.json" hidden></label></div></section>`;
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'tab') { S.view = b.dataset.v; S.msg = ''; if (S.view !== 'preview') S.pv = null; render(); scrollTo(0, 0); }
  else if (a === 'gotoday') { S.n = unlocked(); S.retry = null; render(); }
  else if (a === 'sayw') { const w = day(+b.dataset.n).words[+b.dataset.i]; const r = +b.dataset.r || 0; say(r ? [w.w, w.w] : [w.w], r || 0.95); }
  else if (a === 'sayex') { const w = day(+b.dataset.n).words[+b.dataset.i]; say([w.ex]); }
  else if (a === 'sayq') { const n = +b.dataset.n, q = day(n).qs.find(x => x.id === b.dataset.q), ctx = b.dataset.c; const order = ctx === 'main' ? q.opts.map((_, i) => i) : perm(q.opts.length, hash(b.dataset.k + (ctx === 'retry' ? S.retry.seed : ''))); say([q.q, ...order.map((oi, p) => L[p] + '. ' + q.opts[oi])]); }
  else if (a === 'showtxt') { S.show[b.dataset.k] = 1; render(); }
  else if (a === 'ans') {
    const n = +b.dataset.n, q = day(n).qs.find(x => x.id === b.dataset.q), c = +b.dataset.o, ctx = b.dataset.c, ok = c === q.ans;
    const card = b.closest('.q'), y = card.getBoundingClientRect().top, id = card.id;
    if (ctx === 'main') { const A = prog(n).answers; if (A[q.id]) return; A[q.id] = { c, ok, t: Date.now() }; save(); }
    else if (ctx === 'retry') S.retry.ans[q.id] = { c, ok };
    else { S.wbAns[n + '|' + q.id] = { c, ok }; if (ok) { prog(n).answers[q.id].fixed = true; save(); } }
    render(); const el = document.getElementById(id); if (el) window.scrollBy(0, el.getBoundingClientRect().top - y);
  }
  else if (a === 'retry') { S.retry = { n: S.n, ans: {}, seed: String(Date.now()) }; render(); scrollTo(0, 0); }
  else if (a === 'endretry') { S.retry = null; render(); }
  else if (a === 'filter') { S.filter = b.dataset.v; render(); }
  else if (a === 'open') { S.n = +b.dataset.v; S.view = 'today'; S.retry = null; render(); scrollTo(0, 0); }
  else if (a === 'openv') { S.n = +b.dataset.n; S.view = b.dataset.v; S.retry = null; render(); scrollTo(0, 0); if (+b.dataset.g) $('#g' + b.dataset.g).scrollIntoView(); }
  else if (a === 'pv') { S.pv = +b.dataset.v; render(); scrollTo(0, 0); }
  else if (a === 'pvback') { S.pv = null; render(); scrollTo(0, 0); }
  else if (a === 'goalexam') { P.until = addD(P.exam, -1); save(); render(); }
  else if (a === 'goalclear') { delete P.until; save(); render(); }
  else if (a === 'copyask') {
    const done = () => { b.textContent = '已複製'; }, fail = () => { getSelection().selectAllChildren($('#ask')); b.textContent = '請長按上面文字複製'; };
    navigator.clipboard ? navigator.clipboard.writeText(askText()).then(done, fail) : fail();
  }
  else if (a === 'export') {
    const blob = new Blob([JSON.stringify({ app: 'toeic700', v: 1, saved: new Date().toISOString(), data: P }, null, 1)], { type: 'application/json' });
    const u = URL.createObjectURL(blob), l = document.createElement('a'); l.href = u; l.download = 'toeic700-backup-' + TODAY + '.json'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
  }
});
$('#cd').addEventListener('click', () => { S.view = 'stats'; render(); });
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.act === 'hidezh') { S.hideZh = t.checked; render(); }
  else if (t.dataset.act === 'known') { const p = prog(+t.dataset.n), k = new Set(p.known); t.checked ? k.add(t.dataset.w) : k.delete(t.dataset.w); p.known = [...k]; save(); render(); }
  else if (t.id === 'goaln') { const k = Math.min(3650, Math.floor(+t.value)); if (k >= 1) { P.until = dateOf(k); save(); } render(); }
  else if (t.id === 'until') { if (t.value >= P.start) { P.until = t.value; save(); } render(); }
  else if (t.id === 'exam') { P.exam = t.value; save(); render(); }
  else if (t.id === 'start' && t.value) { P.start = t.value; save(); S.n = unlocked(); render(); }
  else if (t.id === 'sd' && t.value) { S.q = t.value; S.filter = 'all'; const i = $('#sq'); if (i) i.value = t.value; drawResults(); }
  else if (t.id === 'imp' && t.files[0]) {
    t.files[0].text().then(txt => { const o = JSON.parse(txt); const d = o && o.app === 'toeic700' ? o.data : null; if (!d || !d.start || !d.prog) throw 0; P = migrate(d); save(); S.n = unlocked(); S.msg = '已匯入備份。'; render(); })
      .catch(() => { S.msg = '這個檔案不是正確的備份檔。'; render(); });
  }
});
document.addEventListener('input', e => { if (e.target.id === 'sq') { S.q = e.target.value; drawResults(); } });

/* ---------- boot ---------- */
async function boot() {
  save(); render();
  try {
    const m = await (await fetch('data/manifest.json', { cache: 'no-cache' })).json();
    const parts = await Promise.all(m.files.map(f => fetch('data/' + f, { cache: 'no-cache' }).then(r => r.json())));
    S.bank = parts.flat().sort((a, b) => a.n - b.n);
  } catch (e) { S.bank = []; }
  S.n = unlocked();
  render();
}
boot();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
