'use strict';

/* ─── CONSTANTS ─── */
const TIERS = [
  { lv: 1, name: 'Newcomer', min: 0, max: 499, color: '#6B7280' },
  { lv: 2, name: 'Chatter', min: 500, max: 1999, color: '#3B82F6' },
  { lv: 3, name: 'Active', min: 2000, max: 7999, color: '#10B981' },
  { lv: 4, name: 'Advisor', min: 8000, max: 24999, color: '#0D9488' },
  { lv: 5, name: 'Steward', min: 25000, max: 74999, color: '#7C3AED' },
  { lv: 6, name: 'Scholar', min: 75000, max: 199999, color: '#E8531F' },
  { lv: 7, name: 'Legend', min: 200000, max: Infinity, color: '#F5A623' }
];

const BADGES = [
  { id: 'founder', icon: '🌟', label: 'Founder', desc: "Among PëKœ's first members" },
  { id: 'first_post', icon: '✍️', label: 'First Post', desc: 'Created your first post' },
  { id: 'first_vote', icon: '▲', label: 'First Vote', desc: 'Voted for the first time' },
  { id: 'hot_fan', icon: '🔥', label: 'Hot Artist', desc: 'Voted on 3 Hot Takes' },
  { id: 'town_vet', icon: '⚔️', label: 'Townhall Vet', desc: 'Participated in 3 Townhalls' },
  { id: 'checker', icon: '🔍', label: 'Fact Checker', desc: 'Flagged 3 posts for Verify' },
  { id: 'joiner', icon: '🏘️', label: 'Circle Member', desc: 'Joined 3 Circles' },
  { id: 'talker', icon: '💬', label: 'Talker', desc: 'Posted 5 comments' },
  { id: 'giver', icon: '🤝', label: 'Generous', desc: 'Upvoted 10 posts' },
  { id: 'poll_master', icon: '📊', label: 'Poll Master', desc: 'Created 3 polls' },
  { id: 'streak_3', icon: '🔥', label: 'On a Roll', desc: '3-day login streak' },
  { id: 'streak_7', icon: '🌊', label: 'Week Warrior', desc: '7-day login streak' },
  { id: 'rater', icon: '⭐', label: 'Star Rater', desc: 'Rated 5 posts' },
  { id: 'senti_wizard', icon: '🌡️', label: 'Senti Wizard', desc: 'Used the sentiment slider 3 times' }
];

const DAILY_QUESTS = [
  { id: 'q_post', icon: '✍️', name: 'Post something', desc: 'Create 1 post', target: 1, stat: 'posts', reward: 30 },
  { id: 'q_vote', icon: '▲', name: 'Upvote 3 posts', desc: 'Vote on content', target: 3, stat: 'votes', reward: 20 },
  { id: 'q_comment', icon: '💬', name: 'Comment twice', desc: 'Join the conversation', target: 2, stat: 'comments', reward: 25 },
  { id: 'q_ht', icon: '🔥', name: 'Vote on Hot Take', desc: 'Weigh in on 1 take', target: 1, stat: 'htvotes', reward: 20 },
  { id: 'q_th', icon: '⚔️', name: 'Join Townhall', desc: 'Vote in a debate', target: 1, stat: 'ths', reward: 25 }
];

/* ─── STATE ─── */
let S = {
  user: null,
  posts: [],
  circles: [],
  hotTakes: [],
  uVotes: {},
  uHTVotes: {},
  uTHVotes: {},
  uFlags: {},
  uStars: {},
  uSentis: {},
  uPolls: {},
  peksLog: [],
  badges: new Set(),
  stats: { posts: 0, votes: 0, comments: 0, ths: 0, htvotes: 0, joins: 0, flags: 0, polls: 0, stars: 0, sentis: 0 },
  view: 'home',
  liveUsers: 22400,
  postType: 'regular',
  streak: 0,
  lastLogin: '',
  questProgress: {}
};

/* ─── API WRAPPER ─── */
const API = {
  token: localStorage.getItem('pk_token'),
  async fetch(url, options = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.token) headers['Authorization'] = this.token;
    try {
      const res = await fetch(url, { ...options, headers });
      const data = await res.json();
      if (res.status === 401) {
        if (this.token) this.logout();
        return null;
      }
      if (!res.ok) {
        toast('Error', data.error || 'Something went wrong', '❌');
        return null;
      }
      return data;
    } catch (e) {
      toast('Network Error', 'Check your connection', '📡');
      return null;
    }
  },
  logout(clearAll = false) {
    if (clearAll) {
      localStorage.removeItem('pk_token');
      localStorage.removeItem('pk_login');
    } else {
      localStorage.removeItem('pk_token');
    }
    this.token = null;
    location.reload();
  }
};

