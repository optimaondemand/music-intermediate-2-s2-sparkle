/* Music 1 Strings pilot: shared lesson kit (tabs, autosave, checks, sound, read-aloud, PDF) */
const LID = document.body.dataset.lesson;
const tabs = [...document.querySelectorAll('section.tab')];
const nav = document.querySelector('nav.path');
tabs.forEach((t, i) => {
  const b = document.createElement('button');
  b.textContent = (i + 1) + '. ' + t.dataset.title;
  b.onclick = () => show(i);
  nav.appendChild(b);
});
function show(i) {
  tabs.forEach((t, j) => t.classList.toggle('on', j === i));
  [...nav.children].forEach((b, j) => b.classList.toggle('on', j === i));
  window.scrollTo({ top: 0, behavior: 'smooth' });
  speechSynthesis && speechSynthesis.cancel();
}
/* ---------- step progress: a step is done when every activity on it has been tried and every box filled ---------- */
/* opening or leaving a step never counts; right or wrong does not matter (only math grades right/wrong) */
const STEPS = tabs.map((t, i) => ({ i, el: t, acts: [...t.querySelectorAll('.act')] })).filter(s => s.acts.length);
const touched = JSON.parse(localStorage.getItem(LID + ':touched') || '{}');
function actKey(a) { return tabs.indexOf(a.closest('section.tab')) + ':' + [...a.closest('section.tab').querySelectorAll('.act')].indexOf(a); }
function actDone(a) {
  const ch = [...a.querySelectorAll('.choice[data-q]')], tx = [...a.querySelectorAll('textarea, input[type="text"]')];
  if (!ch.length && !tx.length) return !!touched[actKey(a)];
  return ch.every(c => localStorage.getItem(LID + ':q:' + c.dataset.q)) && tx.every(x => x.value.trim());
}
function stepDone(s) { return s.acts.every(actDone); }
function stepLabel(s) { return 'Step ' + (s.i + 1) + ' · ' + s.el.dataset.title; }
STEPS.forEach(s => s.el.setAttribute('data-obl-skip', ''));   /* the light counts steps, not each box inside them */
function paint() {
  const done = STEPS.filter(stepDone);
  [...nav.children].forEach((b, j) => { const s = STEPS.find(x => x.i === j); b.classList.toggle('done', !!s && stepDone(s)); });
  document.querySelector('.progress .fill').style.width = (STEPS.length ? 100 * done.length / STEPS.length : 0) + '%';
  if (window.OBL) done.forEach(s => OBL.tracker.mark('step' + s.i));
}
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('.act');
  if (a && e.target.closest('button')) { touched[actKey(a)] = 1; localStorage.setItem(LID + ':touched', JSON.stringify(touched)); }
  const j = e.target.closest && e.target.closest('.obl-jump');
  if (j) { const m = j.textContent.match(/Step (\d+)/); if (m) { e.stopPropagation(); document.querySelector('.obl-light-p').hidden = true; show(+m[1] - 1); } }
  setTimeout(paint, 0);
}, true);
document.addEventListener('input', () => setTimeout(paint, 0));
window.OBL_WORDS = { count: '<b>{done} of {n}</b> steps done', partsRow: 'Steps done', notDone: 'Steps to finish' };
window.addEventListener('DOMContentLoaded', () => { if (window.OBL) { STEPS.forEach(s => OBL.tracker.unit('step' + s.i, stepLabel(s), s.el)); paint(); } });
tabs.forEach((t, i) => {
  const n = t.querySelector('.next button');
  if (n) n.onclick = () => show(Math.min(i + 1, tabs.length - 1));
});
show(0); paint();

/* autosave typed answers */
document.querySelectorAll('[data-save]').forEach(el => {
  const k = LID + ':' + el.dataset.save;
  el.value = localStorage.getItem(k) || '';
  const s = document.createElement('div'); s.className = 'saved'; el.after(s);
  el.addEventListener('input', () => { localStorage.setItem(k, el.value); s.textContent = '● saved'; });
});

/* select checks: <div class="choice" data-q="id" data-ans="text" data-ok=".." data-no=".."> */
document.querySelectorAll('.choice[data-ans]').forEach(box => {
  const fb = document.createElement('div'); fb.className = 'fb'; box.after(fb);
  const k = LID + ':q:' + box.dataset.q;
  box.querySelectorAll('button').forEach(b => b.onclick = () => {
    const right = b.textContent.trim() === box.dataset.ans;
    box.querySelectorAll('button').forEach(x => x.classList.remove('right', 'wrong'));
    b.classList.add(right ? 'right' : 'wrong');
    fb.className = 'fb ' + (right ? 'ok' : 'no');
    fb.textContent = right ? (box.dataset.ok || 'Yes! Nice listening.') : (box.dataset.no || 'Not yet. Try another one.');
    const prev = JSON.parse(localStorage.getItem(k) || '{}');
    if (!prev.first) prev.first = right ? 'right first try' : 'needed another try';
    if (right) prev.got = b.textContent.trim();
    localStorage.setItem(k, JSON.stringify(prev));
    if (right) chime();
  });
});

/* ---------- sound (synthesized in the browser) ---------- */
let AC;
function ac() { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC; }
function bow(freq, dur = 1.6, vol = .22) {
  const c = ac(), t = c.currentTime, o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
  o.type = 'sawtooth'; o2.type = 'sawtooth'; o.frequency.value = freq; o2.frequency.value = freq * 1.003;
  lfo.frequency.value = 5.5; lg.gain.value = freq * .006; lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
  f.type = 'lowpass'; f.frequency.value = Math.min(4000, freq * 6); f.Q.value = 1.2;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .25); g.gain.setValueAtTime(vol, t + dur - .3); g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(f); o2.connect(f); f.connect(g); g.connect(c.destination);
  [o, o2, lfo].forEach(x => { x.start(t); x.stop(t + dur + .05); });
}
function pluck(freq, vol = .5) { /* Karplus-Strong */
  const c = ac(), sr = c.sampleRate, len = Math.round(sr * 1.6), buf = c.createBuffer(1, len, sr), d = buf.getChannelData(0);
  const N = Math.round(sr / freq); const ring = new Float32Array(N).map(() => Math.random() * 2 - 1);
  for (let i = 0; i < len; i++) { const j = i % N; const v = ring[j]; d[i] = v * vol; ring[j] = .996 * .5 * (v + ring[(j + 1) % N]); }
  const s = c.createBufferSource(); s.buffer = buf; s.connect(c.destination); s.start();
}
function click(acc) {
  const c = ac(), t = c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.frequency.value = acc ? 1500 : 1000; g.gain.setValueAtTime(.3, t); g.gain.exponentialRampToValueAtTime(.001, t + .08);
  o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + .1);
}
function chime() { try { [784, 988, 1175].forEach((f, i) => setTimeout(() => { const c = ac(), t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + .5); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + .5); }, i * 90)); } catch (e) { } }
const NOTE = { E2: 82.41, G2: 98, A2: 110, C3: 130.81, D3: 146.83, G3: 196, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46 };

/* ---------- read aloud (browser voice) ---------- */
function readTab() {
  const t = document.querySelector('section.tab.on');
  const txt = [...t.querySelectorAll('h2,h3,p,.bubble,li')].map(e => e.innerText.replace(/Ms\. Melody/g, 'Miss Melody')).join('. ');
  speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(txt); u.rate = .92; speechSynthesis.speak(u);
}
document.getElementById('fs-btn').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();