/* ─── UTILS ─── */
function rnd(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
function pick(a) { return a[rnd(0, a.length - 1)]; }

function fmt(n) {
  if (n === null || n === undefined) return '0';
  return n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : '' + n;
}

function ago(t) {
  const dateStr = (t && !t.endsWith('Z')) ? t.replace(' ', 'T') + 'Z' : t;
  const d = new Date(dateStr);
  const diff = (new Date() - d) / 60000;
  const m = Math.floor(diff);
  return m < 1 ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.floor(m / 60) + 'h ago' : Math.floor(m / 1440) + 'd ago';
}

function uid() { return 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
function tier(p) { return TIERS.find(t => p >= t.min && p <= t.max) || TIERS[0]; }
function nextTier(p) { const t = tier(p); return TIERS.find(x => x.lv === t.lv + 1) || null; }
function circ(id) { return S.circles.find(c => c.id === id) || { name: id, icon: '🏘️', accent: '#E8531F' }; }
function ini(n) { return n ? n[0].toUpperCase() : '?'; }
function esc(s) {
  if (s == null) return '';
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function questStorageKey() { return 'pk_q_' + (S.user?.id || 'guest') + '_' + new Date().toDateString(); }

function loadQuestState() {
  try { S.questProgress = JSON.parse(localStorage.getItem(questStorageKey()) || '{}'); } catch (e) { S.questProgress = {}; }
  S.questClaimed = S.questProgress._claimed || {};
  DAILY_QUESTS.forEach(q => { S.stats[q.stat] = S.questProgress[q.stat] ?? S.stats[q.stat] ?? 0; });
}

function saveQuestState() {
  if (!S.questClaimed) S.questClaimed = {};
  S.questProgress._claimed = S.questClaimed;
  DAILY_QUESTS.forEach(q => { S.questProgress[q.stat] = S.stats[q.stat] || 0; });
  localStorage.setItem(questStorageKey(), JSON.stringify(S.questProgress));
}

function bumpStat(stat, n = 1) {
  S.stats[stat] = (S.stats[stat] || 0) + n;
  S.questProgress[stat] = S.stats[stat];
  saveQuestState();
  checkQuestCompletions();
}

function checkQuestCompletions() {
  if (!S.questClaimed) S.questClaimed = {};
  DAILY_QUESTS.forEach(q => {
    if (S.questClaimed[q.id]) return;
    if ((S.stats[q.stat] || 0) >= q.target) {
      S.questClaimed[q.id] = true;
      saveQuestState();
      awardQuestPeks(q);
    }
  });
}

async function awardQuestPeks(q) {
  const res = await API.fetch('/api/user/quest-reward', {
    method: 'POST',
    body: JSON.stringify({ amount: q.reward, reason: 'Quest: ' + q.name + ' 🎯' })
  });
  if (res && res.peks != null) { S.user.peks = res.peks; updateSB(); }
  toast('Quest complete! 🎯', '+' + q.reward + ' PëKs — ' + q.name, q.icon);
  if (S.view === 'quests') renderQuests();
}

function questResetLabel() {
  const now = new Date();
  const end = new Date(now);
  end.setHours(24, 0, 0, 0);
  const h = Math.floor((end - now) / 3600000);
  const m = Math.floor(((end - now) % 3600000) / 60000);
  return `Resets in ${h}h ${m}m`;
}

function joined(id) { return S.user?.joinedCircles?.includes(id); }
function bdgLabel(t) { return { hot: '🔥 Hot Take', sage: '🧠 Sage Q&A', townhall: '⚔️ Townhall', regular: '💬 Post', poll: '📊 Poll' }[t] || '💬 Post'; }
function bdgCls(t) { return { hot: 'bh', sage: 'bs', townhall: 'bt', regular: 'br', poll: 'bp' }[t] || 'br'; }

function vStatus(post) {
  if (post.verified === 'verified') return { cls: 'bv', lbl: '✅ Verified' };
  if (post.verified === 'false') return { cls: 'bf', lbl: '❌ False' };
  if (post.verified === 'misleading') return { cls: 'bf', lbl: '⚠️ Misleading' };
  if (post.flagged) return { cls: 'bf', lbl: '🔍 Under Review' };
  return null;
}

const SENTI_LABELS = ['Negative', 'Neutral', 'Positive', 'Very Positive'];
function sentiLabel(v) {
  if (v < 25) return SENTI_LABELS[0];
  if (v < 50) return SENTI_LABELS[1];
  if (v < 75) return SENTI_LABELS[2];
  return SENTI_LABELS[3];
}

function htCountdown(expires_at) {
  if (!expires_at) return '🔥 Voting open';
  const left = new Date(expires_at) - new Date();
  if (left <= 0) return '⏱ Voting closed';
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return `⏱ ${m}m ${String(s).padStart(2, '0')}s left to vote`;
}

function thPct(votes, dn) {
  const total = (votes || 0) + (dn || 0);
  const pctA = total === 0 ? 50 : Math.round((votes || 0) / total * 100);
  return { pctA, pctB: 100 - pctA, total };
}

function renderTHBars(post) {
  const { pctA, pctB, total } = thPct(post.votes, post.dn);
  return `
    <div class="vbars" style="padding:.5rem 0 1rem">
      <div class="vbrow">
        <div class="vblabel">${post.sideA || 'Side A'}</div>
        <div class="vbtrack"><div class="vbfill" id="th-fill-a-${post.id}" style="width:${pctA}%;background:var(--grad-ember)"></div></div>
        <div class="vbpct" id="th-pct-a-${post.id}">${pctA}%</div>
      </div>
      <div class="vbrow">
        <div class="vblabel">${post.sideB || 'Side B'}</div>
        <div class="vbtrack"><div class="vbfill" id="th-fill-b-${post.id}" style="width:${pctB}%;background:var(--blue)"></div></div>
        <div class="vbpct" id="th-pct-b-${post.id}">${pctB}%</div>
      </div>
      <div style="font-size:.66rem;color:var(--text3);font-family:var(--fm);margin-top:.35rem">${fmt(total)} votes cast · live</div>
    </div>`;
}

function renderStarRow(post) {
  const avg = post.star_avg || 0;
  const count = post.star_count || 0;
  const userStar = post.user_star;
  const stars = [1, 2, 3, 4, 5].map(n => {
    const filled = userStar ? n <= userStar : (avg > 0 && n <= Math.round(avg));
    return `<span class="star${filled ? ' filled' : ''}" onclick="ratePost('${post.id}',${n},event)">★</span>`;
  }).join('');
  return `<div class="star-row" id="stars-${post.id}">${stars}<span class="star-count">${avg > 0 ? avg.toFixed(1) : '—'} (${count})</span></div>`;
}

function renderSentiment(post) {
  const locked = post.user_sentiment != null;
  const val = locked ? post.user_sentiment : 50;
  const avg = post.sentiment_avg;
  return `
    <div class="sentiment-wrap" id="senti-${post.id}">
      <div class="sentiment-label">
        <span>Community sentiment</span>
        <span id="senti-val-${post.id}">${locked ? sentiLabel(val) : (avg != null ? sentiLabel(avg) + ' avg' : 'Drag to share')}</span>
      </div>
      <div class="sentiment-track" ${locked ? '' : 'onmousedown="startSenti(event,\'' + post.id + '\')" onclick="pickSenti(event,\'' + post.id + '\',true)"'}>
        <div class="sentiment-fill" id="senti-fill-${post.id}" style="width:${locked ? val : 50}%"></div>
        <div class="sentiment-thumb" id="senti-thumb-${post.id}" style="left:${locked ? val : 50}%"></div>
      </div>
      ${locked ? '<div class="sentiment-value" style="color:var(--teal)">✓ Your sentiment recorded</div>' : ''}
    </div>`;
}

function confirmLogout() {
  if (confirm('Log out of PëKœ?\n\nYour session will end.')) {
    const clear = confirm('Also clear saved login data on this device?');
    API.logout(clear);
  }
}

function spawnXP(x, y, amt) {
  const f = document.getElementById('xp-fountain');
  if (!f) return;
  for (let i = 0; i < Math.min(amt, 6); i++) {
    const p = document.createElement('div');
    p.className = 'xp-particle';
    const tx = (rnd(-60, 60)) + 'px';
    const ty = (-rnd(60, 140)) + 'px';
    p.style.cssText = `left:${x}px;top:${y}px;--tx:${tx};--ty:${ty};animation-delay:${i * 0.08}s`;
    p.textContent = `+${amt}`;
    f.appendChild(p);
    setTimeout(() => p.remove(), 2000);
  }
}

/* ─── LOGIN ─── */
async function doLogin() {
  const name = document.getElementById('ln').value.trim();
  const email = document.getElementById('le').value.trim();
  const btn = document.querySelector('#login-screen .btn-p');
  if (!name || name.length < 2) { hilite('ln'); return; }
  if (!/^[a-zA-Z0-9_]{2,24}$/.test(name)) {
    toast('Invalid username', 'Use 2–24 letters, numbers, or underscore only', '⚠️');
    hilite('ln');
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = 'Signing in…'; }

  const res = await API.fetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: name, email })
  });
  if (btn) { btn.disabled = false; btn.textContent = 'Enter PëKœ →'; }

  if (res && res.token) {
    localStorage.setItem('pk_token', res.token);
    API.token = res.token;
    S.user = res.user;
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
    await initApp();
    if (res.isNewUser) {
      setTimeout(() => toast('Welcome, Founder! 🌟', '+100 PëKs welcome bonus added to your wallet', '🎁'), 800);
    }
  }
}