/* ---------- Ask Ms. Melody: a letter-and-notes message tool on the left edge (scripted answers, never voiced) ---------- */
(function(){
  const QS = [...document.querySelectorAll('.ask .qs button[data-a]')].map(b => ({ q: b.textContent.trim(), a: b.dataset.a }));
  if (!QS.length) return;
  document.querySelectorAll('details.ask').forEach(d => d.hidden = true);
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
  const tab = document.createElement('button');
  tab.className = 'mm-tab'; tab.type = 'button'; tab.setAttribute('aria-haspopup', 'dialog'); tab.setAttribute('data-ra-skip', '');
  tab.innerHTML = '<span class="mm-face" aria-hidden="true"></span><span class="mm-tl">Ask Ms.&nbsp;Melody</span><span class="mm-ai">AI</span><span class="mm-spark" aria-hidden="true">&#10022;</span>';
  const box = document.createElement('section');
  box.className = 'mm-box'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Ask Ms. Melody'); box.setAttribute('data-ra-skip', '');
  box.innerHTML = '<div class="mm-head"><span class="mm-face big" aria-hidden="true"></span><div><b>Ms. Melody <span class="ai-badge">AI tutor</span></b><span>Pick a question. I always write back!</span></div>' +
    '<button type="button" class="mm-x" aria-label="Close">&times;</button><i class="mm-n n1">&#9834;</i><i class="mm-n n2">&#9835;</i><i class="mm-n n3">&#10022;</i></div>' +
    '<div class="mm-thread" aria-live="polite"><div class="mm-msg her"><span class="mm-face sm" aria-hidden="true"></span><p>Hello, musician! What are you wondering about?</p></div></div>' +
    '<div class="mm-ainote">Ms. Melody is an AI tutor. Her picture and voice were made with AI, and her answers were written ahead of time for this lesson.</div>' +
    '<div class="mm-notes"><div class="mm-lab">Your question notes</div>' + QS.map((x, i) => '<button type="button" class="mm-note" data-i="' + i + '" style="--r:' + ((i % 3) - 1) * 2 + 'deg">' + esc(x.q) + '</button>').join('') + '</div>';
  document.body.append(tab, box);
  const thread = box.querySelector('.mm-thread');
  function open(o){ box.hidden = !o; tab.classList.toggle('on', o); tab.setAttribute('aria-expanded', o); if (o) box.querySelector('.mm-note:not(.used)')?.focus(); else tab.focus(); }
  tab.onclick = () => open(box.hidden);
  box.querySelector('.mm-x').onclick = () => open(false);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) open(false); });
  box.querySelectorAll('.mm-note').forEach(n => n.onclick = () => {
    const x = QS[+n.dataset.i]; n.classList.add('used'); n.disabled = true;
    thread.insertAdjacentHTML('beforeend', '<div class="mm-msg me"><p>' + esc(x.q) + '</p></div>');
    const w = document.createElement('div'); w.className = 'mm-msg her typing'; w.innerHTML = '<span class="mm-face sm" aria-hidden="true"></span><p><i>&#9834;</i><i>&#9835;</i><i>&#9834;</i></p>';
    thread.append(w); thread.scrollTop = thread.scrollHeight;
    setTimeout(() => { w.classList.remove('typing'); w.querySelector('p').textContent = x.a; thread.scrollTop = thread.scrollHeight;
      if (![...box.querySelectorAll('.mm-note')].some(b => !b.disabled)) box.querySelector('.mm-lab').textContent = 'You asked every question. Bravo!'; }, RM ? 0 : 1100);
  });
})();


/* ---------- recorded clips (ElevenLabs) ---------- */
let CUR=null,CURT=null;
function clip(name,max){ if(CUR){CUR.pause();clearTimeout(CURT);} const a=new Audio('audio/'+name+'.mp3'); CUR=a; a.play();
  if(max){ CURT=setTimeout(()=>{ let v=1; const f=setInterval(()=>{ v-=.1; if(v<=0){a.pause();clearInterval(f);} else a.volume=v; },30); },max*1000); } return a; }
function clipSeq(list,gap){ list.forEach(([n,m],i)=>setTimeout(()=>{ const a=new Audio('audio/'+n+'.mp3'); a.play(); setTimeout(()=>{let v=1;const f=setInterval(()=>{v-=.1;if(v<=0){a.pause();clearInterval(f);}else a.volume=v;},30);},m*1000); },i*gap)); }
document.querySelectorAll('.bubble[data-voice]').forEach(b=>{ const btn=document.createElement('button'); btn.className='btn ghost'; btn.style.cssText='font-size:14px;padding:4px 12px;margin-top:8px'; btn.textContent='▶ Hear Ms. Melody';
  btn.onclick=()=>{ if(CUR&&!CUR.paused&&CUR.dataset.v===b.dataset.voice){CUR.pause();btn.textContent='▶ Hear Ms. Melody';return;} const a=clip(b.dataset.voice); a.dataset.v=b.dataset.voice; btn.textContent='❚❚ Pause'; a.onended=()=>btn.textContent='▶ Hear Ms. Melody'; };
  b.appendChild(btn); });

/* ---------- PDF ---------- */
/* Grade out of 10: graded checks (half, or none if the lesson has no checks) + lesson work finished */
function gradeNow() {
  const boxes = [...document.querySelectorAll('.choice[data-ans]')]; let first = 0, later = 0;
  boxes.forEach(b => { const r = JSON.parse(localStorage.getItem(LID + ':q:' + b.dataset.q) || '{}'); if (r.got) { if (r.first === 'right first try') first++; else later++; } });
  const n = boxes.length, quizMax = n ? 5 : 0, workMax = 10 - quizMax;
  const quizRaw = n ? quizMax * (first + later * 0.5) / n : 0;
  const stepsDone = STEPS.filter(stepDone).length, workRaw = STEPS.length ? workMax * stepsDone / STEPS.length : workMax;
  const r1 = x => Math.round(x * 10) / 10;
  return { n, first, later, missed: n - first - later, quiz: r1(quizRaw), quizMax, work: r1(workRaw), workMax, steps: STEPS.length, stepsDone, total: Math.round(quizRaw + workRaw) };
}
document.querySelectorAll('.choice[data-ans]').forEach(box => { const g = document.createElement('div'); g.className = 'graded-tag'; g.textContent = '★ Graded check'; g.title = 'This question counts toward your lesson grade. Your first answer counts the most.'; box.before(g); });
(function(){ const pb = document.getElementById('pdfBtn'); if (!pb) return; const s = document.createElement('div'); s.className = 'grade-live'; s.setAttribute('aria-live','polite'); pb.before(s);
  const up = () => { const G = gradeNow(); s.innerHTML = 'My grade so far: <b>' + G.total + ' / 10</b>' + (G.n ? ' <span>(' + (G.first + G.later) + ' of ' + G.n + ' graded checks right, ' + G.stepsDone + ' of ' + G.steps + ' steps done)</span>' : ''); };
  up(); document.addEventListener('click', () => setTimeout(up, 60)); document.addEventListener('input', () => setTimeout(up, 60)); })();