function hilite(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.style.borderColor = 'var(--red)';
  setTimeout(() => el.style.borderColor = '', 1500);
}

/* ─── INIT ─── */
async function initApp() {
  const profileData = await API.fetch('/api/user/profile');
  if (profileData) {
    S.user = profileData.user;
    S.peksLog = profileData.history;
    S.badges = new Set(profileData.badges);
  }

  const circlesData = await API.fetch('/api/circles');
  if (circlesData) S.circles = circlesData;

  loadQuestState();
  updateSB();
  renderSBCircles();
  populateCircleSelect();
  nav('home');
  startSim();

  const live = await API.fetch('/api/stats/live');
  if (live && live.online) S.liveUsers = live.online;

  const daily = await API.fetch('/api/user/claim-daily', { method: 'POST' });
  if (daily && !daily.alreadyClaimed && daily.amt) {
    S.user.peks = daily.peks ?? S.user.peks;
    updateSB();
    setTimeout(() => toast('Daily login bonus 🌅', '+' + daily.amt + ' PëKs added to your wallet', '🏅'), 900);
  }
  toast('Welcome back, ' + esc(S.user.username) + '!', 'You have ' + fmt(S.user.peks) + ' PëKs.', '🏡');

  if (window.socket) window.socket.emit('register', S.user.id);
}

function updateSB() {
  const t = tier(S.user?.peks || 0);
  const a = document.getElementById('sbav');
  if (a) { a.textContent = ini(S.user?.username); a.style.background = S.user?.avatar_color || 'var(--ember)'; }
  if (document.getElementById('sbn')) document.getElementById('sbn').textContent = S.user?.username || '—';
  if (document.getElementById('sbp')) document.getElementById('sbp').textContent = fmt(S.user?.peks || 0) + ' PëKs · ' + t.name;
  if (document.getElementById('lc')) document.getElementById('lc').textContent = fmt(S.liveUsers);
  if (document.getElementById('streak-num')) document.getElementById('streak-num').textContent = S.user?.streak || 1;
}

function renderSBCircles() {
  const el = document.getElementById('sbcirc');
  if (!el) return;
  el.innerHTML = S.circles.filter(c => joined(c.id)).map(c => `<div class="nitem" onclick="nav('circles')" style="font-size:.76rem">${c.icon} ${c.name}</div>`).join('');
}