function buildPDF() {
  const name = (localStorage.getItem(LID + ':name') || '').trim() || '(name)';
  const title = document.querySelector('header.top h1').textContent;
  let rows = '';
  document.querySelectorAll('[data-save]').forEach(el => {
    if (el.dataset.save === 'name') return;
    rows += `<h3>${el.dataset.label || el.dataset.save}</h3><p>${(localStorage.getItem(LID + ':' + el.dataset.save) || '').replace(/</g, '&lt;').replace(/\n/g, '<br>') || '<i>(left blank)</i>'}</p>`;
  });
  let checks = '';
  document.querySelectorAll('.choice[data-ans]').forEach(box => {
    const r = JSON.parse(localStorage.getItem(LID + ':q:' + box.dataset.q) || '{}');
    checks += `<li>${box.dataset.label || box.dataset.q}: ${r.got ? '✓ ' + r.got + ' (' + r.first + ')' : 'not tried'}</li>`;
  });
  const extra = (window.pdfExtra ? window.pdfExtra() : '');
  const G = gradeNow();
  const gradeBox = `<div class="grade"><div class="gt">Grade to enter: <b>${G.total} / 10</b></div><div class="gd">Graded checks: ${G.quiz} of ${G.quizMax} points (${G.first} right on the first try, ${G.later} right after another try, ${G.missed} not answered correctly, out of ${G.n}). Lesson work finished: ${G.work} of ${G.workMax} points (${G.stepsDone} of ${G.steps} steps).</div></div>`;
  const w = window.open('', '_blank');
  w.document.write(`<!DOCTYPE html><html><head><title>${title} - ${name}</title><style>body{font-family:Segoe UI,sans-serif;font-size:16px;max-width:720px;margin:30px auto;color:#1d2330}h1{color:#14284b;font-size:24px;border-bottom:4px solid #c9a227;padding-bottom:6px}h3{color:#6b4e9e;margin:18px 0 4px}li{margin:4px 0}.small{color:#666;font-size:13px}.grade{border:3px solid #14284b;border-radius:12px;padding:12px 16px;margin:14px 0;background:#fff8e1}.gt{font-size:22px;color:#14284b}.gd{font-size:14px;color:#444;margin-top:4px}</style></head><body><h1>${title}</h1><p><b>Name:</b> ${name} &nbsp; <b>Teacher:</b> Ms. Melody's class</p>${gradeBox}${rows}<h3>My checks</h3><ul>${checks}</ul>${extra}<p class="small">Music Intermediate II · Optima Academy Online · Academic Design and Curriculum</p><script>window.onload=()=>window.print()<\/script></body></html>`);
  w.document.close();
}
const pdfB = document.getElementById('pdfBtn'); if (pdfB) pdfB.onclick = () => { buildPDF(); };

/* golden motes */
(()=>{const m=document.createElement('div');m.className='motes';for(let i=0;i<14;i++){const d=document.createElement('i');d.style.left=(Math.random()*100)+'%';d.style.animationDelay=(-Math.random()*14)+'s';d.style.animationDuration=(10+Math.random()*10)+'s';m.appendChild(d);}document.body.prepend(m);})();

/* AI tutor badge beside Ms. Melody's name in every bubble */
document.querySelectorAll('.bubble b.name').forEach(n=>{ if(n.querySelector('.ai-badge'))return; const s=document.createElement('span'); s.className='ai-badge'; s.textContent='AI tutor'; s.title="Ms. Melody is an AI tutor. Her picture and voice were made with AI, and her answers were written ahead of time for this lesson."; n.appendChild(s); });

/* Magnifying glass for look-closely images: <img data-zoom> (optional data-zoom="3") */
document.querySelectorAll('img[data-zoom]').forEach(img=>{
  const wrap=document.createElement('span'); wrap.className='zoomwrap'; img.parentNode.insertBefore(wrap,img); wrap.appendChild(img);
  const lens=document.createElement('span'); lens.className='zoomlens'; lens.setAttribute('aria-hidden','true'); wrap.appendChild(lens);
  const hint=document.createElement('span'); hint.className='zoomhint'; hint.textContent='🔍 Move the magnifying glass over the picture'; wrap.after(hint);
  const Z=parseFloat(img.dataset.zoom)||2.6;
  function move(e){ const r=img.getBoundingClientRect(); const x=e.clientX-r.left, y=e.clientY-r.top;
    if(x<0||y<0||x>r.width||y>r.height){lens.style.display='none';return;}
    const L=lens.offsetWidth||180; lens.style.display='block';
    lens.style.left=(img.offsetLeft+x-L/2)+'px'; lens.style.top=(img.offsetTop+y-L/2)+'px';
    lens.style.backgroundImage='url("'+img.currentSrc+'")'; lens.style.backgroundSize=(r.width*Z)+'px '+(r.height*Z)+'px';
    lens.style.backgroundPosition=(-(x*Z-L/2))+'px '+(-(y*Z-L/2))+'px'; }
  img.addEventListener('pointermove',move); img.addEventListener('pointerdown',move);
  img.addEventListener('pointerleave',()=>lens.style.display='none');
  img.style.touchAction='none';
});