function populateCircleSelect() {
  const sel = document.getElementById('pcirc');
  if (!sel) return;
  sel.innerHTML = S.circles.map(c => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('');
}
/* ─── NAVIGATION ─── */
let fsort = 'new';
const PAGE_META = {
  home: { title: 'Home Feed', sub: 'Discover what India is talking about' },
  hottake: { title: '🔥 Hot Takes', sub: 'Bold opinions — vote before the timer runs out' },
  townhall: { title: '⚔️ Townhall', sub: 'Side A vs Side B — live debate bars' },
  circles: { title: '🏘️ Circles', sub: 'Join communities that match your interests' },
  verify: { title: '✅ Verify', sub: 'Fact-check flagged posts and earn PëKs' },
  profile: { title: '👤 Profile', sub: 'Your PëKs, streak, and earning history' },
  quests: { title: '🎯 Daily Quests', sub: 'Complete tasks for bonus rewards' },
  leaderboard: { title: '🏆 Leaderboard', sub: 'Top members by PëKs earned' }
};

function toggleSidebar(open) {
  const sb = document.getElementById('sidebar');
  const ov = document.getElementById('sidebar-overlay');
  if (!sb || !ov) return;
  const on = open !== undefined ? open : !sb.classList.contains('is-open');
  sb.classList.toggle('is-open', on);
  ov.classList.toggle('is-open', on);
  ov.setAttribute('aria-hidden', on ? 'false' : 'true');
  document.body.style.overflow = on ? 'hidden' : '';
}

function setPageHeader(view) {
  const meta = PAGE_META[view] || { title: view, sub: '' };
  const ttl = document.getElementById('ttl');
  const tsub = document.getElementById('tsub');
  if (ttl) ttl.textContent = meta.title;
  if (tsub) tsub.textContent = meta.sub;
}

function showLoading() {
  const c = document.getElementById('content');
  if (!c) return;
  c.innerHTML = `<div class="page-loading" role="status">
    <div class="page-loading-spinner" aria-hidden="true"></div>
    <span>Loading…</span>
  </div>`;
}

async function nav(view) {
  S.view = view;
  toggleSidebar(false);
  document.querySelectorAll('.nitem').forEach(el => el.classList.toggle('active', el.dataset.view === view));
  setPageHeader(view);
  showLoading();
  const c = document.getElementById('content');

  if (view === 'home') await renderHome();
  else if (view === 'leaderboard') await renderLeaderboard();
  else if (view === 'profile') await renderProfile();
  else if (view === 'circles') await renderCircles();
  else if (view === 'verify') await renderVerify();
  else if (view === 'quests') renderQuests();
  else if (view === 'hottake') renderHotTakes();
  else if (view === 'townhall') renderTownhall();
}

async function renderCircles() {
  const c = document.getElementById('content');
  c.innerHTML = `<div class="cgrid" id="clist"></div>`;
  const cl = document.getElementById('clist');
  S.circles.forEach(circ => {
    const div = document.createElement('div');
    div.className = 'ccard' + (joined(circ.id) ? ' joined' : '');
    div.innerHTML = `
      <div class="cicbig">${circ.icon}</div>
      <div class="cname">${circ.name}</div>
      <div class="cdesc">${circ.description}</div>
      <button class="jbtn ${joined(circ.id) ? 'joined' : ''}" onclick="joinCircle('${circ.id}', event)">${joined(circ.id) ? 'Joined' : 'Join Circle'}</button>
    `;
    cl.appendChild(div);
  });
}

async function joinCircle(id, evt) {
  const res = await API.fetch('/api/circles/join', {
    method: 'POST',
    body: JSON.stringify({ circle_id: id })
  });
  if (res && res.success) {
    if (!S.user.joinedCircles.includes(id)) {
      S.user.joinedCircles.push(id);
      S.user.peks += 5;
      toast('Circle joined! 🏘️', '+5 PëKs awarded', '🏅');
      spawnXP(evt.clientX, evt.clientY, 5);
      updateSB();
      renderSBCircles();
      renderCircles();
    }
  }
}

async function renderVerify() {
  const c = document.getElementById('content');
  c.innerHTML = `<div class="info-banner info-banner--verify">🛡️ <strong>Verify</strong> — community fact-checking. Flag misleading posts from the feed (+10 PëKs).</div><div id="verify-list"></div>`;
  const flagged = await API.fetch('/api/verify/posts');
  const list = document.getElementById('verify-list');
  if (!flagged || !flagged.length) {
    list.innerHTML = `<div class="page-empty"><div class="page-empty-icon">🔍</div><div class="page-empty-title">Queue is clear</div><p>No posts under review right now.</p></div>`;
    return;
  }
  flagged.forEach(p => {
    const st = vStatus(p) || { cls: 'bf', lbl: '🔍 Under Review' };
    const div = document.createElement('div');
    div.className = 'vccard';
    div.innerHTML = `
      <div class="vstatus vs-pending">${st.lbl}</div>
      <div class="ptitle vccard-title">${esc(p.title)}</div>
      <p class="vccard-meta">@${esc(p.username)} · ${esc(circ(p.circle_id).name)} · ${ago(p.created_at)}</p>
      <button type="button" class="vccard-link" onclick="nav('home')">View in feed →</button>`;
    list.appendChild(div);
  });
}

function renderQuests() {
  const c = document.getElementById('content');
  const done = DAILY_QUESTS.filter(q => S.questClaimed?.[q.id]).length;
  if (!S.questClaimed) S.questClaimed = {};
  c.innerHTML = `
    <div class="quests-panel">
      <div class="quest-title">🎯 Daily Quests <span class="quest-refresh">${questResetLabel()}</span></div>
      <p class="quest-sub">${done}/${DAILY_QUESTS.length} completed today — finish all for max PëKs</p>
      <div class="quest-list">${DAILY_QUESTS.map(q => {
        const cur = Math.min(S.stats[q.stat] || 0, q.target);
        const pct = Math.round(cur / q.target * 100);
        const complete = S.questClaimed?.[q.id];
        return `<div class="quest-item${complete ? ' quest-done' : ''}">
          <div class="quest-icon">${q.icon}</div>
          <div class="quest-info">
            <div class="quest-name">${esc(q.name)}</div>
            <div class="quest-desc">${esc(q.desc)}</div>
            <div class="quest-prog">
              <div class="quest-bar"><div class="quest-fill" style="width:${pct}%"></div></div>
              <div class="quest-progtext">${cur}/${q.target}</div>
            </div>
          </div>
          <div class="quest-reward">${complete ? '✓' : '+' + q.reward}</div>
        </div>`;
      }).join('')}</div>
    </div>`;
}

async function renderHotTakes() {
  const c = document.getElementById('content');
  c.innerHTML = '<div class="page-loading"><div class="page-loading-spinner"></div><span>Stoking the fire… 🔥</span></div>';

  const takes = await API.fetch('/api/posts?type=hot&sort=hot');
  if (!takes) return;

  S.hotTakes = takes;
  c.innerHTML = '<div class="tklayout" id="tk-list"></div>';
  const tkl = document.getElementById('tk-list');
  if (!takes.length) {
    tkl.innerHTML = '<div class="page-empty page-empty--wide"><div class="page-empty-icon">🔥</div><div class="page-empty-title">No hot takes yet</div><p>Create a <strong>Hot Take</strong> post to start the debate.</p></div>';
    return;
  }
  takes.forEach(t => {
    const upCls = t.user_vote === 'up' ? ' myvote' : '';
    const dnCls = t.user_vote === 'down' ? ' myvote' : '';
    const div = document.createElement('div');
    div.className = 'tkcard';
    div.id = 'ht-' + t.id;
    div.innerHTML = `
      <div class="tkh">
        <div class="tktitle">${esc(t.title)}</div>
        <div class="tkmeta">@${esc(t.username)} · ${circ(t.circle_id).icon} ${esc(circ(t.circle_id).name)} · ${ago(t.created_at)}</div>
      </div>
      <div class="tkbody">
        <div class="tk-excerpt">${esc(t.body || '')}</div>
        <div class="tkoption${upCls}" onclick="voteHotTake('${t.id}', 'up', event)">
          <div class="tktext">👍 Agree</div>
          <div class="tkvotes" id="ht-up-${t.id}">${fmt(t.votes || 0)}</div>
        </div>
        <div class="tkoption${dnCls}" onclick="voteHotTake('${t.id}', 'down', event)">
          <div class="tktext">👎 Disagree</div>
          <div class="tkvotes" id="ht-dn-${t.id}">${fmt(t.dn || 0)}</div>
        </div>
      </div>
      <div class="tktimer ht-timer" data-expires="${t.expires_at || ''}" id="ht-timer-${t.id}">
        ${htCountdown(t.expires_at)} · ${fmt((t.votes || 0) + (t.dn || 0))} live votes
      </div>`;
    tkl.appendChild(div);
  });
  startHTTimers();
}

async function voteHotTake(id, dir, evt) {
  const res = await API.fetch(`/api/posts/${id}/vote`, {
    method: 'POST',
    body: JSON.stringify({ type: dir })
  });
  if (res && res.success) {
    const card = document.getElementById('ht-' + id);
    if (card) {
      card.querySelectorAll('.tkoption').forEach(b => b.classList.remove('myvote'));
      if (res.userVote) evt.currentTarget.classList.add('myvote');
    }
    if (res.votes != null) {
      const ue = document.getElementById('ht-up-' + id);
      const de = document.getElementById('ht-dn-' + id);
      if (ue) ue.textContent = fmt(res.votes);
      if (de) de.textContent = fmt(res.dn);
    }
    bumpStat('htvotes');
    spawnXP(evt.clientX, evt.clientY, 5);
    toast('Vote counted! 🔥', '+5 PëKs for weighing in', '🏅');
  }
}

async function renderTownhall() {
  const c = document.getElementById('content');
  c.innerHTML = '<div class="page-loading"><div class="page-loading-spinner"></div><span>Preparing the floor… ⚔️</span></div>';

  const ths = await API.fetch('/api/posts?type=townhall&sort=top');
  if (!ths) return;

  c.innerHTML = '<div id="th-list"></div>';
  const thl = document.getElementById('th-list');
  if (!ths.length) {
    thl.innerHTML = '<div class="page-empty"><div class="page-empty-icon">⚔️</div><div class="page-empty-title">No debates yet</div><p>Create a <strong>Townhall</strong> post with Side A vs Side B.</p></div>';
    return;
  }
  ths.forEach(t => {
    const { pctA, pctB, total } = thPct(t.votes, t.dn);
    const div = document.createElement('div');
    div.className = 'thcard';
    div.id = 'th-' + t.id;
    div.innerHTML = `
      <div class="thh">
        <div style="font-size:.65rem;font-weight:700;text-transform:uppercase;letter-spacing:.1em;color:var(--text3)">Live Debate · ${circ(t.circle_id).icon} ${circ(t.circle_id).name}</div>
        <div class="nicon">⚔️</div>
      </div>
      <div class="thq">${esc(t.title)}</div>
      ${t.body ? `<div class="th-body">${esc(t.body)}</div>` : ''}
      <div class="vbars">
        <div class="vbrow">
          <div class="vblabel">${t.sideA || 'Side A'}</div>
          <div class="vbtrack"><div class="vbfill" id="th-fill-a-${t.id}" style="width:${pctA}%;background:var(--grad-ember)"></div></div>
          <div class="vbpct" id="th-pct-a-${t.id}">${pctA}%</div>
        </div>
        <div class="vbrow">
          <div class="vblabel">${t.sideB || 'Side B'}</div>
          <div class="vbtrack"><div class="vbfill" id="th-fill-b-${t.id}" style="width:${pctB}%;background:var(--blue)"></div></div>
          <div class="vbpct" id="th-pct-b-${t.id}">${pctB}%</div>
        </div>
        <div id="th-total-${t.id}" style="font-size:.68rem;color:var(--text3);font-family:var(--fm);padding-top:.25rem">${fmt(total)} total votes · updating live</div>
      </div>
      <div class="thvbtns">
        <button class="thvbtn thva ${t.user_vote === 'up' ? 'voted' : ''}" onclick="voteTownhall('${t.id}', 'up', event)">Support ${t.sideA || 'Side A'}</button>
        <button class="thvbtn thvb ${t.user_vote === 'down' ? 'voted' : ''}" onclick="voteTownhall('${t.id}', 'down', event)">Support ${t.sideB || 'Side B'}</button>
      </div>`;
    thl.appendChild(div);
  });
}

async function voteTownhall(id, dir, evt) {
  const res = await API.fetch(`/api/posts/${id}/vote`, {
    method: 'POST',
    body: JSON.stringify({ type: dir })
  });
  if (res && res.success) {
    const card = document.getElementById('th-' + id);
    if (card) {
      card.querySelectorAll('.thvbtn').forEach(b => b.classList.remove('voted'));
      if (res.userVote === 'up') card.querySelector('.thva')?.classList.add('voted');
      if (res.userVote === 'down') card.querySelector('.thvb')?.classList.add('voted');
    }
    updateTHBars(id, res.votes, res.dn);
    bumpStat('ths');
    spawnXP(evt.clientX, evt.clientY, 5);
    toast('Townhall vote cast! ⚔️', '+5 PëKs for joining the debate', '🏅');
  }
}

function updateTHBars(id, votes, dn) {
  const { pctA, pctB, total } = thPct(votes, dn);
  ['a', 'b'].forEach((side, i) => {
    const fill = document.getElementById('th-fill-' + side + '-' + id);
    const pct = document.getElementById('th-pct-' + side + '-' + id);
    const w = side === 'a' ? pctA : pctB;
    if (fill) fill.style.width = w + '%';
    if (pct) pct.textContent = w + '%';
  });
  const tot = document.getElementById('th-total-' + id);
  if (tot) tot.textContent = fmt(total) + ' total votes · updating live';
  const p = S.posts.find(x => x.id === id);
  if (p) { p.votes = votes; p.dn = dn; }
}
async function renderHome() {
  const c = document.getElementById('content');
  c.innerHTML = '';

  const hero = document.createElement('section');
  hero.className = 'feed-hero';
  hero.innerHTML = `
    <div class="feed-hero-title">Welcome back, ${esc(S.user?.username || 'member')}</div>
    <p class="feed-hero-desc">Upvote, debate in Townhall, rate posts, and flag misinformation — every action earns PëKs.</p>
    <div class="feed-hero-stats">
      <span class="feed-stat"><strong>${fmt(S.user?.peks || 0)}</strong> PëKs</span>
      <span class="feed-stat">🔥 <strong>${S.user?.streak || 1}</strong> day streak</span>
      <span class="feed-stat"><strong id="hero-live">${fmt(S.liveUsers)}</strong> online</span>
    </div>`;
  c.appendChild(hero);

  const sb = document.createElement('div');
  sb.className = 'sbar';
  sb.setAttribute('role', 'tablist');
  sb.innerHTML = ['🔥 Hot', '✨ New', '⬆️ Top', '🧠 Sage', '📊 Polls'].map((l, i) => {
    const keys = ['hot', 'new', 'top', 'sage', 'polls'];
    return `<button type="button" class="sbtn${fsort === keys[i] ? ' active' : ''}" role="tab" aria-selected="${fsort === keys[i]}" onclick="fsort='${keys[i]}';nav('home')">${l}</button>`;
  }).join('');
  c.appendChild(sb);

  const posts = await API.fetch('/api/posts?sort=' + fsort);
  if (posts) {
    S.posts = posts;
    if (!posts.length) {
      const empty = document.createElement('div');
      empty.className = 'page-empty';
      empty.innerHTML = '<div class="page-empty-icon">✨</div><div class="page-empty-title">No posts yet</div><p>Be the first — hit <strong>Create Post</strong> above.</p>';
      c.appendChild(empty);
    } else {
      posts.forEach(p => c.appendChild(mkCard(p)));
    }
  }
}

/* ─── INTERACTIONS ─── */
async function vpost(pid, dir, evt) {
  const res = await API.fetch(`/api/posts/${pid}/vote`, {
    method: 'POST',
    body: JSON.stringify({ type: dir })
  });
  if (res && res.success) {
    const ue = document.getElementById('ups-' + pid);
    if (ue) ue.textContent = fmt(res.votes);
    const de = document.getElementById('dns-' + pid);
    if (de) de.textContent = fmt(res.dn);
    const card = document.getElementById('card-' + pid);
    if (card) {
      card.querySelectorAll('.abtn').forEach(b => { b.classList.remove('vup', 'vdn'); });
      if (res.userVote === 'up') card.querySelector('.abtn[onclick*="\'up\'"]')?.classList.add('vup');
      if (res.userVote === 'down') card.querySelector('.abtn[onclick*="\'down\'"]')?.classList.add('vdn');
    }
    const p = S.posts.find(x => x.id === pid);
    if (p) {
      p.votes = res.votes;
      p.dn = res.dn;
      p.user_vote = res.userVote;
      if (p.type === 'townhall') updateTHBars(pid, res.votes, res.dn);
    }
    if (res.userVote) bumpStat('votes');
    if (res.userVote && dir === 'up') spawnXP(evt.clientX, evt.clientY, 1);
  }
}

async function addCmt(pid) {
  const inp = document.getElementById('cin-' + pid);
  const text = inp.value.trim();
  if (!text) return;

  const res = await API.fetch(`/api/posts/${pid}/comment`, {
    method: 'POST',
    body: JSON.stringify({ text })
  });

  if (res) {
    bumpStat('comments');
    inp.value = '';
    const list = document.getElementById('cl-' + pid);
    const div = document.createElement('div');
    div.className = 'citem';
    div.innerHTML = `<div class="cav" style="background:${esc(res.avatar_color || '#E8531F')}">${ini(res.username)}</div><div><div class="cmeta">${esc(res.username)} <span class="cmeta-time">just now</span></div><div class="ctext">${esc(res.text)}</div></div>`;
    list.prepend(div);
    const cn = document.getElementById('cn-' + pid);
    if (cn) cn.textContent = parseInt(cn.textContent) + 1;
  }
}

function mkCard(post) {
  const circle = circ(post.circle_id);
  const vs = vStatus(post);
  const div = document.createElement('div');
  div.className = 'card';
  div.id = 'card-' + post.id;
  const isScholar = post.username === 'DrMeeraK' || post.username === 'UPSCRavi';
  const showPoll = post.type === 'poll' && post.poll_data;
  const upCls = post.user_vote === 'up' ? ' vup' : '';
  const dnCls = post.user_vote === 'down' ? ' vdn' : '';
  const flagCls = post.user_flagged ? ' flagged' : '';

  const cmtN = post.comment_count || 0;
  div.innerHTML = `
    <div class="ch">
      <div class="av" style="background:${esc(post.avatar_color || '#E8531F')}">${ini(post.username)}</div>
      <div class="ch-main">
        <div class="puser">${esc(post.username)}${isScholar ? '<span class="schip">🧠 Scholar</span>' : ''}</div>
        <div class="pcirc" onclick="nav('circles')">${circle.icon} ${esc(circle.name)}</div>
      </div>
      <div class="ptime">${ago(post.created_at)}</div>
    </div>
    <div class="badge-row">
      <span class="pbadge ${bdgCls(post.type)}">${bdgLabel(post.type)}</span>
      ${vs ? `<span class="pbadge ${vs.cls}">${vs.lbl}</span>` : ''}
    </div>
    <div class="ptitle">${esc(post.title)}</div>
    ${post.body && !showPoll ? `<div class="pbody">${esc(post.body)}</div>` : ''}
    ${post.type === 'townhall' ? renderTHBars(post) : ''}
    ${showPoll ? `<div id="poll-${post.id}" class="poll-wrap">${renderPollUI(post.id, post.poll_data, post.user_poll_vote)}</div>` : ''}
    ${renderStarRow(post)}
    ${renderSentiment(post)}

    <div class="pacts">
      <button class="abtn${upCls}" onclick="vpost('${post.id}','up',event)">▲ <span id="ups-${post.id}">${fmt(post.votes || 0)}</span></button>
      <button class="abtn${dnCls}" onclick="vpost('${post.id}','down',event)">▼ <span id="dns-${post.id}">${fmt(post.dn || 0)}</span></button>
      <button class="abtn" onclick="togCmts('${post.id}')">💬 <span id="cn-${post.id}">${cmtN}</span></button>
      <button class="flbtn${flagCls}" id="flag-${post.id}" onclick="flagPost('${post.id}',event)">🔍 Flag</button>
      <button class="abtn" onclick="toast('Link copied!', 'Share it — even non-members can read 🔗', '↗')">↗</button>
    </div>
    <div id="cmts-${post.id}" class="csec hidden">
      <div class="cir">
        <input class="cin" id="cin-${post.id}" placeholder="Add a comment…" onkeydown="if(event.key==='Enter')addCmt('${post.id}')"/>
        <button class="bsm" onclick="addCmt('${post.id}')">Reply +2</button>
      </div>
      <div id="cl-${post.id}">Loading comments...</div>
    </div>`;
  return div;
}

function renderPollUI(pid, data, userVote) {
  if (!data || !data.options) return '';
  const total = data.totalVotes || 0;
  const voted = userVote != null;
  const maxVotes = Math.max(...data.options.map(o => o.votes || 0), 0);
  return data.options.map((opt, i) => {
    const pct = total === 0 ? 0 : Math.round((opt.votes || 0) / total * 100);
    const isMine = voted && userVote === i;
    const isWinner = voted && (opt.votes || 0) === maxVotes && maxVotes > 0;
    const label = esc(opt.text || opt.label || 'Option');
    return `
      <div class="poll-option${voted ? ' voted' : ''}${isWinner ? ' winner' : ''}" ${voted ? '' : 'onclick="castPollVote(\'' + pid + '\', ' + i + ')"'}>
        <div class="poll-bar" style="width:${voted ? pct : 0}%"></div>
        <div class="poll-circle"></div>
        <div class="poll-text">${label}${isMine ? ' · your vote' : ''}</div>
        <div class="poll-pct">${voted ? pct + '%' : '—'}</div>
      </div>`;
  }).join('') + `<div class="poll-meta">${fmt(total)} votes · ${voted ? 'Results shown' : 'Tap to vote'}</div>`;
}

async function castPollVote(pid, idx) {
  const res = await API.fetch(`/api/posts/${pid}/poll-vote`, {
    method: 'POST',
    body: JSON.stringify({ optionIndex: idx })
  });
  if (res && res.success) {
    const el = document.getElementById('poll-' + pid);
    if (el) el.innerHTML = renderPollUI(pid, res.pollData, idx);
    const p = S.posts.find(x => x.id === pid);
    if (p) { p.poll_data = res.pollData; p.user_poll_vote = idx; }
    bumpStat('polls');
    toast('Vote cast! 📊', '+8 PëKs awarded', '🏅');
    updateSB();
  }
}

async function flagPost(pid, evt) {
  const btn = document.getElementById('flag-' + pid);
  if (btn && btn.classList.contains('flagged')) {
    toast('Already flagged', 'This post is in the Verify queue', '🔍');
    nav('verify');
    return;
  }
  const res = await API.fetch(`/api/posts/${pid}/flag`, { method: 'POST' });
  if (res && res.success) {
    if (btn) btn.classList.add('flagged');
    const p = S.posts.find(x => x.id === pid);
    if (p) { p.flagged = true; p.user_flagged = true; }
    bumpStat('flags');
    spawnXP(evt.clientX, evt.clientY, 10);
    toast('Sent to Verify 🔍', '+10 PëKs — thanks for fact-checking', '✅');
    setTimeout(() => nav('verify'), 1200);
  }
}

async function ratePost(pid, stars, evt) {
  const res = await API.fetch(`/api/posts/${pid}/rate`, {
    method: 'POST',
    body: JSON.stringify({ stars })
  });
  if (res && res.success) {
    const wrap = document.getElementById('stars-' + pid);
    if (wrap) wrap.outerHTML = renderStarRow({ id: pid, star_avg: res.star_avg, star_count: res.star_count, user_star: res.user_star });
    const p = S.posts.find(x => x.id === pid);
    if (p) { p.star_avg = res.star_avg; p.star_count = res.star_count; p.user_star = res.user_star; }
    bumpStat('stars');
    spawnXP(evt.clientX, evt.clientY, 2);
  }
}

let _sentiDrag = null;
function startSenti(evt, pid) {
  _sentiDrag = pid;
  pickSenti(evt, pid, false);
  const move = (e) => pickSenti(e, pid, false);
  const up = () => {
    document.removeEventListener('mousemove', move);
    document.removeEventListener('mouseup', up);
    if (_sentiDrag === pid) submitSentiment(pid);
    _sentiDrag = null;
  };
  document.addEventListener('mousemove', move);
  document.addEventListener('mouseup', up);
}

function pickSenti(evt, pid, submitNow) {
  const wrap = document.getElementById('senti-' + pid);
  if (!wrap || wrap.querySelector('.sentiment-value')) return;
  const track = evt.currentTarget?.classList?.contains('sentiment-track')
    ? evt.currentTarget
    : wrap.querySelector('.sentiment-track');
  if (!track) return;
  const rect = track.getBoundingClientRect();
  const x = (evt.clientX ?? evt.touches?.[0]?.clientX) - rect.left;
  const val = Math.max(0, Math.min(100, Math.round((x / rect.width) * 100)));
  const fill = document.getElementById('senti-fill-' + pid);
  const thumb = document.getElementById('senti-thumb-' + pid);
  const lbl = document.getElementById('senti-val-' + pid);
  if (fill) fill.style.width = val + '%';
  if (thumb) thumb.style.left = val + '%';
  if (lbl) lbl.textContent = sentiLabel(val);
  track.dataset.pending = val;
  if (submitNow) submitSentiment(pid, val);
}

async function submitSentiment(pid, val) {
  const track = document.querySelector(`#senti-${pid} .sentiment-track`);
  val = val ?? parseInt(track?.dataset.pending || '50', 10);
  const res = await API.fetch(`/api/posts/${pid}/sentiment`, {
    method: 'POST',
    body: JSON.stringify({ value: val })
  });
  if (res && res.success) {
    const p = S.posts.find(x => x.id === pid);
    if (p) { p.user_sentiment = res.user_sentiment; p.sentiment_avg = res.sentiment_avg; }
    const wrap = document.getElementById('senti-' + pid);
    if (wrap) wrap.outerHTML = renderSentiment({ id: pid, user_sentiment: res.user_sentiment, sentiment_avg: res.sentiment_avg });
    bumpStat('sentis');
    toast('Sentiment recorded 🌡️', '+1 PëK — locked for this post', '✨');
    updateSB();
  }
}

async function togCmts(pid) {
  const el = document.getElementById('cmts-' + pid);
  el.classList.toggle('hidden');
  if (!el.classList.contains('hidden')) {
    const list = document.getElementById('cl-' + pid);
    const cmts = await API.fetch(`/api/posts/${pid}/comments`);
    if (cmts) {
      list.innerHTML = cmts.length ? cmts.map(c => `<div class="citem"><div class="cav" style="background:${esc(c.avatar_color || '#E8531F')}">${ini(c.username)}</div><div><div class="cmeta">${esc(c.username)} <span class="cmeta-time">${ago(c.created_at)}</span></div><div class="ctext">${esc(c.text)}</div></div></div>`).join('') : '<div class="cempty">No comments yet — be first!</div>';
      const cn = document.getElementById('cn-' + pid);
      if (cn) cn.textContent = cmts.length;
    }
  }
}

/* ─── MODAL ─── */
function openModal() { document.getElementById('moverlay').classList.remove('hidden'); }

function closeModal() {
  document.getElementById('moverlay').classList.add('hidden');
  document.getElementById('ptitle').value = '';
  document.getElementById('pbody').value = '';
  document.getElementById('thextra').classList.add('hidden');
  document.getElementById('pollextra').classList.add('hidden');
  S.postType = 'regular';
}

function selType(type, btn) {
  S.postType = type;
  if (btn) { document.querySelectorAll('.tbtn').forEach(b => b.classList.remove('sel')); btn.classList.add('sel'); }
  document.getElementById('thextra').classList.toggle('hidden', type !== 'townhall');
  document.getElementById('pollextra').classList.toggle('hidden', type !== 'poll');
}

async function submitPost() {
  const title = document.getElementById('ptitle').value.trim();
  if (!title) { hilite('ptitle'); return; }
  const cid = document.getElementById('pcirc').value;
  const body = document.getElementById('pbody').value.trim();

  let poll_data = null;
  if (S.postType === 'poll') {
    const opts = document.getElementById('pollopts').value.split('\n').map(t => t.trim()).filter(t => t);
    if (opts.length < 2) { hilite('pollopts'); return; }
    poll_data = {
      options: opts.map(o => ({ text: o, votes: 0 })),
      totalVotes: 0
    };
  }

  const postData = {
    id: Math.random().toString(36).substr(2, 9),
    type: S.postType,
    circle_id: cid,
    title,
    body,
    sideA: document.getElementById('tha')?.value.trim(),
    sideB: document.getElementById('thb')?.value.trim(),
    poll_data
  };

  const sbtn = document.getElementById('submit-post-btn');
  if (sbtn) { sbtn.disabled = true; sbtn.textContent = 'Publishing…'; }

  const res = await API.fetch('/api/posts', {
    method: 'POST',
    body: JSON.stringify(postData)
  });

  if (sbtn) { sbtn.disabled = false; sbtn.textContent = 'Post it →'; }

  if (res && res.success) {
    bumpStat('posts');
    closeModal();
    nav('home');
    toast('Post published!', `"${esc(title.slice(0, 42))}…" is live`, '✍️');
  }
}
/* ─── TOASTS ─── */
function toast(title, desc, icon = 'ℹ️') {
  const c = document.getElementById('toasts');
  const d = document.createElement('div');
  d.className = 'toast';
  d.innerHTML = `<div class="tico">${icon}</div><div class="tmsg"><div class="tttl">${title}</div><div class="tdsc">${desc}</div></div><div class="tx" onclick="this.parentElement.remove()">✕</div>`;
  c.appendChild(d);
  if (c.children.length > 4) c.firstElementChild.remove();
  setTimeout(() => d.remove(), 5500);
}

/* ─── LEADERBOARD ─── */
async function renderLeaderboard() {
  const c = document.getElementById('content');
  const board = await API.fetch('/api/leaderboard');
  if (!board) return;

  c.innerHTML = `
    <div class="lb-panel">
      <div class="lb-title">🏆 Top Members — All Time</div>
      <div id="lb-list"></div>
    </div>`;
  const lb = document.getElementById('lb-list');
  board.forEach((u, i) => {
    const rank = i + 1;
    const crown = rank === 1 ? '👑' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : '#' + rank;
    const row = document.createElement('div');
    row.className = 'lb-row' + (u.name === S.user.username ? ' me' : '');
    row.innerHTML = `<div class="lb-rank">${crown}</div><div class="lb-av" style="background:${u.av}">${ini(u.name)}</div><div style="flex:1"><div class="lb-name">${u.name}</div></div><div class="lb-peks">${fmt(u.peks)}</div>`;
    lb.appendChild(row);
  });
}

/* ─── PROFILE ─── */
async function renderProfile() {
  const c = document.getElementById('content');
  const t = tier(S.user.peks);
  const nt = nextTier(S.user.peks);
  const prog = nt ? Math.min(100, Math.round((S.user.peks - t.min) / (nt.min - t.min) * 100)) : 100;
  const userBadges = BADGES.filter(b => S.badges.has(b.id));
  c.innerHTML = `
    <div class="phead">
      <div class="pavbig" style="background:${esc(S.user.avatar_color)}">${ini(S.user.username)}</div>
      <div class="pname">${esc(S.user.username)}</div>
      <div class="ptier" style="color:${t.color};border-color:${t.color}">${t.name}</div>
      <div class="tier-bar"><div class="tier-fill" style="width:${prog}%;background:${t.color}"></div></div>
      <p class="tier-hint">${nt ? fmt(nt.min - S.user.peks) + ' PëKs to ' + nt.name : 'Max tier reached'}</p>
      <div class="pksbig">${fmt(S.user.peks)}</div>
      <div class="pklbl">PëKs earned · 🔥 ${S.user.streak} day streak</div>
    </div>
    ${userBadges.length ? `<div class="badges-panel"><h3 class="panel-h">Badges</h3><div class="badges-grid">${userBadges.map(b => `<div class="badge-chip" title="${esc(b.desc)}"><span>${b.icon}</span><span>${esc(b.label)}</span></div>`).join('')}</div></div>` : ''}
    <div class="plog">
      <h3 class="panel-h">PëKs history</h3>
      ${S.peksLog.length ? S.peksLog.map(l => `<div class="logitem"><div class="logdesc">${esc(l.reason)}</div><div class="logpts">+${l.amt}</div></div>`).join('') : '<p class="plog-empty">No earnings yet — start posting!</p>'}
    </div>
    <div class="profile-actions"><button type="button" onclick="confirmLogout()" class="btn-ghost">Log out</button></div>`;
}

/* ─── SIMULATION ─── */
let _htTimerInterval = null;

function startHTTimers() {
  if (_htTimerInterval) clearInterval(_htTimerInterval);
  _htTimerInterval = setInterval(() => {
    document.querySelectorAll('.ht-timer').forEach(el => {
      const exp = el.dataset.expires;
      const base = htCountdown(exp);
      const id = el.id.replace('ht-timer-', '');
      const up = document.getElementById('ht-up-' + id);
      const dn = document.getElementById('ht-dn-' + id);
      const total = (parseInt((up?.textContent || '0').replace(/[^\d.]/g, '')) || 0) +
        (parseInt((dn?.textContent || '0').replace(/[^\d.]/g, '')) || 0);
      el.textContent = base + ' · ' + fmt(total) + ' live votes';
    });
  }, 1000);
}

function startSim() {
  const refreshLive = async () => {
    const live = await API.fetch('/api/stats/live');
    if (live && live.online) S.liveUsers = live.online;
    const lc = document.getElementById('lc');
    if (lc) lc.textContent = fmt(S.liveUsers);
    const hl = document.getElementById('hero-live');
    if (hl) hl.textContent = fmt(S.liveUsers);
  };
  setInterval(refreshLive, 15000);
  refreshLive();
}

/* ─── BOOT ─── */
(async function () {
  try {
    const r = await fetch('/api/stats/live');
    const trust = await r.json();
    const el = document.getElementById('trust-online');
    if (el && trust.online) el.textContent = fmt(trust.online) + '+';
  } catch (e) { }

  const socket = io();
  window.socket = socket;

  socket.on('balanceUpdate', (data) => {
    console.log("Balance update received:", data);
    S.user.peks = data.peks;
    updateSB();
    toast('PëKs Updated! 🏅', data.reason, '✨');
    spawnXP(window.innerWidth - 100, 100, data.amt);
  });

  socket.on('voteUpdate', (data) => {
    const ue = document.getElementById('ups-' + data.postId);
    const de = document.getElementById('dns-' + data.postId);
    if (ue) ue.textContent = fmt(data.votes);
    if (de) de.textContent = fmt(data.dn);
    const p = S.posts.find(x => x.id === data.postId);
    if (p) { p.votes = data.votes; p.dn = data.dn; }

    const hue = document.getElementById('ht-up-' + data.postId);
    const hde = document.getElementById('ht-dn-' + data.postId);
    if (hue) hue.textContent = fmt(data.votes);
    if (hde) hde.textContent = fmt(data.dn);

    updateTHBars(data.postId, data.votes, data.dn);
    const timer = document.getElementById('ht-timer-' + data.postId);
    if (timer && data.simulated) {
      timer.style.color = 'var(--ember)';
      setTimeout(() => { timer.style.color = ''; }, 400);
    }
  });

  socket.on('ratingUpdate', (data) => {
    const p = S.posts.find(x => x.id === data.postId);
    if (p) { p.star_avg = data.star_avg; p.star_count = data.star_count; }
    const row = document.getElementById('stars-' + data.postId);
    if (row) row.outerHTML = renderStarRow({ id: data.postId, star_avg: data.star_avg, star_count: data.star_count, user_star: p?.user_star });
  });

  socket.on('sentimentUpdate', (data) => {
    const p = S.posts.find(x => x.id === data.postId);
    if (p) p.sentiment_avg = data.sentiment_avg;
  });

  socket.on('pollUpdate', (data) => {
    const p = S.posts.find(x => x.id === data.postId);
    const el = document.getElementById('poll-' + data.postId);
    if (el) el.innerHTML = renderPollUI(data.postId, data.pollData, p?.user_poll_vote);
    if (p) p.poll_data = data.pollData;
  });

  socket.on('newPost', (post) => {
    if (S.view === 'home') {
      const c = document.getElementById('content');
      const sbar = c.querySelector('.sbar');
      if (sbar) {
        const card = mkCard(post);
        sbar.after(card);
        card.style.animation = 'tin 0.5s ease-out';
      }
    }
    S.posts.unshift(post);
    if (post.username !== S.user.username) {
      toast('New post!', `${post.username} just shared something in ${circ(post.circle_id).name}`, '✨');
    }
  });

  socket.on('newComment', (cmt) => {
    const list = document.getElementById('cl-' + cmt.post_id);
    if (list) {
      const div = document.createElement('div');
      div.className = 'citem';
      div.innerHTML = `<div class="cav" style="background:${cmt.avatar_color || 'var(--ember)'}">${ini(cmt.username)}</div><div><div class="cmeta">${cmt.username} <span style="color:var(--text3);font-weight:400;font-size:.63rem">just now</span></div><div class="ctext">${cmt.text}</div></div>`;
      list.prepend(div);
      const cn = document.getElementById('cn-' + cmt.post_id);
      if (cn) cn.textContent = parseInt(cn.textContent) + 1;
    }
  });

  if (API.token) {
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
    await initApp();
  }
})();