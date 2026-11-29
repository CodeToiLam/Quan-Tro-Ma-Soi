let state = {
  roomCode: null, isHost: true, myClientName: '',
  phase: 'setup', players: [], roleCounts: {}, myCombos: [], currentComboCategory: 'popular', currentRoleFilter: 'all',
  dealMode: 'auto', day: 1, stepByStepMode: true, currentStepIdx: 0,
  witchHealLeft: true, witchPoisonLeft: true, alphaCurseLeft: true,
  piUsed: false, priestBlessLeft: true, huntressArrowLeft: true, troublemakerLeft: true,
  doubleHangingToday: false, hangingsLeftToday: 1, hungSomeoneToday: false, villageLostPowers: false,
  wolfCubDiedLastPhase: false, wolvesSickThisNight: false, anyWolfDiedYet: false,
  toughGuyVictimIdx: null, vampireVictimIdx: null, lastProtectedIdx: null, idolIdx: null, idolMap: {}, hoodlumTargets: [],
  timerTotal: 120, timerRemain: 120, timerRunning: false, nightActions: {}, logs: []
};

let timerInterval = null, passPlayIndex = 0, passCardRevealed = false, lastModalSpeech = '', modalQueue = [], pendingHunters = [], undoStack = [];
let mqttClient = null, virtualConns = {}, hostConnections = [], clientConn = null;
let defTargetIdx = null, defRemain = 30, defInterval = null, defRunning = false, verdictKill = 0, verdictSave = 0;

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])); }
function isRealWolf(p) { return p?.role?.team === 'wolf' && !['kephanboi', 'phapsusoi'].includes(p.role.id); }
const isClient = () => !state.isHost && !!state.roomCode;
const isVillagerPowerBlocked = (role) => !!(state.villageLostPowers && role?.team === 'villager');

function setupDialogGuards() {
  ['defenseModal', 'hunterShootModal'].forEach(id => {
    document.getElementById(id)?.addEventListener('cancel', (e) => e.preventDefault());
  });
  document.getElementById('announcementModal')?.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeAnnouncementModal();
  });
}

// ---- Phòng chơi realtime ----
let playerAuthMap = {};
function getMyClientToken() {
  let tk = sessionStorage.getItem('ww_client_token');
  if (!tk) { tk = 'tk_' + Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem('ww_client_token', tk); }
  return tk;
}

const MQTT_BROKER_URL = 'wss://broker.emqx.io:8084/mqtt';

function updateRoomStatusUI() {
  const cntEl = document.getElementById('uiPlayerCount');
  if (cntEl) cntEl.innerText = state.players.length;

  const badge = document.getElementById('headerRoomBadge');
  const quickSt = document.getElementById('setupRoomQuickStatus');
  const connSt = document.getElementById('uiRoomConnectedCnt');
  const codeEl = document.getElementById('uiRoomCode');
  const qrImg = document.getElementById('uiRoomQrImg');

  if (!state.roomCode) {
    badge?.classList.add('hidden');
    if (codeEl) codeEl.innerText = '----';
    qrImg?.classList.add('hidden');
    if (quickSt) quickSt.innerHTML = 'Chưa mở phòng. Tạo mã hoặc vào bằng QR.';
    if (connSt) connSt.innerText = 'Đang chờ tạo phòng...';
    return;
  }

  if (badge) {
    badge.innerText = `Phòng: ${state.roomCode}`;
    badge.classList.remove('hidden');
  }
  if (codeEl) codeEl.innerText = state.roomCode;
  if (qrImg && state.isHost) {
    const joinUrl = `${window.location.origin}${window.location.pathname}?room=${state.roomCode}`;
    const targetSrc = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(joinUrl)}`;
    if (qrImg.src !== targetSrc) qrImg.src = targetSrc;
    qrImg.classList.remove('hidden');
  }

  const onlineCnt = Object.keys(playerAuthMap || {}).length;
  const authTotal = Object.keys(state.authTokens || {}).length;
  const shownOnline = Math.max(onlineCnt, authTotal);
  const isMqttUp = !!(mqttClient && mqttClient.connected);

  if (quickSt && state.isHost) {
    quickSt.innerHTML = `${isMqttUp ? '🟢' : '⏳'} <b>Phòng #${state.roomCode}</b> • 👥 <b>${state.players.length}</b> người (${shownOnline} máy đã liên kết).`;
  }
  if (connSt && state.isHost) {
    connSt.innerText = isMqttUp
      ? `🟢 Phòng #${state.roomCode} đã online (${onlineCnt}/${state.players.length} máy đang kết nối trực tuyến)`
      : `⏳ Đang kết nối máy chủ Phòng #${state.roomCode}...`;
  }
}

function initRealtimeBus() {
  const savedNick = localStorage.getItem('ww_my_nickname') || '';
  const nickInp = document.getElementById('joinPlayerNameInput');
  if (nickInp && savedNick) nickInp.value = savedNick;

  const urlRoom = new URLSearchParams(window.location.search).get('room');
  const savedClientRoom = sessionStorage.getItem('ww_client_room');
  if (urlRoom) {
    const cleanCode = urlRoom.trim().toUpperCase();
    document.getElementById('joinRoomCodeInput').value = cleanCode;
    if (!(state.isHost && state.roomCode === cleanCode)) {
      if (savedClientRoom === cleanCode) {
        joinOnlineRoom(cleanCode);
      } else {
        switchRoomTab('join');
        document.getElementById('roomModal')?.showModal();
        setTimeout(() => document.getElementById('joinPlayerNameInput')?.focus(), 120);
      }
    }
  } else if (savedClientRoom && !state.roomCode) {
    document.getElementById('joinRoomCodeInput').value = savedClientRoom;
    joinOnlineRoom(savedClientRoom);
  }
}

function getVirtualConn(roomCode, token) {
  if (!virtualConns[token]) {
    virtualConns[token] = {
      open: true,
      token,
      authenticatedName: null,
      send: (obj) => {
        try {
          if (mqttClient?.connected) {
            mqttClient.publish(`ww_deluxe_v2/${roomCode}/to_client/${token}`, JSON.stringify(obj), { qos: 0 });
          }
        } catch (e) {}
      }
    };
    hostConnections = Object.values(virtualConns);
  }
  return virtualConns[token];
}

function reopenHostPeerIfNeeded() {
  const urlR = new URLSearchParams(window.location.search).get('room');
  if (urlR && sessionStorage.getItem('ww_host_room') !== urlR.trim().toUpperCase()) return;
  if (!state.roomCode || !state.isHost) return;
  updateRoomStatusUI();
  if (typeof mqtt === 'undefined') {
    const statusEl = document.getElementById('uiRoomConnectedCnt');
    if (statusEl) statusEl.innerText = '❌ Thiếu thư viện MQTT (Kiểm tra mạng hoặc tải lại trang).';
    return;
  }
  try {
    if (mqttClient) { try { mqttClient.end(true); } catch (e) {} }
    virtualConns = {}; hostConnections = [];
    // Khôi phục sẵn virtualConn cho các máy đã từng xác thực trước khi F5
    Object.entries(state.authTokens || {}).forEach(([key, tk]) => {
      const p = state.players.find(x => x.name.trim().toLowerCase() === key);
      if (p && tk) {
        const vc = getVirtualConn(state.roomCode, tk);
        vc.authenticatedName = p.name.trim();
        playerAuthMap[key] = { token: tk, conn: vc };
      }
    });
    const code = state.roomCode;
    mqttClient = mqtt.connect(MQTT_BROKER_URL, {
      clean: true,
      connectTimeout: 8000,
      reconnectPeriod: 2000,
      keepalive: 15,
      clientId: 'wwh_' + code + '_' + Math.random().toString(16).slice(2, 8)
    });
    mqttClient.on('connect', () => {
      mqttClient.subscribe(`ww_deluxe_v2/${code}/to_host`, { qos: 0 }, (err) => {
        updateRoomStatusUI();
        if (!err) {
          // Phát tín hiệu gọi các máy con tự động đồng bộ lại sau khi Host F5
          mqttClient.publish(`ww_deluxe_v2/${code}/broadcast`, JSON.stringify({ type: 'HOST_PING', roomCode: code }), { qos: 0 });
          broadcastRoomState();
        }
      });
    });
    mqttClient.on('message', (topic, payload) => {
      if (topic !== `ww_deluxe_v2/${code}/to_host`) return;
      try {
        const data = JSON.parse(payload.toString());
        if (!data || !data.token) return;
        handleRealtimeMsg(data, getVirtualConn(code, data.token));
      } catch (e) {}
    });
    mqttClient.on('error', () => updateRoomStatusUI());
  } catch (e) {}
}

function openRoomModal(tab) {
  updateRoomStatusUI();
  if (tab) switchRoomTab(tab);
  document.getElementById('roomModal').showModal();
  if (tab === 'join') setTimeout(() => document.getElementById('joinPlayerNameInput')?.focus(), 120);
}
function switchRoomTab(mode) {
  document.getElementById('rtab-host').classList.toggle('tab-active', mode === 'host');
  document.getElementById('rtab-join').classList.toggle('tab-active', mode === 'join');
  document.getElementById('roomHostPanel').classList.toggle('hidden', mode !== 'host');
  document.getElementById('roomJoinPanel').classList.toggle('hidden', mode !== 'join');
}

function createOnlineRoom() {
  if (isClient()) return alert('🔒 Chỉ Chủ phòng mới dùng được chức năng này!');
  if (state.phase === 'ended' || ((state.phase === 'night' || state.phase === 'day') && confirm('V\u00e1n c\u0169 v\u1eabn \u0111ang ch\u1ea1y! B\u1ea5m [OK] \u0111\u1ec3 reset v\u1ec1 ch\u1ebf \u0111\u1ed9 Chu\u1ea9n b\u1ecb cho ph\u00f2ng m\u1edbi (ai c\u0169ng v\u00e0o \u0111\u01b0\u1ee3c), ho\u1eb7c [H\u1ee7y] \u0111\u1ec3 gi\u1eef nguy\u00ean v\u00e1n \u0111ang ch\u01a1i.'))) {
    stopTimer(); state.phase = 'setup'; state.day = 1; state.defenseState = { active: false };
    document.getElementById('headerPhaseText').innerText = 'Chu\u1ea9n b\u1ecb v\u00e1n ch\u01a1i';
    switchTab('setup');
  }
  const code = String(Math.floor(10000 + Math.random() * 90000));
  state.roomCode = code; state.isHost = true; playerAuthMap = {}; virtualConns = {}; hostConnections = []; state.authTokens = {};
  sessionStorage.removeItem('ww_client_room'); sessionStorage.setItem('ww_host_room', code);
  reopenHostPeerIfNeeded();
  saveActiveGame();
  renderSetupPlayers();
}

function closeOnlineRoom() {
  if (isClient()) return leaveClientRoom();
  if (!state.roomCode) return;
  if (!confirm(`Đóng Phòng #${state.roomCode} và ngắt kết nối các máy?`)) return;
  try {
    if (mqttClient?.connected) {
      mqttClient.publish(`ww_deluxe_v2/${state.roomCode}/broadcast`, JSON.stringify({ type: 'ROOM_CLOSED', roomCode: state.roomCode }), { qos: 0 });
    }
    mqttClient?.end(true);
  } catch (e) {}
  sessionStorage.removeItem('ww_host_room');
  mqttClient = null; state.roomCode = null; state.authTokens = {}; playerAuthMap = {}; virtualConns = {}; hostConnections = [];
  updateRoomStatusUI();
  saveActiveGame();
  renderSetupPlayers();
}

function leaveClientRoom() {
  sessionStorage.removeItem('ww_client_room'); sessionStorage.removeItem('ww_host_room');
  if (window._clientTimerIv) clearInterval(window._clientTimerIv);
  if (window._clientDefIv) clearInterval(window._clientDefIv);
  try { mqttClient?.end(true); } catch (e) {}
  mqttClient = null;
  state.roomCode = null; state.isHost = true; state.myClientName = '';
  document.body.classList.remove('client-mode', 'client-night-bg');
  document.getElementById('clientShell')?.classList.add('hidden');
  if (window.location.search.includes('room=')) {
    window.history.replaceState({}, '', window.location.pathname);
  }
  updateRoomStatusUI();
  switchTab('setup');
}

function copyRoomLink() {
  if (!state.roomCode) createOnlineRoom();
  const url = `${window.location.origin}${window.location.pathname}?room=${state.roomCode}`;
  navigator.clipboard?.writeText(url);
  showToast(`📋 Đã copy link mã #${state.roomCode}!`);
}

function joinOnlineRoom(autoCode) {
  const code = (autoCode || document.getElementById('joinRoomCodeInput').value || '').trim().toUpperCase();
  if (code.length < 4) return showToast('⚠️ Vui lòng nhập mã phòng (4-6 ký tự)!');
  const nameInp = document.getElementById('joinPlayerNameInput');
  const desiredName = Array.from((nameInp?.value || localStorage.getItem('ww_my_nickname') || '').trim()).slice(0, 20).join('');
  if (!autoCode && !desiredName) {
    const st0 = document.getElementById('joinRoomStatus');
    if (st0) st0.innerHTML = '<span class="text-warning font-bold">⚠️ Hãy nhập tên của bạn để Quản trò dễ gọi!</span>';
    nameInp?.focus();
    return;
  }
  if (desiredName) localStorage.setItem('ww_my_nickname', desiredName);
  if (typeof mqtt === 'undefined') return alert('❌ Chưa tải được thư viện kết nối MQTT. Hãy tải lại trang!');

  const btn = document.getElementById('btnJoinRoom');
  const st = document.getElementById('joinRoomStatus');
  if (btn) btn.disabled = true;
  if (st) st.innerHTML = '<span class="text-info">⏳ Đang kết nối máy chủ phòng...</span>';

  state.roomCode = code; state.isHost = false;
  const myToken = getMyClientToken();
  let joined = false;

  const resetJoinUI = (errMsg) => {
    if (btn) btn.disabled = false;
    if (st) st.innerHTML = errMsg ? `<span class="text-error font-bold">${esc(errMsg)}</span>` : '';
  };

  const timeoutId = setTimeout(() => {
    if (!joined) {
      state.roomCode = null; state.isHost = true;
      try { mqttClient?.end(true); } catch (e) {}
      resetJoinUI(`❌ Không thấy Chủ phòng #${code} phản hồi. Kiểm tra lại mã hoặc bảo Chủ phòng mở phòng!`);
    }
  }, 10000);

  try {
    if (mqttClient) { try { mqttClient.end(true); } catch (e) {} }
    mqttClient = mqtt.connect(MQTT_BROKER_URL, {
      clean: true,
      connectTimeout: 7000,
      reconnectPeriod: 2000,
      keepalive: 15,
      clientId: 'wwc_' + Math.random().toString(16).slice(2, 10)
    });
    const myTopic = `ww_deluxe_v2/${code}/to_client/${myToken}`;
    const bcTopic = `ww_deluxe_v2/${code}/broadcast`;

    mqttClient.on('connect', () => {
      if (st && !joined) st.innerHTML = '<span class="text-info">📡 Đang đồng bộ với Chủ phòng...</span>';
      mqttClient.subscribe([myTopic, bcTopic], { qos: 0 }, (err) => {
        if (err) { clearTimeout(timeoutId); resetJoinUI('❌ Lỗi đăng ký kênh nhận tin.'); return; }
        sendActionToHost({ type: 'JOIN_ROOM', roomCode: code, desiredName });
      });
    });

    mqttClient.on('message', (topic, payload) => {
      if (topic !== myTopic && topic !== bcTopic) return;
      try {
        const data = JSON.parse(payload.toString());
        if (data?.type === 'JOIN_ACCEPTED' || data?.type === 'JOIN_REJECTED') {
          joined = true; clearTimeout(timeoutId); resetJoinUI('');
        }
        handleRealtimeMsg(data);
      } catch (e) {}
    });

    mqttClient.on('error', (e) => {
      clearTimeout(timeoutId);
      resetJoinUI(`❌ Lỗi kết nối: ${e?.message || e}`);
    });
    mqttClient.on('offline', () => {
      if (joined) {
        const el = document.getElementById('clientStatusText');
        if (el) el.innerHTML = '<span class="text-warning font-bold">⚠️ Đang kết nối lại...</span>';
      }
    });
  } catch (e) { clearTimeout(timeoutId); resetJoinUI('❌ Không thể khởi tạo kết nối.'); }
}
function buildSanitizedStateForClient(viewerName) {
  const vKey = (viewerName || '').trim().toLowerCase();
  const publicLogs = (state.logs || [])
    .filter(l => !l.startsWith('🦶'))
    .map(l => l.includes('<br/>👉') ? '🌙 ' + l.split('<br/>👉')[1] : l);
  const claimedRoleCounts = {};
  state.players.forEach(p => {
    if (p.assigned && p.role?.id) claimedRoleCounts[p.role.id] = (claimedRoleCounts[p.role.id] || 0) + 1;
  });

  const me = state.players.find(p => p.name.trim().toLowerCase() === vKey);
  const intelParts = [];
  if (me && (state.dealMode === 'auto' || me.assigned)) {
    if (isRealWolf(me) || me.role.id === 'kephanboi') {
      const pack = state.players.filter(p => p !== me && isRealWolf(p)).map(p => p.name);
      intelParts.push(`🐺 Đồng bọn Sói: ${pack.length ? pack.join(', ') : 'Chỉ có mình bạn'}`);
    }
    if (me.role.id === 'hoitamdiem') {
      const twins = state.players.filter(p => p !== me && p.role.id === 'hoitamdiem').map(p => p.name);
      if (twins.length) intelParts.push(`👯 Sinh đôi cùng bạn: ${twins.join(', ')}`);
    }
    if (me.role.id === 'beholder') {
      const seers = state.players.filter(p => p.role.id === 'tientri').map(p => p.name);
      if (seers.length) intelParts.push(`🔮 Tiên Tri là: ${seers.join(', ')}`);
    }
    if (me.lover) {
      const partner = state.players.find(p => p !== me && p.lover);
      if (partner) intelParts.push(`💘 Người yêu (Cupid): ${partner.name} (${partner.role.icon} ${partner.role.name})`);
    }
  }

  return {
    roomCode: state.roomCode, phase: state.phase, day: state.day, dealMode: state.dealMode,
    roleCounts: state.roleCounts, claimedRoleCounts, secretIntel: intelParts.join(' • '),
    doubleHangingToday: state.doubleHangingToday, hangingsLeftToday: state.hangingsLeftToday,
    timerTotal: state.timerTotal, timerRemain: state.timerRemain, timerRunning: state.timerRunning,
    timerEndsAt: state.timerEndsAt || null,
    myDayVoteIdx: (state.dayVoteMap && vKey in state.dayVoteMap) ? state.dayVoteMap[vKey] : null,
    myVerdictVote: state.verdictVoteMap?.[vKey] || null,
    defenseState: state.defenseState || { active: false },
    logs: publicLogs,
    players: state.players.map(p => {
      const isMe = vKey && p.name.trim().toLowerCase() === vKey;
      const show = !p.alive || isMe || state.phase === 'ended';
      return {
        name: p.name, note: '', assigned: p.assigned, alive: p.alive,
        lover: show ? p.lover : false, charmed: show ? p.charmed : false,
        charmedBy: show ? (p.charmedBy || []) : ((p.charmedBy || []).includes('zombie') ? ['zombie'] : []),
        muted: !!p.muted, exiled: !!p.exiled, mayor: p.mayor, votes: p.votes,
        role: show ? p.role : { id: 'hidden', name: '❓ Ẩn vai', icon: '👤', team: 'unknown', desc: 'Đang ẩn' }
      };
    })
  };
}
function buildPublicStateForBroadcast() {
  const publicLogs = (state.logs || [])
    .filter(l => !l.startsWith('🦶'))
    .slice(0, 20)
    .map(l => l.includes('<br/>👉') ? '🌙 ' + l.split('<br/>👉')[1] : l);
  const compactRoleCounts = {};
  Object.entries(state.roleCounts || {}).forEach(([k, v]) => { if (v > 0) compactRoleCounts[k] = v; });
  const claimedRoleCounts = {};
  state.players.forEach(p => {
    if (p.assigned && p.role?.id) claimedRoleCounts[p.role.id] = (claimedRoleCounts[p.role.id] || 0) + 1;
  });
  return {
    roomCode: state.roomCode, phase: state.phase, day: state.day, dealMode: state.dealMode,
    roleCounts: compactRoleCounts, claimedRoleCounts,
    doubleHangingToday: state.doubleHangingToday, hangingsLeftToday: state.hangingsLeftToday,
    timerTotal: state.timerTotal, timerRemain: state.timerRemain, timerRunning: state.timerRunning,
    timerEndsAt: state.timerEndsAt || null,
    dayVoteMap: state.dayVoteMap || {},
    verdictVoteMap: state.verdictVoteMap || {},
    defenseState: state.defenseState || { active: false },
    logs: publicLogs,
    players: state.players.map(p => {
      const reveal = !p.alive || state.phase === 'ended';
      return {
        name: p.name, note: '', assigned: p.assigned, alive: p.alive,
        lover: reveal ? p.lover : false,
        charmed: reveal ? p.charmed : false,
        charmedBy: reveal ? (p.charmedBy || []) : ((p.charmedBy || []).includes('zombie') ? ['zombie'] : []),
        muted: !!p.muted, exiled: !!p.exiled, mayor: p.mayor, votes: p.votes,
        role: reveal ? { id: p.role.id, name: p.role.name, icon: p.role.icon, team: p.role.team } : { id: 'hidden', name: '❓ Ẩn vai', icon: '👤', team: 'unknown' }
      };
    })
  };
}

function sendPrivateCardToConn(c) {
  if (!c || !c.open || !c.authenticatedName) return;
  const vKey = c.authenticatedName.trim().toLowerCase();
  const me = state.players.find(p => p.name.trim().toLowerCase() === vKey);
  if (!me) return;
  const full = buildSanitizedStateForClient(c.authenticatedName);
  c.send({
    type: 'PRIVATE_SYNC', roomCode: state.roomCode,
    privateData: {
      name: me.name, assigned: me.assigned,
      role: me.role, lover: me.lover, charmed: me.charmed, charmedBy: me.charmedBy || [],
      secretIntel: full.secretIntel || ''
    }
  });
}

let _bcDebounceTimer = null;
function broadcastRoomState(force = false) {
  if (!state.roomCode || !state.isHost) return;
  if (state.phase === 'night' && !force) return;
  const sendPublic = () => {
    try {
      if (mqttClient?.connected) {
        mqttClient.publish(`ww_deluxe_v2/${state.roomCode}/broadcast`, JSON.stringify({
          type: 'PUBLIC_SYNC', roomCode: state.roomCode, stateSnapshot: buildPublicStateForBroadcast()
        }), { qos: 0 });
      }
    } catch (e) {}
  };
  clearTimeout(_bcDebounceTimer);
  if (force) {
    sendPublic();
    hostConnections.forEach(c => { try { sendPrivateCardToConn(c); } catch (e) {} });
  } else {
    _bcDebounceTimer = setTimeout(sendPublic, 220);
  }
}
function broadcastTimerTick() {
  if (!state.roomCode || !state.isHost) return;
  const payload = {
    type: 'TIMER_TICK', roomCode: state.roomCode,
    remain: state.timerRemain, total: state.timerTotal,
    running: state.timerRunning,
    endsAt: state.timerRunning ? (Date.now() + state.timerRemain * 1000) : null
  };
  try {
    if (mqttClient?.connected) mqttClient.publish(`ww_deluxe_v2/${state.roomCode}/broadcast`, JSON.stringify(payload), { qos: 0 });
  } catch (e) {}
}

function sendActionToHost(actionObj) {
  actionObj.roomCode = state.roomCode;
  actionObj.token = getMyClientToken();
  try {
    if (mqttClient?.connected && state.roomCode) {
      mqttClient.publish(`ww_deluxe_v2/${state.roomCode}/to_host`, JSON.stringify(actionObj), { qos: 0 });
    }
  } catch (e) {}
}
function recalcDayVotes() {
  state.players.forEach(p => { p.votes = p.manualVotes || 0; });
  const voteMap = { ...(state.dayVoteMap || {}) };
  if (state.mummyLinkedIdx !== null && state.mummyLinkedIdx !== undefined) {
    const mummyP = state.players.find(p => p.alive && p.role.id === 'mummy');
    const slaveP = state.players[state.mummyLinkedIdx];
    if (mummyP && slaveP && slaveP.alive) {
      const mKey = mummyP.name.trim().toLowerCase();
      const sKey = slaveP.name.trim().toLowerCase();
      if (voteMap[mKey] !== undefined) voteMap[sKey] = voteMap[mKey];
    }
  }
  Object.entries(voteMap).forEach(([voterKey, targetIdx]) => {
    const voter = state.players.find(p => p.name.trim().toLowerCase() === voterKey);
    const target = state.players[targetIdx];
    const brainEaten = voter?.charmedBy?.includes('zombie');
    if (voter && voter.alive && !voter.exiled && !brainEaten && target && target.alive) {
      target.votes += (voter.mayor && !state.villageLostPowers ? 2 : 1);
    }
  });
}

function recalcVerdictVotes() {
  let k = window.manualKill || 0, s = window.manualSave || 0;
  const vMap = { ...(state.verdictVoteMap || {}) };
  if (state.mummyLinkedIdx !== null && state.mummyLinkedIdx !== undefined) {
    const mummyP = state.players.find(p => p.alive && p.role.id === 'mummy');
    const slaveP = state.players[state.mummyLinkedIdx];
    if (mummyP && slaveP && slaveP.alive) {
      const mKey = mummyP.name.trim().toLowerCase();
      const sKey = slaveP.name.trim().toLowerCase();
      if (vMap[mKey]) vMap[sKey] = vMap[mKey];
    }
  }
  Object.entries(vMap).forEach(([voterKey, vType]) => {
    const voter = state.players.find(p => p.name.trim().toLowerCase() === voterKey);
    const brainEaten = voter?.charmedBy?.includes('zombie');
    if (voter && voter.alive && !voter.exiled && !brainEaten) {
      const w = (voter.mayor && !state.villageLostPowers) ? 2 : 1;
      if (vType === 'kill') k += w; else if (vType === 'save') s += w;
    }
  });
  verdictKill = Math.max(0, k); verdictSave = Math.max(0, s);
  const kEl = document.getElementById('verdictKillCnt'), sEl = document.getElementById('verdictSaveCnt');
  if (kEl) kEl.innerText = verdictKill;
  if (sEl) sEl.innerText = verdictSave;
  if (state.defenseState) { state.defenseState.killCnt = verdictKill; state.defenseState.saveCnt = verdictSave; }
}
function getAuthenticatedVoterKey(msg, conn) {
  if (!conn || !conn.authenticatedName) return null;
  const key = conn.authenticatedName.trim().toLowerCase();
  const auth = playerAuthMap[key];
  if (!auth || auth.token !== msg.token || auth.conn !== conn) return null;
  return key;
}

function handleRealtimeMsg(msg, conn) {
  if (!msg || msg.roomCode !== state.roomCode) return;
  if (state.isHost) {
    if (msg.type === 'REQUEST_SYNC' && msg.token && conn) {
      const voterKey = getAuthenticatedVoterKey(msg, conn);
      if (voterKey) {
        conn.send({ type: 'SYNC_STATE', roomCode: state.roomCode, stateSnapshot: buildSanitizedStateForClient(conn.authenticatedName) });
        broadcastTimerTick();
      } else {
        handleRealtimeMsg({ ...msg, type: 'JOIN_ROOM' }, conn);
      }
      return;
    }
    if (msg.type === 'JOIN_ROOM' && msg.token && conn) {
      state.authTokens = state.authTokens || {};
      const matchedEntry = Object.entries(state.authTokens).find(([_, tk]) => tk === msg.token);
      let targetPlayer = matchedEntry ? state.players.find(p => p.name.trim().toLowerCase() === matchedEntry[0]) : null;
      const desired = Array.from(String(msg.desiredName || '').trim()).slice(0, 20).join('');
      const dKey = desired.toLowerCase();

      if (targetPlayer && desired && dKey !== targetPlayer.name.trim().toLowerCase()) {
        const takenByOther = state.players.some(p => p !== targetPlayer && p.name.trim().toLowerCase() === dKey);
        if (!takenByOther) {
          const oldK = targetPlayer.name.trim().toLowerCase();
          targetPlayer.name = desired;
          delete state.authTokens[oldK];
          delete playerAuthMap[oldK];
          if (state.dayVoteMap && oldK in state.dayVoteMap) { state.dayVoteMap[dKey] = state.dayVoteMap[oldK]; delete state.dayVoteMap[oldK]; }
          if (state.verdictVoteMap && oldK in state.verdictVoteMap) { state.verdictVoteMap[dKey] = state.verdictVoteMap[oldK]; delete state.verdictVoteMap[oldK]; }
          localStorage.setItem('ww_pro_players', JSON.stringify(state.players.map(p => p.name)));
          renderSetupPlayers();
        }
      }

      if (!targetPlayer) {
        if (desired && state.authTokens[dKey] && state.authTokens[dKey] !== msg.token) {
          conn.send({ type: 'JOIN_REJECTED', roomCode: state.roomCode, reason: `Tên "${desired}" đã có người dùng! Hãy thêm biệt danh (VD: ${desired} 2).` });
          return;
        }
        if (desired) {
          targetPlayer = state.players.find(p => p.name.trim().toLowerCase() === dKey && !state.authTokens[dKey]);
        }
        if (!targetPlayer) {
          const genericSeat = state.players.find(p => /^Ghế #\d+$/i.test(p.name.trim()) && !state.authTokens[p.name.trim().toLowerCase()]);
          if (genericSeat) {
            targetPlayer = genericSeat;
            if (desired) targetPlayer.name = desired;
            if (state.phase !== 'setup') { renderBoard(); renderNightWizard(); }
          } else if (state.phase !== 'setup') {
            conn.send({ type: 'JOIN_REJECTED', roomCode: state.roomCode, reason: 'V\u00e1n \u0111\u1ea5u \u0111ang ch\u1ea1y v\u00e0 kh\u00f4ng c\u00f2n gh\u1ebf tr\u1ed1ng! Nh\u1eadp \u0111\u00fang t\u00ean c\u1ee7a b\u1ea1n trong b\u00e0n, ho\u1eb7c nh\u1edd Qu\u1ea3n tr\u00f2 t\u1ea1o ph\u00f2ng m\u1edbi.' });
            return;
          } else if (!desired) {
            targetPlayer = state.players.find(p => !state.authTokens[p.name.trim().toLowerCase()]);
          }
          if (!targetPlayer) {
            if (state.players.length >= 68) {
              conn.send({ type: 'JOIN_REJECTED', roomCode: state.roomCode, reason: 'Phòng đã đạt tối đa 68 người!' });
              return;
            }
            const seatName = desired || `Ghế #${state.players.length + 1}`;
            targetPlayer = createPlayerObj(seatName);
            state.players.push(targetPlayer);
            const totalRoles = Object.values(state.roleCounts).reduce((a, b) => a + b, 0);
            if (state.players.length > totalRoles) {
              state.roleCounts['danlang'] = (state.roleCounts['danlang'] || 0) + (state.players.length - totalRoles);
              renderRoleSetup();
            }
          }
          localStorage.setItem('ww_pro_players', JSON.stringify(state.players.map(p => p.name)));
          renderSetupPlayers();
        }
      }

      const cleanName = targetPlayer.name.trim();
      const key = cleanName.toLowerCase();
      playerAuthMap[key] = { token: msg.token, conn };
      state.authTokens[key] = msg.token;
      conn.authenticatedName = cleanName;
      document.getElementById('uiRoomConnectedCnt').innerText = `🟢 Đã có ${Object.keys(playerAuthMap).length}/${state.players.length} máy kết nối!`;
      conn.send({ type: 'JOIN_ACCEPTED', roomCode: state.roomCode, playerName: cleanName });
      conn.send({ type: 'SYNC_STATE', roomCode: state.roomCode, stateSnapshot: buildSanitizedStateForClient(cleanName) });
      sendPrivateCardToConn(conn);
      broadcastRoomState(false);
      broadcastTimerTick();
    } else if (msg.type === 'CLAIM_HYBRID_ROLE') {
      const voterKey = getAuthenticatedVoterKey(msg, conn);
      if (!voterKey || state.dealMode !== 'physical') return;
      const pIdx = state.players.findIndex(p => p.name.trim().toLowerCase() === voterKey);
      const rObj = ROLES_DB.find(r => r.id === msg.roleId);
      if (pIdx < 0 || !rObj) return;
      const maxCnt = state.roleCounts[msg.roleId] || 1;
      const holders = state.players.filter((p, idx) => idx !== pIdx && p.assigned && p.role.id === msg.roleId);
      if (msg.roleId !== 'danlang' && holders.length >= maxCnt) {
        conn.send({ type: 'CLAIM_REJECTED', roomCode: state.roomCode, reason: `Vai ${rObj.name} đã đủ người nhận (${maxCnt}/${maxCnt})!` });
        broadcastRoomState();
        return;
      }
      state.players[pIdx].role = { ...rObj };
      state.players[pIdx].assigned = true;
      state.players[pIdx].mayor = (rObj.id === 'thitruong');
      if (rObj.id === 'honma' && state.day > 1) state.players[pIdx].alive = false;
      sendPrivateCardToConn(conn);
      saveActiveGame(); renderNightWizard(); renderBoard();
    } else if (msg.type === 'RENAME_PLAYER') {
      const voterKey = getAuthenticatedVoterKey(msg, conn);
      const newName = Array.from(String(msg.newName || '').trim()).slice(0, 20).join('');
      if (!voterKey || !newName) return;
      const newKey = newName.toLowerCase();
      if (newKey !== voterKey && state.players.some(p => p.name.trim().toLowerCase() === newKey)) {
        conn.send({ type: 'CLAIM_REJECTED', roomCode: state.roomCode, reason: `Tên "${newName}" đã có người dùng!` });
        return;
      }
      const pObj = state.players.find(p => p.name.trim().toLowerCase() === voterKey);
      if (!pObj) return;
      pObj.name = newName;
      delete playerAuthMap[voterKey];
      delete state.authTokens[voterKey];
      playerAuthMap[newKey] = { token: msg.token, conn };
      state.authTokens[newKey] = msg.token;
      if (state.dayVoteMap && voterKey in state.dayVoteMap) { state.dayVoteMap[newKey] = state.dayVoteMap[voterKey]; delete state.dayVoteMap[voterKey]; }
      if (state.verdictVoteMap && voterKey in state.verdictVoteMap) { state.verdictVoteMap[newKey] = state.verdictVoteMap[voterKey]; delete state.verdictVoteMap[voterKey]; }
      conn.authenticatedName = newName;
      localStorage.setItem('ww_pro_players', JSON.stringify(state.players.map(p => p.name)));
      conn.send({ type: 'JOIN_ACCEPTED', roomCode: state.roomCode, playerName: newName });
      sendPrivateCardToConn(conn);
      recalcDayVotes(); recalcVerdictVotes();
      renderSetupPlayers(); renderNightWizard(); renderBoard(); saveActiveGame();
    } else if (msg.type === 'CLIENT_VOTE') {
      const voterKey = getAuthenticatedVoterKey(msg, conn);
      if (!voterKey || state.phase !== 'day') return;
      const voter = state.players.find(p => p.name.trim().toLowerCase() === voterKey);
      if (!voter || !voter.alive || voter.exiled || voter.charmedBy?.includes('zombie') || !state.players[msg.targetIdx]?.alive) return;
      if (!state.dayVoteMap) state.dayVoteMap = {};
      if (state.dayVoteMap[voterKey] === msg.targetIdx) delete state.dayVoteMap[voterKey];
      else state.dayVoteMap[voterKey] = msg.targetIdx;
      recalcDayVotes(); saveActiveGame(); renderBoard();
    } else if (msg.type === 'CLIENT_VERDICT') {
      const voterKey = getAuthenticatedVoterKey(msg, conn);
      if (!voterKey || !state.defenseState?.active) return;
      const voterIdx = state.players.findIndex(p => p.name.trim().toLowerCase() === voterKey);
      const voter = state.players[voterIdx];
      if (!voter || !voter.alive || voter.exiled || voter.charmedBy?.includes('zombie') || voterIdx === defTargetIdx) return;
      if (voter.role.id === 'danngoc' && msg.verdictType === 'save') {
        conn.send({ type: 'CLAIM_REJECTED', roomCode: state.roomCode, reason: '🤪 Bạn là Thằng Ngốc — Luật bắt buộc phải vote TREO CỔ!' });
        return;
      }
      if (voter.role.id === 'yeuhoabinh' && msg.verdictType === 'kill') {
        conn.send({ type: 'CLAIM_REJECTED', roomCode: state.roomCode, reason: '🕊️ Bạn là Người Yêu Hòa Bình — Luật bắt buộc phải vote THA MẠNG!' });
        return;
      }
      if (!state.verdictVoteMap) state.verdictVoteMap = {};
      if (state.verdictVoteMap[voterKey] === msg.verdictType) delete state.verdictVoteMap[voterKey];
      else state.verdictVoteMap[voterKey] = msg.verdictType;
      recalcVerdictVotes(); broadcastRoomState();
    }
  } else {
    if (msg.type === 'JOIN_REJECTED') {
      state.roomCode = null; state.isHost = true; state.myClientName = '';
      document.body.classList.remove('client-mode');
      alert(`❌ Không thể vào phòng: ${msg.reason}`);
      return;
    }
    if (msg.type === 'HOST_PING') {
      sendActionToHost({ type: 'JOIN_ROOM', roomCode: state.roomCode });
      return;
    }
    if (msg.type === 'ROOM_CLOSED') {
      alert('⚠️ Chủ phòng đã đóng phòng!');
      leaveClientRoom();
      return;
    }
    if (msg.type === 'JOIN_ACCEPTED') {
      state.myClientName = msg.playerName || '';
      sessionStorage.setItem('ww_client_room', state.roomCode);
      document.body.classList.add('client-mode');
      document.getElementById('clientShell')?.classList.remove('hidden');
      const rEl = document.getElementById('cRoomCodeText');
      if (rEl) rEl.innerText = `#${state.roomCode}`;
      const nEl = document.getElementById('cMyNameText');
      if (nEl) nEl.innerText = msg.playerName || 'Người chơi';
      document.getElementById('roomModal')?.close();
      renderClientShell();
      return;
    }
    if (msg.type === 'CLAIM_REJECTED') {
      alert(`❌ ${msg.reason}`);
      return;
    }
    if (msg.type === 'TIMER_TICK') {
      syncClientTimer(msg.remain, msg.total, msg.running, msg.endsAt);
      return;
    }
    if (msg.type === 'DEFENSE_TICK') {
      syncClientDefenseTimer(msg.remain, msg.duration, msg.endsAt, msg.killCnt, msg.saveCnt);
      return;
    }
    if (msg.type === 'PRIVATE_SYNC' && msg.privateData) {
      window._myPrivateCard = msg.privateData;
      state.secretIntel = msg.privateData.secretIntel || '';
      const myKey = (state.myClientName || msg.privateData.name || '').trim().toLowerCase();
      const me = (state.players || []).find(p => p.name.trim().toLowerCase() === myKey);
      if (me) {
        me.role = msg.privateData.role || me.role;
        me.assigned = !!msg.privateData.assigned;
        me.lover = !!msg.privateData.lover;
        me.charmed = !!msg.privateData.charmed;
        me.charmedBy = msg.privateData.charmedBy || [];
      }
      renderClientShell();
      return;
    }
    if (msg.type === 'PUBLIC_SYNC' && msg.stateSnapshot) {
      const snap = msg.stateSnapshot;
      const myKey = (state.myClientName || '').trim().toLowerCase();
      const priv = window._myPrivateCard;
      const mergedPlayers = (snap.players || []).map(p => {
        const isMe = myKey && p.name.trim().toLowerCase() === myKey;
        const fullRole = (p.role?.id && p.role.id !== 'hidden') ? (ROLES_DB.find(x => x.id === p.role.id) || p.role) : p.role;
        if (isMe && priv) {
          return { ...p, role: priv.role || fullRole, assigned: priv.assigned, lover: priv.lover, charmed: priv.charmed, charmedBy: priv.charmedBy || p.charmedBy };
        }
        return { ...p, role: fullRole };
      });
      const myDayVoteIdx = (snap.dayVoteMap && myKey in snap.dayVoteMap) ? snap.dayVoteMap[myKey] : null;
      const myVerdictVote = snap.verdictVoteMap?.[myKey] || null;
      handleRealtimeMsg({
        type: 'SYNC_STATE', roomCode: msg.roomCode,
        stateSnapshot: { ...snap, players: mergedPlayers, myDayVoteIdx, myVerdictVote, secretIntel: priv?.secretIntel ?? state.secretIntel ?? '' }
      });
      return;
    }
    if (msg.type === 'SYNC_STATE' && msg.stateSnapshot) {
      state = { ...state, ...msg.stateSnapshot, isHost: false, myClientName: state.myClientName };
      document.body.classList.add('client-mode');
      syncClientTimer(state.timerRemain, state.timerTotal, state.timerRunning, state.timerEndsAt);
      renderClientShell();
      const dlg = document.getElementById('defenseModal');
      if (state.defenseState?.active && state.players[state.defenseState.targetIdx]) {
        const dp = state.players[state.defenseState.targetIdx];
        document.getElementById('defPlayerName').innerText = `${dp.name}`;
        syncClientDefenseTimer(state.defenseState.remain, state.defenseState.duration, state.defenseState.endsAt, state.defenseState.killCnt, state.defenseState.saveCnt);
        document.getElementById('defHostActionBox')?.classList.add('hidden');
        document.getElementById('defTimerControls')?.classList.add('hidden');
        document.querySelectorAll('.def-host-only').forEach(el => el.classList.add('hidden'));
        document.getElementById('boxVerdictKill')?.classList.toggle('ring-2', state.myVerdictVote === 'kill');
        document.getElementById('boxVerdictKill')?.classList.toggle('ring-error', state.myVerdictVote === 'kill');
        document.getElementById('boxVerdictSave')?.classList.toggle('ring-2', state.myVerdictVote === 'save');
        document.getElementById('boxVerdictSave')?.classList.toggle('ring-success', state.myVerdictVote === 'save');
        if (!dlg.open) dlg.showModal();
      } else {
        if (window._clientDefIv) clearInterval(window._clientDefIv);
        if (dlg?.open) dlg.close();
      }
    }
  }
}

function renameMyClientSeat() {
  const inp = document.getElementById('renameSelfInput');
  if (inp) inp.value = state.myClientName || '';
  document.getElementById('renameSelfModal')?.showModal();
  setTimeout(() => inp?.focus(), 100);
}
function confirmRenameSelf() {
  const inp = document.getElementById('renameSelfInput');
  const clean = Array.from(String(inp?.value || '').trim()).slice(0, 20).join('');
  if (!clean) return showToast('⚠️ Tên không được để trống!');
  localStorage.setItem('ww_my_nickname', clean);
  sendActionToHost({ type: 'RENAME_PLAYER', newName: clean });
  document.getElementById('renameSelfModal')?.close();
}function openMySecretCardModal() {
  if (state.dealMode === 'physical') return openHybridClaimModal();
  const meIdx = state.players.findIndex(p => p.name.trim().toLowerCase() === state.myClientName.trim().toLowerCase());
  passPlayIndex = meIdx >= 0 ? meIdx : 0;
  passCardRevealed = false;
  updatePassPlayUI();
  document.getElementById('passPlayModal').showModal();
}

function openClientVoteModal() { switchTab('board'); window.scrollTo({ top: 200, behavior: 'smooth' }); }

// ---- Lưu trữ & khởi tạo ----
function saveActiveGame() {
  try {
    if (state.isHost) {
      localStorage.setItem('ww_pro_active_game', JSON.stringify(state));
      localStorage.setItem('ww_pro_players', JSON.stringify(state.players.map(p => p.name)));
    }
  } catch (e) {}
  updateRoomStatusUI();
  broadcastRoomState();
}

function pushUndo() {
  try {
    undoStack.push(typeof structuredClone === 'function' ? structuredClone(state) : JSON.parse(JSON.stringify(state)));
    if (undoStack.length > 15) undoStack.shift();
    const b = document.getElementById('btnUndo'); if (b) b.disabled = !undoStack.length;
    saveActiveGame();
  } catch (e) {}
}

function undoLastAction() {
  if (isClient()) return alert('🔒 Chỉ Chủ phòng mới dùng được chức năng này!');
  if (!undoStack.length) return alert('Không có bước nào để hoàn tác!');
  stopTimer(); state = undoStack.pop();
  const b = document.getElementById('btnUndo'); if (b) b.disabled = !undoStack.length;
  saveActiveGame(); broadcastRoomState(true);
  document.getElementById('headerPhaseText').innerText = state.phase === 'night' ? `🌙 Đêm thứ ${state.day}` : state.phase === 'day' ? `☀️ Ngày thứ ${state.day}` : state.phase === 'ended' ? '🏁 Đã kết thúc' : 'Chuẩn bị ván chơi';
  renderSetupPlayers(); renderRoleSetup(); renderNightWizard(); renderBoard(); renderLogs(); updateTimerUI(); updateTimerUI();
  switchTab(state.phase === 'night' ? 'night' : state.phase === 'day' ? 'board' : 'setup');
}

function initApp() {
  try { JSON.parse(localStorage.getItem('ww_pro_custom_roles') || '[]').forEach(cr => { if (cr?.id && !ROLES_DB.some(r => r.id === cr.id)) ROLES_DB.unshift({ ...cr, default: 0, score: 0 }); }); } catch (e) {}
  try { state.myCombos = JSON.parse(localStorage.getItem('ww_pro_my_combos') || '[]'); } catch (e) {}
  ROLES_DB.forEach(r => state.roleCounts[r.id] = r.default || 0);

  const _uRoom = new URLSearchParams(window.location.search).get('room')?.trim().toUpperCase();
  const _sClient = sessionStorage.getItem('ww_client_room');
  const _sHost = sessionStorage.getItem('ww_host_room');
  const _skipHostRestore = (_uRoom && _sHost !== _uRoom) || (!!_sClient && !_sHost);
  let restoredFromActive = false;
  try {
    const sg = _skipHostRestore ? null : JSON.parse(localStorage.getItem('ww_pro_active_game') || 'null');
    if (sg && typeof sg === 'object') {
      state = {
        ...state,
        ...sg,
        isHost: true,
        timerRunning: false,
        idolMap: sg.idolMap || {},
        authTokens: sg.authTokens || {},
        roleCounts: { ...state.roleCounts, ...(sg.roleCounts || {}) },
        players: Array.isArray(sg.players) ? sg.players : []
      };
      restoredFromActive = true;
    }
  } catch (e) {}

  if (!restoredFromActive) {
    try { JSON.parse(localStorage.getItem('ww_pro_players') || '[]').forEach(n => state.players.push(createPlayerObj(n))); } catch (e) {}
  }

  const dmRadio = document.querySelector(`input[name="dealMode"][value="${state.dealMode || 'auto'}"]`);
  if (dmRadio) dmRadio.checked = true;
  document.querySelectorAll('input[name="dealMode"]').forEach(r => {
    r.addEventListener('change', (e) => { state.dealMode = e.target.value; saveActiveGame(); });
  });

  document.getElementById('headerPhaseText').innerText =
    state.phase === 'night' ? `🌙 Đêm thứ ${state.day}` :
    state.phase === 'day' ? `☀️ Ngày thứ ${state.day}` :
    state.phase === 'ended' ? '🏁 Đã kết thúc' : 'Chuẩn bị ván chơi';

  setupDialogGuards();
  renderSetupPlayers(); renderComboCards(); renderRoleSetup(); renderWikiModal(); updateTimerUI();
  reopenHostPeerIfNeeded();
  initRealtimeBus();
  if (state.phase === 'night' || state.phase === 'day' || state.phase === 'ended') {
    renderNightWizard(); renderBoard(); renderLogs(); updateTimerUI();
    switchTab(state.phase === 'night' ? 'night' : 'board');
  }
}
function createPlayerObj(name) {
  return { name, note: '', role: { ...ROLES_DB.find(r => r.id === 'danlang') }, assigned: false, alive: true, lover: false, charmed: false, muted: false, mayor: false, votes: 0, elderLives: 2 };
}

function pLabel(p, idx) {
  const seat = idx !== undefined ? `#${idx + 1} ` : (p.idx !== undefined ? `#${p.idx + 1} ` : '');
  const baseName = p.name.startsWith('Ghế #') ? p.name : `${seat}${p.name}`;
  const roleTag = (state.dealMode === 'auto' || p.assigned || p.role.id !== 'danlang') ? ` (${p.role.icon}${p.role.name})` : '';
  const noteStr = p.note ? ` [${p.note}]` : '';
  const statusTags = `${p.lover ? '💘' : ''}${p.charmed ? '🪈' : ''}`;
  return `${esc(baseName)}${esc(roleTag)}${esc(noteStr)}${statusTags ? ' ' + statusTags : ''}`;
}

function setPlayerNote(idx, val) {
  state.players[idx].note = Array.from(String(val ?? '').trim()).slice(0, 20).join('');
  saveActiveGame();
}

function switchTab(tab) {
  if (!state.isHost && state.roomCode && tab === 'night') {
    showToast('🔒 Chỉ Quản trò mới xem được Ban Đêm!');
    return;
  }
  ['setup', 'night', 'board', 'log'].forEach(t => {
    document.getElementById(`tab-${t}`).classList.toggle('hidden', t !== tab);
    document.getElementById(`nav-${t}`).classList.toggle('active', t === tab);
    document.getElementById(`nav-${t}`).classList.toggle('text-primary', t === tab);
  });
}

// ---- Người chơi & kịch bản ----
function addPlayer() {
  if (isClient()) return alert('🔒 Chỉ Chủ phòng mới dùng được chức năng này!');
  if (state.phase === 'night' || state.phase === 'day') return alert('Đang trong ván đấu!');
  const input = document.getElementById('playerInput');
  const names = input.value.split(',').map(s => Array.from(s.trim()).slice(0, 25).join('')).filter(Boolean);
  names.forEach(n => {
    if (state.players.length < 68 && !state.players.some(p => p.name.trim().toLowerCase() === n.toLowerCase())) {
      state.players.push(createPlayerObj(n));
    }
  });
  input.value = '';
  const totalRoles = Object.values(state.roleCounts).reduce((a, b) => a + b, 0);
  if (state.players.length > totalRoles) {
    state.roleCounts['danlang'] = (state.roleCounts['danlang'] || 0) + (state.players.length - totalRoles);
    renderRoleSetup();
  }
  renderSetupPlayers();
  saveActiveGame();
}

function renameSetupPlayer(i) {
  if (isClient()) return;
  const p = state.players[i];
  if (!p) return;
  const oldName = p.name.trim();
  const oldKey = oldName.toLowerCase();
  const newRaw = prompt(`Đổi tên cho #${i + 1} (${oldName}):`, oldName);
  if (!newRaw) return;
  const newName = Array.from(newRaw.trim()).slice(0, 20).join('');
  if (!newName || newName === oldName) return;
  const newKey = newName.toLowerCase();
  if (newKey !== oldKey && state.players.some((x, idx) => idx !== i && x.name.trim().toLowerCase() === newKey)) {
    return alert(`Tên "${newName}" đã tồn tại trong danh sách!`);
  }
  p.name = newName;
  if (state.authTokens?.[oldKey]) {
    state.authTokens[newKey] = state.authTokens[oldKey];
    delete state.authTokens[oldKey];
  }
  if (playerAuthMap?.[oldKey]) {
    playerAuthMap[newKey] = playerAuthMap[oldKey];
    if (playerAuthMap[newKey].conn) {
      playerAuthMap[newKey].conn.authenticatedName = newName;
      playerAuthMap[newKey].conn.send({ type: 'JOIN_ACCEPTED', roomCode: state.roomCode, playerName: newName });
    }
    delete playerAuthMap[oldKey];
  }
  renderSetupPlayers();
  renderBoard();
  saveActiveGame();
}

function movePlayer(i, d) {
  if (isClient()) return alert('🔒 Chỉ Chủ phòng mới dùng được chức năng này!');
  if (state.phase === 'night' || state.phase === 'day') return alert('Đang trong ván đấu!');
  const j = i + d; if (j < 0 || j >= state.players.length) return;
  [state.players[i], state.players[j]] = [state.players[j], state.players[i]];
  renderSetupPlayers();
  saveActiveGame();
}

function removePlayer(i) {
  if (isClient()) return alert('🔒 Chỉ Chủ phòng mới dùng được chức năng này!');
  if (state.phase === 'night' || state.phase === 'day') return alert('Đang trong ván đấu!');
  const removed = state.players.splice(i, 1)[0];
  if (removed) {
    const k = removed.name.trim().toLowerCase();
    if (state.authTokens) delete state.authTokens[k];
    if (playerAuthMap) delete playerAuthMap[k];
  }
  renderSetupPlayers();
  saveActiveGame();
}

function clearPlayers() {
  if (isClient()) return alert('🔒 Chỉ Chủ phòng mới dùng được chức năng này!');
  if (state.phase === 'night' || state.phase === 'day') return alert('Đang trong ván đấu!');
  state.players = [];
  state.authTokens = {};
  playerAuthMap = {};
  renderSetupPlayers();
  saveActiveGame();
}

function renderSetupPlayers() {
  const cntEl = document.getElementById('uiPlayerCount');
  if (cntEl) cntEl.innerText = state.players.length;
  const box = document.getElementById('setupPlayerBadges');
  if (!box) return;
  box.innerHTML = state.players.length ? state.players.map((p, i) => {
    const k = p.name.trim().toLowerCase();
    const isLinked = !!(state.authTokens?.[k] || playerAuthMap?.[k]);
    return `
    <div class="badge ${isLinked ? 'badge-secondary badge-outline' : 'badge-neutral'} gap-1 py-3 px-2.5 text-xs">
      <button onclick="movePlayer(${i},-1)" class="opacity-60">◀</button>
      <span onclick="renameSetupPlayer(${i})" class="cursor-pointer hover:underline" title="Bấm để đổi tên">
        ${isLinked ? '🟢' : ''}<span class="opacity-60">#${i + 1}</span> <b>${esc(p.name)}</b> ✏️
      </span>
      <button onclick="movePlayer(${i},1)" class="opacity-60">▶</button>
      <button onclick="removePlayer(${i})" class="text-error font-bold ml-1">×</button>
    </div>`;
  }).join('') : `<span class="text-xs opacity-60 italic">Trống — Khi bắt đầu máy tự tạo <b>Ghế #1..#N</b> (hoặc để người chơi quét QR tự vào)!</span>`;
  updateTotalRolesUI();
  updateRoomStatusUI();
}
function switchComboCategory(cat) {
  state.currentComboCategory = cat;
  ['mine', 'popular', 'famous', 'chaos'].forEach(c => document.getElementById(`ctab-${c}`).classList.toggle('tab-active', c === cat));
  renderComboCards();
}

function renderComboCards() {
  document.getElementById('myComboCount').innerText = state.myCombos.length;
  const grid = document.getElementById('comboCardsGrid');
  const list = state.currentComboCategory === 'mine' ? state.myCombos : DEFAULT_COMBOS.filter(c => c.category === state.currentComboCategory);
  if (state.currentComboCategory === 'mine' && !list.length) {
    grid.innerHTML = `<div class="col-span-2 p-4 rounded-xl bg-base-200 text-center text-xs">Chưa có gói riêng. Hãy chọn các lá bài ở dưới rồi bấm <b>"💾 Lưu Gói riêng"</b>!</div>`;
    return;
  }
  grid.innerHTML = list.map(c => {
    const badges = Object.entries(c.roles).filter(([_, cnt]) => cnt > 0).map(([rid, cnt]) => {
      const r = ROLES_DB.find(x => x.id === rid);
      return r ? `<span class="badge badge-xs badge-ghost">${esc(r.icon)} ${esc(r.name)}${cnt > 1 ? ` x${cnt}` : ''}</span>` : '';
    }).join(' ');
    return `
      <div class="card bg-base-200/70 border border-base-content/10">
        <div class="card-body p-3 justify-between">
          <div>
            <div class="flex justify-between items-center gap-1">
              <h3 class="font-bold text-xs sm:text-sm text-secondary">${esc(c.name)}</h3>
              ${state.currentComboCategory === 'mine' ? `<button onclick="deleteMyCombo('${c.id}')" class="btn btn-ghost btn-xs text-error">🗑️</button>` : `<span class="badge badge-xs badge-neutral shrink-0">${c.recPlayers}</span>`}
            </div>
            <p class="text-xs opacity-75 my-1">${esc(c.desc)}</p>
            <div class="flex flex-wrap gap-1 mb-2">${badges}</div>
          </div>
          <button onclick="applyCombo('${c.id}', ${state.currentComboCategory === 'mine'})" class="btn btn-xs btn-secondary w-full font-bold h-8">Áp dụng Kịch bản này</button>
        </div>
      </div>`;
  }).join('');
}

function openSaveComboModal() { document.getElementById('saveComboModal').showModal(); }
function confirmSaveMyCombo() {
  const name = Array.from(document.getElementById('myComboName').value.trim()).slice(0, 40).join('');
  const desc = Array.from(document.getElementById('myComboDesc').value.trim() || 'Gói bài tự tạo').slice(0, 100).join('');
  if (!name) return alert('Hãy đặt tên gói!');
  const roles = {};
  Object.entries(state.roleCounts).forEach(([k, v]) => { if (v > 0) roles[k] = v; });
  if (!Object.keys(roles).length) return alert('Hãy chọn ít nhất 1 lá bài!');
  state.myCombos.unshift({ id: 'my_' + Date.now(), name, desc, roles });
  localStorage.setItem('ww_pro_my_combos', JSON.stringify(state.myCombos));
  document.getElementById('myComboName').value = '';
  document.getElementById('myComboDesc').value = '';
  document.getElementById('saveComboModal').close();
  switchComboCategory('mine');
}

function deleteMyCombo(id) { state.myCombos = state.myCombos.filter(c => c.id !== id); localStorage.setItem('ww_pro_my_combos', JSON.stringify(state.myCombos)); renderComboCards(); }
function applyCombo(id, isMine) {
  const c = (isMine ? state.myCombos : DEFAULT_COMBOS).find(x => x.id === id);
  if (!c) return;
  ROLES_DB.forEach(r => state.roleCounts[r.id] = c.roles[r.id] || 0);
  renderRoleSetup();
}

function filterRoleSetup(cat) {
  state.currentRoleFilter = cat;
  ['selected', 'all', 'wolf', 'villager', 'character', 'monster'].forEach(c => {
    document.getElementById(`filter-${c}`).className = c === cat ? 'btn btn-xs btn-primary' : 'btn btn-xs btn-outline';
  });
  renderRoleSetup();
}

function changeRoleCount(roleId, delta) {
  if (isClient()) return alert('🔒 Chỉ Chủ phòng mới chỉnh được bộ bài!');
  state.roleCounts[roleId] = Math.max(0, (state.roleCounts[roleId] || 0) + delta);
  renderRoleSetup();
  saveActiveGame();
}

function fitRolesToPlayerCount() {
  if (isClient()) return;
  const pCnt = state.players.length;
  if (pCnt < 5) return autoBalanceDeckToPlayers();
  const total = Object.values(state.roleCounts).reduce((a, b) => a + b, 0);
  const diff = pCnt - total;
  if (diff > 0) {
    state.roleCounts['danlang'] = (state.roleCounts['danlang'] || 0) + diff;
  } else if (diff < 0) {
    const curVil = state.roleCounts['danlang'] || 0;
    if (curVil >= Math.abs(diff)) {
      state.roleCounts['danlang'] = curVil + diff;
    } else {
      return autoBalanceDeckToPlayers();
    }
  }
  renderRoleSetup();
  saveActiveGame();
}

function renderRoleSetup() {
  const q = (document.getElementById('roleSearchInput')?.value || '').toLowerCase();
  const list = ROLES_DB.filter(r => (state.currentRoleFilter === 'all' ? true : state.currentRoleFilter === 'selected' ? state.roleCounts[r.id] > 0 : r.category === state.currentRoleFilter) && (!q || r.name.toLowerCase().includes(q) || r.desc.toLowerCase().includes(q)));
  document.getElementById('roleListContainer').innerHTML = list.map(r => {
    const cnt = state.roleCounts[r.id] || 0;
    const sc = r.score || 0;
    const scStr = sc > 0 ? `+${sc}` : `${sc}`;
    return `
      <div class="flex justify-between items-center p-2.5 rounded-xl border ${cnt > 0 ? 'border-primary bg-primary/10' : 'border-base-content/5 bg-base-200/50'}">
        <div class="flex items-center gap-2 min-w-0 pr-1">
          <span class="text-2xl shrink-0">${esc(r.icon)}</span>
          <div class="min-w-0">
            <div class="text-xs font-bold truncate flex items-center gap-1">
              <span>${esc(r.name)}</span>
              <span class="badge badge-xs ${sc >= 0 ? 'badge-success' : 'badge-error'} badge-outline">${scStr}</span>
            </div>
            <div class="text-[11px] opacity-70 line-clamp-2 leading-tight">${esc(r.desc)}</div>
          </div>
        </div>
        <div class="join shrink-0 ml-1">
          <button onclick="changeRoleCount('${r.id}',-1)" class="btn btn-sm btn-neutral join-item px-2.5 font-bold">-</button>
          <span class="btn btn-sm btn-ghost no-animation join-item w-8 font-extrabold">${cnt}</span>
          <button onclick="changeRoleCount('${r.id}',1)" class="btn btn-sm btn-neutral join-item px-2.5 font-bold">+</button>
        </div>
      </div>`;
  }).join('');
  updateTotalRolesUI();
}

function updateTotalRolesUI() {
  const el = document.getElementById('uiRoleCount');
  const total = Object.values(state.roleCounts).reduce((a, b) => a + b, 0);
  const pCnt = state.players.length;
  if (el) el.innerText = pCnt > 0 ? `${total} / ${pCnt} người` : `${total}`;
  const stSum = document.getElementById('stickySetupSummary');
  const stFit = document.getElementById('stickyFitBtn');
  if (stSum) stSum.innerHTML = `👥 <b>${pCnt || total}</b> người • 🃏 <b>${total}</b> bài`;
  if (stFit) stFit.classList.toggle('hidden', !(pCnt >= 5 && total !== pCnt));
  let bal = 0;
  ROLES_DB.forEach(r => { bal += (state.roleCounts[r.id] || 0) * (r.score || 0); });
  const balEl = document.getElementById('uiBalanceBadge');
  if (balEl) {
    if (pCnt >= 5 && total !== pCnt) {
      balEl.innerHTML = `⚠️ Lệch bài (${total}/${pCnt}) — Bấm khớp`;
      balEl.className = 'badge badge-sm badge-error font-bold cursor-pointer animate-pulse';
      balEl.onclick = (e) => { e.stopPropagation(); fitRolesToPlayerCount(); };
    } else {
      balEl.innerText = `⚖️ Cân bằng: ${bal > 0 ? '+' + bal + ' (Lợi Dân)' : bal < 0 ? bal + ' (Lợi Sói)' : '0 (Chuẩn)'}`;
      balEl.className = `badge badge-sm font-bold ${Math.abs(bal) <= 3 ? 'badge-success' : 'badge-warning'}`;
      balEl.onclick = null;
    }
  }
}
function saveCustomRole() {
  const name = Array.from(document.getElementById('customName').value.trim()).slice(0, 30).join('');
  if (!name) return alert('Hãy nhập tên nhân vật!');
  const icon = Array.from((document.getElementById('customIcon').value || '🃏').trim()).slice(0, 2).join('');
  const desc = Array.from((document.getElementById('customDesc').value || 'Vai tự chế').trim()).slice(0, 120).join('');
  const r = { id: 'custom_' + Date.now(), name, icon, team: document.getElementById('customTeam').value, category: 'monster', default: 0, order: 48, act: 'target1', score: 0, desc };
  ROLES_DB.unshift(r); state.roleCounts[r.id] = 1;
  const saved = JSON.parse(localStorage.getItem('ww_pro_custom_roles') || '[]'); saved.push(r);
  localStorage.setItem('ww_pro_custom_roles', JSON.stringify(saved));
  document.getElementById('customName').value = ''; document.getElementById('customDesc').value = '';
  document.getElementById('customRoleModal').close(); renderRoleSetup(); renderWikiModal();
}

function isRoleInDeck(id) { return (state.roleCounts[id] || 0) > 0 || state.players.some(p => p.role.id === id); }

// ---- Bắt đầu ván & chia bài ----
function autoBalanceDeckToPlayers() {
  if (isClient()) return alert('🔒 Chỉ Chủ phòng mới dùng được!');
  const targetN = Math.max(5, state.players.length || 8);
  ROLES_DB.forEach(r => state.roleCounts[r.id] = 0);
  const wolves = Math.max(1, Math.floor(targetN / 4));
  state.roleCounts['soi'] = wolves;
  state.roleCounts['tientri'] = 1;
  state.roleCounts['baove'] = 1;
  if (targetN >= 7) state.roleCounts['phuthuy'] = 1;
  if (targetN >= 9) state.roleCounts['thosan'] = 1;
  const used = Object.values(state.roleCounts).reduce((a, b) => a + b, 0);
  state.roleCounts['danlang'] = Math.max(1, targetN - used);
  renderRoleSetup();
}

function toggleBoardPrivacy() {
  state.hideBoardRoles = !state.hideBoardRoles;
  document.getElementById('boardPlayersGrid')?.classList.toggle('board-hide-roles', !!state.hideBoardRoles);
  const btn = document.getElementById('btnTogglePrivacy');
  const btnTop = document.getElementById('btnTogglePrivacyTop');
  if (btn) btn.innerText = state.hideBoardRoles ? '👁️ Hiện vai trên bàn' : '🙈 Ẩn vai trên bàn';
  if (btnTop) btnTop.innerText = state.hideBoardRoles ? '👁️ Hiện vai' : '🙈 Ẩn vai';
}

function restartSameRoomGame() {
  if (isClient()) return alert('🔒 Chỉ Chủ phòng mới dùng được!');
  state.phase = 'setup';
  startNewGame();
}

function startNewGame() {
  if (isClient()) return alert('🔒 Chỉ Chủ phòng mới dùng được chức năng này!');
  if ((state.phase === 'night' || state.phase === 'day') && !confirm('Ván đấu đang diễn ra! Bắt đầu ván mới sẽ xóa tiến trình hiện tại?')) return;

  if (state.roleCounts['hoitamdiem'] === 1) {
    state.roleCounts['hoitamdiem'] = 2;
    renderRoleSetup();
  }
  if ((state.roleCounts['tientritapsu'] > 0 || state.roleCounts['beholder'] > 0) && !state.roleCounts['tientri']) {
    if (confirm('⚠️ Bộ bài có Tiên Tri Tập Sự / Kẻ Si Mê nhưng chưa có Tiên Tri! Tự động thêm 1 Tiên Tri nhé?')) {
      state.roleCounts['tientri'] = 1;
      renderRoleSetup();
    }
  }

  let totalRoles = Object.values(state.roleCounts).reduce((a, b) => a + b, 0);
  const savedNames = state.players.map(p => p.name).filter(Boolean);
  if (savedNames.length > 0 && savedNames.length !== totalRoles) {
    if (savedNames.length > totalRoles) {
      state.roleCounts['danlang'] = (state.roleCounts['danlang'] || 0) + (savedNames.length - totalRoles);
      totalRoles = Object.values(state.roleCounts).reduce((a, b) => a + b, 0);
      renderRoleSetup();
    } else if (savedNames.length >= 5) {
      const diff = totalRoles - savedNames.length;
      const curVil = state.roleCounts['danlang'] || 0;
      if (curVil >= diff) {
        state.roleCounts['danlang'] = curVil - diff;
        totalRoles = Object.values(state.roleCounts).reduce((a, b) => a + b, 0);
        renderRoleSetup();
      } else if (!confirm(`⚠️ Số bài (${totalRoles}) đang nhiều hơn số người trong phòng (${savedNames.length}). Máy sẽ tạo thêm ${diff} ghế phụ?`)) {
        return;
      }
    }
  }
  if (totalRoles < 5) return alert(`Hệ thống yêu cầu tối thiểu từ 5 người chơi / 5 lá bài trở lên (hiện mới có ${totalRoles} lá)!`);

  const wolfCnt = ROLES_DB.filter(r => r.team === 'wolf' && !['kephanboi', 'phapsusoi'].includes(r.id)).reduce((a, r) => a + (state.roleCounts[r.id] || 0), 0);
  const thirdCnt = ROLES_DB.filter(r => r.team === 'third').reduce((a, r) => a + (state.roleCounts[r.id] || 0), 0);
  if (wolfCnt === 0 && thirdCnt === 0) return alert('Bộ bài phải có ít nhất 1 Ma Sói hoặc Phe thứ 3 đối kháng!');
  if (wolfCnt >= totalRoles - wolfCnt) return alert(`Số lượng Ma Sói (${wolfCnt}) không được lớn hơn hoặc bằng phần còn lại của làng (${totalRoles - wolfCnt})!`);

  state.dealMode = document.querySelector('input[name="dealMode"]:checked')?.value || 'auto';
  const vil = ROLES_DB.find(r => r.id === 'danlang');

  state.players = [];
  for (let i = 0; i < totalRoles; i++) {
    const label = savedNames[i] ? savedNames[i] : `Ghế #${i + 1}`;
    state.players.push(createPlayerObj(label));
  }

  if (state.dealMode === 'auto') {
    let deck = [];
    ROLES_DB.forEach(r => { for (let i = 0; i < (state.roleCounts[r.id] || 0); i++) deck.push({ ...r }); });
    while (deck.length < totalRoles) deck.push({ ...vil });
    for (let round = 0; round < 3; round++) {
      for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    }
    state.players.forEach((p, i) => {
      p.role = { ...deck[i] };
      p.assigned = true;
      p.mayor = (p.role.id === 'thitruong');
      // Con ma chet cuoi Dem 1 de thong bao Sang Ngay 1
    });
  } else {
    state.players.forEach(p => { p.role = { ...vil }; p.assigned = false; p.mayor = false; });
  }

  if (state.nightActions) state.nightActions.lovers = [];
  undoStack = []; pendingHunters = []; modalQueue = [];
  const deckSummary = Object.entries(state.roleCounts).filter(([_, c]) => c > 0).map(([rid, c]) => { const r = ROLES_DB.find(x => x.id === rid); return `${esc(r.icon)} ${esc(r.name)} x${c}`; }).join(', ');
  Object.assign(state, {
    phase: 'night', day: 1, currentStepIdx: 0,
    witchHealLeft: true, witchPoisonLeft: true, alphaCurseLeft: true,
    piUsed: false, priestBlessLeft: true, huntressArrowLeft: true, troublemakerLeft: true,
    doubleHangingToday: false, hangingsLeftToday: 1, hungSomeoneToday: false, villageLostPowers: false,
    wolfCubDiedLastPhase: false, wolvesSickThisNight: false, anyWolfDiedYet: false,
    toughGuyVictimIdx: null, vampireVictimIdx: null, mummyLinkedIdx: null, lastProtectedIdx: null, idolIdx: null, idolMap: {}, hoodlumTargets: [],
    logs: [`🎲 <b>Bắt đầu ván đấu</b> (${totalRoles} người - Chế độ: ${state.dealMode === 'auto' ? 'Máy tự chia' : 'Bài giấy Hybrid'}). Bộ bài: ${deckSummary}`]
  });

  document.getElementById('headerPhaseText').innerText = '🌙 Đêm thứ 1';
  resetNightActions(); pushUndo(); broadcastRoomState(true); renderNightWizard(); renderBoard(); renderLogs(); updateTimerUI(); switchTab('night');

  if (state.dealMode === 'auto') runShuffleDealAnimation();
  else openHybridClaimModal();
}
function runShuffleDealAnimation() {
  const dlg = document.getElementById('shuffleAnimationModal');
  const iconEl = document.getElementById('shuffleIcon');
  const nameEl = document.getElementById('shuffleRoleName');
  const targetEl = document.getElementById('shufflePlayerTarget');
  const barEl = document.getElementById('shuffleProgressBar');
  const doneBox = document.getElementById('shuffleDoneActions');
  const cardBox = document.getElementById('shuffleCardBox');

  doneBox.classList.add('hidden');
  cardBox.classList.add('shuffle-anim');
  barEl.value = 0;
  dlg.showModal();

  const pool = ROLES_DB.filter(r => (state.roleCounts[r.id] || 0) > 0);
  let step = 0, maxSteps = 22;
  const iv = setInterval(() => {
    step++;
    const randRole = pool[Math.floor(Math.random() * pool.length)] || ROLES_DB[0];
    const randPlayer = state.players[step % state.players.length];
    iconEl.innerText = randRole.icon;
    nameEl.innerText = randRole.name;
    targetEl.innerText = `Đang trộn ngẫu nhiên cho ${randPlayer.name}...`;
    barEl.value = Math.min(100, Math.round((step / maxSteps) * 100));

    if (step >= maxSteps) {
      clearInterval(iv);
      cardBox.classList.remove('shuffle-anim');
      iconEl.innerText = '✨🃏✨';
      nameEl.innerText = `Đã chia xong ${state.players.length} lá bài!`;
      targetEl.innerText = 'Mỗi người chơi đã nhận được 1 vai trò ngẫu nhiên bí mật.';
      try { navigator.vibrate?.([80, 50, 120]); } catch (e) {}
      doneBox.classList.remove('hidden');
    }
  }, 95);
}

// ---- Khai báo vai bằng bài giấy ----
function openHybridClaimModal() {
  if (!state.players.length) return alert('Hãy bắt đầu ván đấu trước!');
  const sel = document.getElementById('hybridPlayerSelect');
  sel.innerHTML = state.players.map((p, i) => isClient() && p.name.trim().toLowerCase() !== state.myClientName.trim().toLowerCase() ? '' : `<option value="${i}">#${i + 1} ${esc(p.name)} — Hiện tại: ${p.assigned ? p.role.icon + ' ' + esc(p.role.name) : 'Chưa nhập vai'}</option>`).join('');
  renderHybridRoleChoices();
  document.getElementById('hybridClaimModal').showModal();
}

function renderHybridRoleChoices() {
  const pIdx = parseInt(document.getElementById('hybridPlayerSelect').value) || 0;
  const curP = state.players[pIdx];
  if (!curP) return;

  const activeDeckRoles = ROLES_DB.filter(r => (state.roleCounts[r.id] || 0) > 0 || r.id === 'danlang');
  document.getElementById('hybridRoleButtonsGrid').innerHTML = activeDeckRoles.map(r => {
    const maxCnt = state.roleCounts[r.id] || 0;
    const curCnt = isClient() ? (state.claimedRoleCounts?.[r.id] || 0) : state.players.filter(p => p.assigned && p.role.id === r.id).length;
    const isSelected = curP.assigned && curP.role.id === r.id;
    return `
      <button onclick="claimHybridRole(${pIdx}, '${r.id}')" class="btn btn-sm h-auto py-2 justify-start text-left ${isSelected ? 'btn-secondary font-extrabold' : 'btn-outline'}">
        <span class="text-xl mr-1">${r.icon}</span>
        <div class="leading-tight">
          <div class="text-xs font-bold">${esc(r.name)}</div>
          <div class="text-[10px] opacity-70">Đã nhận: ${curCnt}/${maxCnt}</div>
        </div>
      </button>`;
  }).join('');

  const assignedCnt = state.players.filter(p => p.assigned).length;
  document.getElementById('hybridValidationMsg').innerHTML = `📊 Tiến độ khai báo: <b>${assignedCnt} / ${state.players.length}</b> người chơi đã nhập vai trò thực tế vào App.`;
}

function claimHybridRole(pIdx, roleId) {
  const rObj = ROLES_DB.find(r => r.id === roleId);
  if (!rObj) return;
  const maxCnt = state.roleCounts[roleId] || 1;
  const usedCnt = isClient() ? (state.claimedRoleCounts?.[roleId] || 0) : state.players.filter((p, idx) => idx !== pIdx && p.assigned && p.role.id === roleId).length;
  if (isClient() && roleId !== 'danlang' && state.players[pIdx].role.id !== roleId && usedCnt >= maxCnt) {
    return alert(`⚠️ Vai ${rObj.name} đã đủ người nhận (${usedCnt}/${maxCnt})!`);
  }
  const currentHolders = state.players.filter((p, idx) => idx !== pIdx && p.assigned && p.role.id === roleId);
  if (!isClient() && roleId !== 'danlang' && currentHolders.length >= maxCnt) {
    if (!confirm(`⚠️ Vai ${rObj.name} chỉ có ${maxCnt} lá trong bộ bài (đã có ${currentHolders.map(x => x.name).join(', ')} chọn). Chuyển vai ${rObj.name} sang cho ${state.players[pIdx].name}?`)) return;
    const vil = ROLES_DB.find(r => r.id === 'danlang');
    currentHolders[0].role = { ...vil };
    currentHolders[0].assigned = false;
  }

  state.players[pIdx].role = { ...rObj };
  state.players[pIdx].assigned = true;
  state.players[pIdx].mayor = (roleId === 'thitruong');
  if (roleId === 'honma' && state.day > 1) state.players[pIdx].alive = false;

  if (!state.isHost && state.roomCode) sendActionToHost({ type: 'CLAIM_HYBRID_ROLE', playerName: state.players[pIdx].name, roleId });
  saveActiveGame(); renderHybridRoleChoices(); renderNightWizard(); renderBoard();
  const sel = document.getElementById('hybridPlayerSelect');
  sel.innerHTML = state.players.map((p, i) => isClient() && p.name.trim().toLowerCase() !== state.myClientName.trim().toLowerCase() ? '' : `<option value="${i}" ${i === pIdx ? 'selected' : ''}>#${i + 1} ${esc(p.name)} — Hiện tại: ${p.assigned ? p.role.icon + ' ' + esc(p.role.name) : 'Chưa nhập vai'}</option>`).join('');
}

// ---- Luồng ban đêm ----
function resetNightActions() {
  state.dayVoteMap = {}; state.players.forEach(p => { p.muted = false; p.exiled = false; p.votes = 0; p.manualVotes = 0; });
  state.nightActions = {
    protectedIdx: null, priestIdx: null, redirectIdx: null,
    bitten: [], alphaConvert: false, vampireIdx: null,
    healed: false, healedIdx: null, poisonedIdx: null, inspectMap: {},
    muteIdx: null, muteMap: {}, troubleTriggered: false, killMap: {},
    piperTargets: [], charmMap: {}, mentalistPair: [], lovers: state.nightActions?.lovers || []
  };
}

function renderHolderAssignBox(roleId, skipDeadWarn = false) {
  const r = ROLES_DB.find(x => x.id === roleId), max = state.roleCounts[roleId] || 1;
  const holders = state.players.map((p, i) => ({ ...p, i })).filter(p => p.role.id === roleId);
  const deadWarning = (!skipDeadWarn && holders.length > 0 && holders.every(h => !h.alive))
    ? `<div class="p-2 rounded-lg bg-warning/15 text-warning text-xs font-semibold mb-2">⚠️ Vai ${esc(r.name)} đã chết — vẫn gọi tên vài giây rồi qua bước.</div>`
    : '';

  if (state.dealMode === 'auto' || (state.day > 1 && holders.length >= max)) {
    return deadWarning + `<div class="text-xs opacity-90 mb-2 p-2 rounded-lg bg-base-200">👤 Người giữ vai <b>${esc(r.icon)} ${esc(r.name)}</b>: <b class="text-secondary">${holders.length ? holders.map(h => `#${h.i + 1} ${esc(h.name)}` + (!h.alive ? ' (Đã chết)' : '')).join(', ') : 'Chưa gán'}</b></div>`;
  }

  return deadWarning + `
    <div class="p-2.5 rounded-xl bg-base-200 border border-secondary/30 mb-3">
      <div class="text-xs font-bold text-secondary mb-1.5">👤 Ai mở mắt nhận vai ${esc(r.icon)} ${esc(r.name)}? (Chọn ${holders.length}/${max}):</div>
      <div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5">${state.players.map((p, i) => {
        const isThisRole = p.role.id === roleId;
        const hasOtherRole = !isThisRole && p.role.id !== 'danlang';
        const seatLabel = p.name.startsWith('Ghế #') ? p.name : `#${i + 1} ${p.name}`;
        return `<button onclick="assignRole(${i},'${esc(roleId)}',${max})" class="btn btn-xs h-8 ${isThisRole ? 'btn-secondary font-bold' : hasOtherRole ? 'btn-ghost opacity-45' : 'btn-outline'}">${isThisRole ? '✅ ' : hasOtherRole ? p.role.icon + ' ' : ''}${esc(seatLabel)}</button>`;
      }).join('')}</div>
    </div>`;
}

function assignRole(idx, roleId, max) {
  const vil = ROLES_DB.find(r => r.id === 'danlang'), target = ROLES_DB.find(r => r.id === roleId);
  if (state.players[idx].role.id === roleId) {
    state.players[idx].role = { ...vil };
    state.players[idx].assigned = false;
    state.players[idx].mayor = false;
  } else {
    const holders = state.players.filter(p => p.role.id === roleId);
    if (max === 1) holders.forEach(p => { p.role = { ...vil }; p.assigned = false; p.mayor = false; });
    else if (holders.length >= max) return alert(`Vai ${target.name} chỉ có tối đa ${max} lá trong bộ bài! Hãy bỏ chọn 1 người trước.`);
    state.players[idx].role = { ...target };
    state.players[idx].assigned = true;
    state.players[idx].mayor = (roleId === 'thitruong');
    if (roleId === 'honma' && state.day > 1) state.players[idx].alive = false;
  }
  saveActiveGame(); renderNightWizard(); renderBoard();
}

function getAliveCircleNeighbor(fromIdx, step) {
  const n = state.players.length;
  for (let k = 1; k < n; k++) {
    const j = (fromIdx + step * k + n) % n;
    if (state.players[j]?.alive) return j;
  }
  return null;
}

function getCircularDistance(a, b) {
  const n = state.players.length;
  const d = Math.abs(a - b);
  return Math.min(d, n - d);
}

function getNightPreview() {
  const na = state.nightActions || {};
  const effectiveBitten = (na.bitten || []).map((b, idx) => (idx === 0 && na.redirectIdx !== null ? na.redirectIdx : b));
  const isProtected = (idx) => idx === na.protectedIdx || idx === na.priestIdx;
  const isHealed = (idx, pos = 0) => (na.healedIdx === idx) || (na.healed && na.healedIdx == null && pos === 0 && effectiveBitten[0] === idx);
  const convertingSet = new Set();
  effectiveBitten.forEach((bIdx, pos) => {
    const v = state.players[bIdx];
    if (!v || isProtected(bIdx) || isHealed(bIdx, pos)) return;
    if (v.role.id === 'kebinguyen') convertingSet.add(bIdx);
    if (na.alphaConvert && state.alphaCurseLeft && pos === 0 && v.role.id !== 'macarong') convertingSet.add(bIdx);
  });
  let wolverineClosest = false;
  const aliveWolves = state.players.map((p, i) => ({ p, i })).filter(x => x.p.alive && isRealWolf(x.p));
  const wolv = aliveWolves.find(x => x.p.role.id === 'chonwolverine');
  if (wolv && effectiveBitten.length) {
    wolverineClosest = effectiveBitten.some(vIdx => {
      const wDist = getCircularDistance(wolv.i, vIdx);
      const minDist = Math.min(...aliveWolves.map(w => getCircularDistance(w.i, vIdx)));
      return wDist === minDist;
    });
  }
  return { effectiveBitten, isProtected, isHealed, convertingSet, wolverineClosest };
}

function appearsAsWolf(idx, preview) {
  const p = state.players[idx];
  if (!p) return { isWolf: false, isVampire: false };
  if (preview?.convertingSet?.has(idx)) return { isWolf: true, isVampire: false };
  if (p.role.id === 'macarong') return { isWolf: false, isVampire: true };
  const isWolf = (isRealWolf(p) && p.role.id !== 'wolfman') || ['nguoilaisoi', 'bigfoot'].includes(p.role.id);
  return { isWolf, isVampire: false };
}

function didPlayerWakeTonight(p) {
  if (!p || !p.alive || !p.role || p.role.act === 'none') return false;
  if (isVillagerPowerBlocked(p.role)) return false;
  const id = p.role.id, act = p.role.act;
  if (id === 'bloodymary') return false;
  if (id === 'soichiembao') return !!state.anyWolfDiedYet;
  if (id === 'tientritapsu') return !state.players.some(x => x.alive && x.role.id === 'tientri');
  if (id === 'nanhsoi' && state.day > 1) {
    const aliveW = state.players.filter(x => x.alive && isRealWolf(x));
    return aliveW.length <= 1;
  }
  if (id === 'soidaukho') return true;
  if (id === 'thamtu' && state.piUsed) return false;
  if (id === 'thaytu' && !state.priestBlessLeft) return false;
  if (id === 'nuthosan' && !state.huntressArrowLeft) return false;
  if (id === 'kepharoi' && !state.troublemakerLeft) return false;
  const night1Only = ['ally', 'cupid', 'idol', 'hoodlum', 'minion', 'beholder', 'count'];
  if (act === 'passive') return false;
  if (night1Only.includes(act)) return state.day === 1;
  return true;
}

function setMute(rid, idx) {
  if (!NA().muteMap) NA().muteMap = {};
  NA().muteMap[rid] = NA().muteMap[rid] === idx ? null : idx;
  saveActiveGame(); renderNightWizard();
}

function buildNightStepsList() {
  const alive = state.players.map((p, idx) => ({ ...p, idx })).filter(p => p.alive);
  const na = state.nightActions;
  const bigBadAlive = state.players.some(p => p.alive && p.role.id === 'soitrum') && !state.anyWolfDiedYet;
  const maxBites = (state.wolfCubDiedLastPhase ? 2 : 1) + (bigBadAlive ? 1 : 0);
  const aliveRealWolves = alive.filter(p => isRealWolf(p));
  const onlyVegWolf = aliveRealWolves.length > 0 && aliveRealWolves.every(p => p.role.id === 'soianchay');
  const steps = [{ title: `🌙 Bắt đầu Đêm thứ ${state.day}`, say: 'Mọi người hãy ngủ đi! Tất cả nhắm mắt lại.', gesture: 'Kiểm tra mọi người đã nhắm mắt rồi qua bước.', controls: '' }];

  if (state.day === 3 && isRoleInDeck('sayruou')) {
    const drunkIdx = state.players.findIndex(p => p.role.id === 'sayruou' && p.alive);
    if (drunkIdx >= 0) {
      steps.push({
        title: `🍺 Say Rượu tỉnh rượu (Đêm 3)`,
        say: `Mời Say Rượu dậy nhận vai trò thực sự!`,
        gesture: `Chọn vai trò thật cho #${drunkIdx + 1} ${esc(state.players[drunkIdx].name)}:`,
        controls: `<select onchange="if(this.value){state.players[${drunkIdx}].role={...ROLES_DB.find(r=>r.id===this.value)};saveActiveGame();renderNightWizard();renderBoard();showToast('Đã đổi vai cho Say Rượu!')}" class="select select-bordered select-sm w-full"><option value="">-- Chọn vai trò thật của Say Rượu --</option>${ROLES_DB.filter(x => x.id !== 'sayruou').map(x => `<option value="${esc(x.id)}">${esc(x.icon)} ${esc(x.name)}</option>`).join('')}</select>`
      });
    }
  }

  const preview = getNightPreview();
  const effectiveBitten = preview.effectiveBitten;
  const effOrder = (r) => ((r.id === 'soichiembao' && state.anyWolfDiedYet) || (r.id === 'soidaukho' && state.day > 1) || r.act === 'bigbad') ? 12 : r.order;
  const activeRoles = ROLES_DB.filter(r => r.act !== 'none' && isRoleInDeck(r.id)).sort((a, b) => effOrder(a) - effOrder(b));
  let wolfPackAdded = false;

  const pushWolfPackStep = () => {
    if (wolfPackAdded) return;
    wolfPackAdded = true;
    const assignHtml = activeRoles.filter(x => x.act === 'wolf' || x.id === 'soitrum' || x.id === 'soidaukho' || (x.id === 'soichiembao' && state.anyWolfDiedYet)).map(w => renderHolderAssignBox(w.id)).join('');
    const disableBite = state.wolvesSickThisNight || onlyVegWolf;
    const extraHints = [];
    if (bigBadAlive) extraHints.push('👹 Sói Trùm còn sống & chưa có Sói chết (+1 lượt cắn)');
    if (state.day > 1 && aliveRealWolves.length > 1 && aliveRealWolves.some(w => w.role.id === 'nanhsoi')) extraHints.push('🦷 Lưu ý: Nanh Sói KHÔNG thức dậy vì vẫn còn Sói khác sống');
    if (preview.wolverineClosest) extraHints.push('<span class="text-warning font-bold">🦡 TIẾNG KIM LOẠI! Wolverine đang ngồi gần nạn nhân nhất!</span>');
    steps.push({
      title: `🐺 Đàn Ma Sói (${state.wolvesSickThisNight ? 'Bị ốm - Mất lượt' : onlyVegWolf ? 'Sói Ăn Chay - Không cắn' : `Cắn tối đa ${maxBites}`})`,
      say: disableBite ? 'Ma Sói dậy... Đêm nay không thể cắn người!' : 'Ma Sói dậy đi! Đêm nay thống nhất cắn ai?',
      gesture: extraHints.length ? extraHints.join(' • ') : 'Chọn nạn nhân bị Sói chỉ tay cắn:',
      controls: assignHtml + (disableBite ? '' : `
        <div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">${alive.map(p => `<button onclick="toggleBite(${p.idx},${maxBites})" class="btn btn-sm ${na.bitten.includes(p.idx) ? 'btn-error' : 'btn-outline'}">🩸 ${esc(p.role.icon)} ${pLabel(p)}</button>`).join('')}</div>
        ${isRoleInDeck('soidaudan') ? `<button onclick="toggleFlag('alphaConvert')" ${!state.alphaCurseLeft || !na.bitten.length ? 'disabled' : ''} class="btn btn-xs mt-2 ${na.alphaConvert ? 'btn-secondary' : 'btn-outline'}">🩸 Sói Alpha: Hóa Sói nạn nhân đầu tiên (1 lần)</button>` : ''}`)
    });
  };

  activeRoles.forEach(r => {
    const isNight1Only = ['passive', 'ally', 'cupid', 'idol', 'hoodlum', 'minion', 'beholder', 'count'].includes(r.act);
    if (r.id === 'honma' && state.day > 1 && state.players.some(p => p.role.id === 'honma' && !p.alive)) {
      steps.push({ title: '💨 Con Ma (Gợi ý ban đêm)', say: 'Mời Con Ma mở mắt viết 1 chữ cái gợi ý lên giấy cho dân làng.', gesture: 'Chỉ được viết 1 chữ cái (không viết tên riêng).', controls: renderHolderAssignBox('honma', true) });
      return;
    }
    if (r.id === 'soidaukho' && state.day > 1) { pushWolfPackStep(); return; }
    if (r.act === 'bigbad') { pushWolfPackStep(); return; }
    if (state.day > 1 && isNight1Only && !(r.id === 'soichiembao' && state.anyWolfDiedYet)) return;
    if (r.act === 'bloodymary' && !state.players.some(p => p.role.id === 'bloodymary' && !p.alive)) return;

    if (r.act === 'wolf' || (r.id === 'soichiembao' && state.day > 1 && state.anyWolfDiedYet)) {
      pushWolfPackStep();
      return;
    }

    const assignBox = renderHolderAssignBox(r.id, r.act === 'bloodymary');
    if (isVillagerPowerBlocked(r)) {
      steps.push({
        title: `${esc(r.icon)} ${esc(r.name)} (Mất phép)`,
        say: `Mời ${r.name} dậy...`,
        gesture: '⚠️ Già Làng đã bị treo cổ — toàn bộ Dân mất kỹ năng đặc biệt.',
        controls: assignBox
      });
      return;
    }
    const picked = na.inspectMap[r.id] ?? null;
    const pObj = (picked !== null && !Array.isArray(picked)) ? state.players[picked] : null;

    switch (r.act) {
      case 'passive':
      case 'ally':
        steps.push({ title: `${esc(r.icon)} ${esc(r.name)} (Đêm 1)`, say: `Mời ${r.name} mở mắt nhận diện.`, gesture: esc(r.desc), controls: assignBox });
        break;
      case 'minion':
      case 'beholder': {
        const listNames = r.act === 'minion' ? state.players.filter(p => isRealWolf(p)).map(p => pLabel(p)).join(', ') : state.players.filter(p => p.role.id === 'tientri').map(p => pLabel(p)).join(', ');
        steps.push({ title: `${esc(r.icon)} ${esc(r.name)} (Đêm 1)`, say: `Mời ${r.name} mở mắt nhận diện (${r.act === 'minion' ? 'Đàn Sói' : 'Tiên Tri'} giơ ngón cái).`, gesture: `Danh sách: <b>${listNames || 'Không có'}</b>`, controls: assignBox });
        break;
      }
      case 'count': {
        const mid = Math.ceil(state.players.length / 2);
        const half1 = state.players.slice(0, mid).filter(p => p.alive && isRealWolf(p)).length;
        const half2 = state.players.slice(mid).filter(p => p.alive && isRealWolf(p)).length;
        steps.push({ title: `💃 Bá Tước (Đêm 1)`, say: `Mời Bá Tước nhận số lượng Sói mỗi nửa làng.`, gesture: `📊 Ghế #1..#${mid}: <b>${half1} Sói</b> • Ghế #${mid + 1}..#${state.players.length}: <b>${half2} Sói</b>`, controls: assignBox });
        break;
      }
      case 'cupid':
        steps.push({ title: '💘 Thần Tình Yêu (Cupid)', say: 'Mời Cupid chọn 2 người yêu nhau, sau đó chạm vai 2 người đó mở mắt nhìn nhau!', gesture: 'Chọn 2 người được ghép đôi:', controls: assignBox + `<div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">${alive.map(p => `<button onclick="toggleArr(state.nightActions.lovers,${p.idx},2,true)" class="btn btn-sm ${na.lovers.includes(p.idx) ? 'btn-secondary' : 'btn-outline'}">💘 ${esc(p.role.icon)} ${pLabel(p)}</button>`).join('')}</div>` });
        break;
      case 'idol': {
        const idTargetIdx = state.idolMap?.[r.id] ?? null;
        const idTargetObj = idTargetIdx !== null ? state.players[idTargetIdx] : null;
        const nostraInfo = (r.id === 'nostradamus' && idTargetObj) ? `<div class="mt-2 p-2 rounded-lg bg-base-200 text-xs font-bold">🌌 Phe của ${pLabel(idTargetObj)}: <span class="text-warning">${idTargetObj.role.team === 'wolf' ? '🐺 PHE MA SÓI' : idTargetObj.role.team === 'third' ? '🧛 PHE THỨ 3' : '🌾 PHE DÂN LÀNG'}</span></div>` : '';
        steps.push({ title: `${esc(r.icon)} ${esc(r.name)} (Đêm 1)`, say: `Mời ${r.name} chọn 1 mục tiêu gắn kết.`, gesture: esc(r.desc), controls: assignBox + `<div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">${alive.map(p => `<button onclick="setIdol('${r.id}',${p.idx})" class="btn btn-sm ${idTargetIdx === p.idx ? 'btn-accent' : 'btn-outline'}">${esc(p.role.icon)} ${pLabel(p)}</button>`).join('')}</div>${nostraInfo}` });
        break;
      }      case 'hoodlum':
        steps.push({ title: '🥊 Du Côn (Đêm 1)', say: 'Mời Du Côn chọn 2 mục tiêu.', gesture: r.desc, controls: assignBox + `<div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">${alive.map(p => `<button onclick="toggleArr(state.hoodlumTargets,${p.idx},2,false)" class="btn btn-sm ${state.hoodlumTargets.includes(p.idx) ? 'btn-warning' : 'btn-outline'}">🥊 ${p.role.icon} ${pLabel(p)}</button>`).join('')}</div>` });
        break;
      case 'cursed': {
        const cHolders = state.players.filter(p => p.role.id === 'kebinguyen' || p.role.name.includes('Kẻ Bị Nguyền'));
        const turned = cHolders.some(p => p.role.team === 'wolf' || p.role.id === 'macarong') || effectiveBitten.some(idx => state.players[idx]?.role?.id === 'kebinguyen' && idx !== na.protectedIdx && idx !== na.priestIdx);
        steps.push({ title: `🧟 Kẻ Bị Nguyền Rủa`, say: `Mời Kẻ Bị Nguyền Rủa dậy nhận dấu hiệu xem đã hóa Sói chưa.`, gesture: `Trạng thái thực tế (đã trừ Bảo vệ/Yêu tinh): <b>${turned ? '🐺 ĐÃ HÓA SÓI (Gật đầu)' : '🌾 VẪN LÀ NGƯỜI TỐT (Lắc đầu)'}</b>`, controls: assignBox });
        break;
      }
      case 'guard':
      case 'priest': {
        const key = r.act === 'guard' ? 'protectedIdx' : 'priestIdx';
        steps.push({ title: `${esc(r.icon)} ${esc(r.name)}`, say: `Mời ${r.name} dậy chọn 1 người.`, gesture: esc(r.desc), controls: assignBox + `<div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">${alive.map(p => `<button onclick="setAct('${key}',${p.idx})" ${(r.act === 'guard' && state.lastProtectedIdx === p.idx) || (r.act === 'priest' && !state.priestBlessLeft) ? 'disabled' : ''} class="btn btn-sm ${na[key] === p.idx ? 'btn-success' : 'btn-outline'}">${esc(p.role.icon)} ${pLabel(p)}</button>`).join('')}</div>` });
        break;
      }
      case 'redirect': {
        const vIdx = na.bitten[0];
        let neighborHtml = '<div class="text-xs opacity-70">Đêm nay Sói chưa cắn ai.</div>';
        if (vIdx !== undefined && state.players[vIdx]) {
          const n = state.players.length;
          const findAliveAdj = (step) => {
            for (let k = 1; k < n; k++) {
              const j = (vIdx + step * k + n) % n;
              if (state.players[j].alive) return j;
            }
            return null;
          };
          const candIdxs = Array.from(new Set([findAliveAdj(-1), findAliveAdj(1)].filter(x => x !== null && x !== vIdx)));
          neighborHtml = `<div class="text-xs mb-2">🩸 Nạn nhân của Sói: <b class="text-error">${pLabel(state.players[vIdx])}</b></div>` +
            `<div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">${candIdxs.map(j => { const p = state.players[j]; return `<button onclick="setAct('redirectIdx',${j})" class="btn btn-sm ${na.redirectIdx === j ? 'btn-success' : 'btn-outline'}">↪️ ${esc(p.role.icon)} ${pLabel(p)}</button>`; }).join('')}</div>`;
        }
        steps.push({ title: `${esc(r.icon)} ${esc(r.name)}`, say: `Mời ${r.name} dậy xem nạn nhân của Sói.`, gesture: 'Chọn chuyển sang người ngồi cạnh (hoặc bỏ qua):', controls: assignBox + neighborHtml });
        break;
      }
      case 'seer':
      case 'apprentice':
      case 'aura':
      case 'mystic':
      case 'sorceress': {
        const blocked = r.act === 'apprentice' && state.players.some(p => p.role.id === 'tientri' && p.alive);
        let resHtml = '';
        if (pObj) {
          if (r.act === 'mystic') {
            resHtml = `<div class="mt-2 p-2.5 rounded-xl bg-base-200 text-xs font-bold">👁️ Soi ${pLabel(pObj)}: <span class="text-warning">Chức năng chính xác là ${esc(pObj.role.icon)} ${esc(pObj.role.name)}</span></div>`;
          } else if (r.act === 'aura') {
            const hasAura = !['danlang', 'soi', 'nguoilaisoi', 'kebinguyen'].includes(pObj.role.id);
            resHtml = `<div class="mt-2 p-2.5 rounded-xl bg-base-200 text-xs font-bold">✨ Soi ${pLabel(pObj)}: ${hasAura ? '<span class="text-warning">✨ GẬT ĐẦU (Có chức năng đặc biệt!)</span>' : '<span class="text-success">👍 LẮC ĐẦU (Dân thường / Sói thường)</span>'}</div>`;
          } else if (r.act === 'sorceress') {
            const isSeer = pObj.role.id.startsWith('tientri');
            resHtml = `<div class="mt-2 p-2.5 rounded-xl bg-base-200 text-xs font-bold">🌑 Soi ${pLabel(pObj)}: ${isSeer ? '<span class="text-error">🔮 GẬT ĐẦU (Đúng là Tiên Tri!)</span>' : '<span class="text-success">👎 LẮC ĐẦU (Không phải Tiên Tri)</span>'}</div>`;
          } else {
            const scan = appearsAsWolf(picked, preview);
            resHtml = `<div class="mt-2 p-2.5 rounded-xl bg-base-200 text-xs font-bold">🔮 Soi ${pLabel(pObj)}: ${scan.isWolf ? '<span class="text-error">🐺👍 GẬT ĐẦU (Là Ma Sói!)</span>' : scan.isVampire ? '<span class="text-warning">🧛 LẮC ĐẦU (Là Ma Cà Rồng — không phải Ma Sói theo luật chuẩn)</span>' : '<span class="text-success">👎 LẮC ĐẦU (Người bình thường)</span>'}</div>`;
          }
        }
        steps.push({ title: `${esc(r.icon)} ${esc(r.name)}`, say: `Mời ${r.name} dậy soi 1 người.`, gesture: blocked ? '⏳ Tiên Tri chính còn sống — chưa kích hoạt.' : esc(r.desc), controls: assignBox + (blocked ? '' : `<div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">${alive.map(p => `<button onclick="setInspect('${r.id}',${p.idx})" class="btn btn-sm ${picked === p.idx ? 'btn-info' : 'btn-outline'}">👁️ ${esc(p.role.icon)} ${pLabel(p)}</button>`).join('')}</div>${resHtml}`) });
        break;
      }
      case 'mentalist': {
        const pair = na.mentalistPair || [];
        let mHtml = '';
        if (pair.length === 2) {
          const p1 = state.players[pair[0]], p2 = state.players[pair[1]];
          const sameTeam = p1.role.team === p2.role.team && (p1.role.team !== 'third' || p1.role.id === p2.role.id);
          mHtml = `<div class="mt-2 p-2.5 rounded-xl bg-base-200 text-xs font-bold">🧠 So sánh ${pLabel(p1)} & ${pLabel(p2)}: ${sameTeam ? '<span class="text-success">👍 CÙNG PHE!</span>' : '<span class="text-error">👎 KHÁC PHE!</span>'}</div>`;
        }
        steps.push({ title: `🧠 Nhà Tinh Thần Học`, say: `Mời Nhà Tinh Thần Học chỉ định 2 người chơi để kiểm tra xem họ có cùng phe hay không.`, gesture: r.desc, controls: assignBox + `<div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">${alive.map(p => `<button onclick="toggleArr(state.nightActions.mentalistPair,${p.idx},2,false)" class="btn btn-sm ${pair.includes(p.idx) ? 'btn-info' : 'btn-outline'}">🧠 ${p.role.icon} ${pLabel(p)}</button>`).join('')}</div>${mHtml}` });
        break;
      }
      case 'pi': {
        const centerIdx = (typeof na.inspectMap[r.id] === 'number') ? na.inspectMap[r.id] : null;
        let trioIdxs = [], trioHtml = '';
        if (centerIdx !== null && state.players[centerIdx]) {
          const leftIdx = getAliveCircleNeighbor(centerIdx, -1);
          const rightIdx = getAliveCircleNeighbor(centerIdx, 1);
          trioIdxs = Array.from(new Set([leftIdx, centerIdx, rightIdx].filter(x => x !== null)));
          const hasW = trioIdxs.some(i => appearsAsWolf(i, preview).isWolf);
          trioHtml = `<div class="mt-2 p-2.5 rounded-xl bg-base-200 text-xs space-y-1">
            <div>🕵️ Nhóm 3 người theo vòng tròn: <b>${trioIdxs.map(i => (i === centerIdx ? '🎯 ' : '') + pLabel(state.players[i], i)).join(' + ')}</b></div>
            <div class="font-extrabold">${hasW ? '<span class="text-error">🐺👍 GẬT ĐẦU (CÓ ít nhất 1 Ma Sói trong 3 người này!)</span>' : '<span class="text-success">✅👎 LẮC ĐẦU (Cả 3 người đều không phải Sói!)</span>'}</div>
          </div>`;
        }
        steps.push({ title: `${esc(r.icon)} ${esc(r.name)}`, say: `Mời ${r.name} chỉ vào 1 người để kiểm tra người đó và 2 người ngồi sát 2 bên.`, gesture: `Bấm vào <b>1 người ở giữa</b> — máy tự động gộp 2 người sống ngồi sát trái & phải theo vòng tròn ghế:`, controls: assignBox + (state.piUsed ? `<div class="text-xs text-warning">Thám Tử đã dùng quyền năng 1 lần duy nhất trong ván.</div>` : `<div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">${alive.map(p => `<button onclick="setInspect('${r.id}',${p.idx})" class="btn btn-sm ${centerIdx === p.idx ? 'btn-warning font-bold' : trioIdxs.includes(p.idx) ? 'btn-info btn-outline' : 'btn-outline'}">${centerIdx === p.idx ? '🎯 ' : trioIdxs.includes(p.idx) ? '↔️ ' : ''}${p.role.icon} ${pLabel(p)}</button>`).join('')}</div>${trioHtml}`) });
        break;
      }
      case 'witch': {
        const bittenNames = effectiveBitten.map(i => pLabel(state.players[i]) + (preview.isProtected(i) ? ' <span class="text-success">(🛡️ Đã được Bảo vệ/Thầy tu cứu)</span>' : '')).join(', ');
        const healBtns = !state.witchHealLeft
          ? `<div class="badge badge-ghost badge-sm mb-2">🧪 Đã hết Bình Cứu</div>`
          : !effectiveBitten.length
            ? `<div class="text-xs opacity-70 mb-2">Đêm nay không có ai bị Sói cắn.</div>`
            : `<div class="flex flex-wrap gap-1.5 mb-2">${effectiveBitten.map(bIdx => {
                const isH = (na.healedIdx === bIdx) || (na.healed && na.healedIdx === undefined && bIdx === effectiveBitten[0]);
                return `<button onclick="setWitchHeal(${bIdx})" class="btn btn-sm ${isH ? 'btn-success font-bold' : 'btn-outline'}">🧪 ${isH ? 'Đang Cứu: ' : 'Cứu '} ${esc(state.players[bIdx]?.name || '')}</button>`;
              }).join('')}</div>`;
        steps.push({ title: '🧙‍♀️ Phù Thủy', say: 'Mời Phù Thủy dậy. Đêm nay người này bị tấn công, bạn có muốn cứu không? Bạn có muốn dùng bình độc giết ai không?', gesture: `KHÔNG đọc tên! Chỉ tay im lặng vào: <b class="text-error">${bittenNames || 'Không ai'}</b>. (Được dùng cả 2 bình trong 1 đêm)`, controls: assignBox + healBtns + `<div class="text-xs font-bold opacity-75 mb-1">💀 Chọn người dùng Bình Độc (nếu có):</div><div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">${alive.map(p => `<button onclick="setAct('poisonedIdx',${p.idx})" ${!state.witchPoisonLeft ? 'disabled' : ''} class="btn btn-sm ${na.poisonedIdx === p.idx ? 'btn-warning' : 'btn-outline'}">💀 ${p.role.icon} ${pLabel(p)}</button>`).join('')}</div>` });
        break;
      }
      case 'mute': {
        if (!na.muteMap) na.muteMap = {};
        const mPick = na.muteMap[r.id] ?? null;
        steps.push({ title: `${esc(r.icon)} ${esc(r.name)}`, say: `Mời ${r.name} thức dậy chọn 1 người ${r.id === 'bagia' ? 'rời khỏi làng (không nói, không vote)' : 'bị câm (không nói)'} vào ngày mai.`, gesture: esc(r.desc), controls: assignBox + `<div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">${alive.map(p => `<button onclick="setMute('${r.id}',${p.idx})" class="btn btn-sm ${mPick === p.idx ? 'btn-secondary font-bold' : 'btn-outline'}">${p.role.icon} ${pLabel(p)}</button>`).join('')}</div>` });
        break;
      }
      case 'trouble':
        steps.push({ title: `🧨 Kẻ Phá Rối`, say: `Kẻ Phá Rối có muốn quậy phá để ngày mai làng treo cổ 2 người không?`, gesture: r.desc, controls: assignBox + (state.troublemakerLeft ? `<button onclick="toggleFlag('troubleTriggered')" class="btn btn-sm ${na.troubleTriggered ? 'btn-error font-bold' : 'btn-outline'}">🧨 ${na.troubleTriggered ? 'Đang bật: Ngày mai treo cổ 2 người!' : 'Kích hoạt Treo cổ 2 người vào ngày mai (1 lần/ván)'}</button>` : `<div class="text-xs text-warning">Đã sử dụng quyền năng trong ván này.</div>`) });
        break;
      case 'charm': {
        if (!na.charmMap) na.charmMap = {};
        const cPick = na.charmMap[r.id] ?? null;
        if (r.id === 'theblob') {
          const blobIdx = state.players.findIndex(p => p.alive && p.role.id === 'theblob');
          let nextRightIdx = null;
          if (blobIdx >= 0) {
            const n = state.players.length;
            for (let k = 1; k < n; k++) {
              const j = (blobIdx + k) % n;
              const cand = state.players[j];
              if (cand.alive && !cand.charmedBy?.includes('theblob')) { nextRightIdx = j; break; }
            }
          }
          const blobControls = nextRightIdx !== null
            ? `<button onclick="setCharm('theblob',${nextRightIdx})" class="btn btn-sm ${cPick === nextRightIdx ? 'btn-accent font-bold' : 'btn-outline'} w-full">🦠 Xâm lấn người tiếp theo bên phải: ${pLabel(state.players[nextRightIdx], nextRightIdx)}</button>`
            : `<div class="text-xs opacity-75">Hãy gán người giữ vai Chất Nhầy để tự xác định người kế tiếp bên phải.</div>`;
          steps.push({ title: `${esc(r.icon)} ${esc(r.name)}`, say: `Chất Nhầy tự động xâm lấn người chơi tiếp theo phía tay phải.`, gesture: `Theo đúng vòng tròn chiều tay phải, mục tiêu đêm nay là người kế tiếp chưa bị hợp nhất:`, controls: assignBox + blobControls });
          break;
        }
        steps.push({ title: `${esc(r.icon)} ${esc(r.name)}`, say: `Mời ${r.name} dậy chọn 1 người.`, gesture: esc(r.desc), controls: assignBox + `<div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">${alive.filter(p => p.role.id !== r.id).map(p => { const done = p.charmedBy?.includes(r.id); return `<button onclick="setCharm('${r.id}',${p.idx})" class="btn btn-sm ${cPick === p.idx ? 'btn-accent' : done ? 'btn-ghost opacity-55' : 'btn-outline'}">${done ? '✓ ' : ''}${esc(p.role.icon)} ${pLabel(p)}</button>`; }).join('')}</div>` });
        break;
      }
      case 'insomniac': {
        const insIdx = state.players.findIndex(p => p.role.id === 'kematngu' && p.alive);
        let insMsg = 'Chọn người giữ vai Mất Ngủ để kiểm tra 2 người ngồi sát bên.';
        if (insIdx >= 0) {
          const lIdx = getAliveCircleNeighbor(insIdx, -1), rIdx = getAliveCircleNeighbor(insIdx, 1);
          const lP = lIdx !== null ? state.players[lIdx] : null, rP = rIdx !== null ? state.players[rIdx] : null;
          const woke = didPlayerWakeTonight(lP) || didPlayerWakeTonight(rP);
          insMsg = `😳 2 người sát bên (${esc(lP?.name || '?')} & ${esc(rP?.name || '?')}): <b>${woke ? '🐺👍 CÓ NGƯỜI THỨC DẬY (Gật đầu)' : '😴👎 CẢ 2 ĐỀU NGỦ (Lắc đầu)'}</b>`;
        }
        steps.push({ title: `😳 Mất Ngủ`, say: `Mời Mất Ngủ dậy nhận dấu hiệu xem 2 người bên cạnh đêm nay có thức dậy không.`, gesture: insMsg, controls: assignBox });
        break;
      }      default: {
        const pool = r.id === 'frankenstein' ? state.players.map((p, idx) => ({ ...p, idx })).filter(p => !p.alive && p.role.id !== 'danlang') : alive;
        steps.push({ title: `${esc(r.icon)} ${esc(r.name)}`, say: `Mời ${r.name} dậy chọn mục tiêu.`, gesture: esc(r.desc), controls: assignBox + (r.id === 'nuthosan' && !state.huntressArrowLeft ? `<div class="text-xs text-warning">🎯 Đã hết mũi tên.</div>` : pool.length ? `<div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">${pool.map(p => `<button onclick="setKill('${r.id}',${p.idx})" class="btn btn-sm ${na.killMap[r.id] === p.idx ? 'btn-error' : 'btn-outline'}">${esc(p.role.icon)} ${pLabel(p)}</button>`).join('')}</div>` : `<div class="text-xs opacity-70 italic">Chưa có mục tiêu hợp lệ.</div>`) });
      }
    }
  });

  if (!wolfPackAdded && activeRoles.some(r => r.team === 'wolf' && !['kephanboi', 'phapsusoi', 'soichiembao'].includes(r.id))) pushWolfPackStep();
  const summaryItems = [];
  if (na.bitten.length) summaryItems.push(`🐺 <b>Sói cắn:</b> ${na.bitten.map(i => pLabel(state.players[i])).join(', ')}${na.alphaConvert ? ' (Sói Alpha hóa Sói)' : ''}`);
  if (na.redirectIdx !== null && na.bitten.length) summaryItems.push(`🍀 <b>Yêu tinh chuyển hướng sang:</b> ${pLabel(state.players[na.redirectIdx])}`);
  if (na.protectedIdx !== null) summaryItems.push(`🛡️ <b>Bảo vệ:</b> ${pLabel(state.players[na.protectedIdx])}`);
  if (na.priestIdx !== null) summaryItems.push(`✝️ <b>Thầy tu bảo vệ:</b> ${pLabel(state.players[na.priestIdx])}`);
  if (na.healed) summaryItems.push(`🧪 <b>Phù thủy cứu:</b> ${na.healedIdx != null && state.players[na.healedIdx] ? pLabel(state.players[na.healedIdx]) : 'Nạn nhân bị cắn'}`);
  if (na.poisonedIdx !== null) summaryItems.push(`💀 <b>Phù thủy giết:</b> ${pLabel(state.players[na.poisonedIdx])}`);
  if (na.troubleTriggered) summaryItems.push(`🧨 <b>Kẻ Phá Rối:</b> Hôm nay treo cổ 2 lần!`);
  if (preview.wolverineClosest) summaryItems.push(`🦡 <b class="text-warning">CHÓ SÓI (WOLVERINE) NGỒI GẦN NẠN NHÂN NHẤT — Nhớ tạo tiếng kim loại sáng nay!</b>`);
  steps.push({
    title: `📋 Tổng kết Đêm (Đêm ${state.day})`,
    say: 'Mọi người ơi dậy đi! Hãy tìm ra Sói đang ẩn nấp trong ngôi làng yên bình này.',
    gesture: 'Kiểm tra danh sách bên dưới xem còn sót Role nào chưa gọi không rồi bấm Trời Sáng:',
    controls: (() => {
      const miss = typeof getMissingNightRoles === 'function' ? getMissingNightRoles() : [];
      const missHtml = miss.length
        ? `<div class="p-2.5 rounded-xl bg-error/15 border border-error/40 text-xs space-y-1.5 mb-2"><div class="font-extrabold text-error">⚠️ CÒN ${miss.length} ROLE CHƯA THỰC HIỆN:</div>${miss.map(m => `<div class="flex items-center justify-between gap-2"><span>• ${esc(m.reason)}</span><button onclick="jumpToNightStepByKey('${esc(m.matchKey)}')" class="btn btn-xs btn-error btn-outline shrink-0">↩️ Quay lại</button></div>`).join('')}</div>`
        : `<div class="p-2 rounded-xl bg-success/15 text-success text-xs font-bold mb-2">✅ Toàn bộ Role bắt buộc đêm nay đã thực hiện đủ!</div>`;
      return missHtml + `<div class="p-3 rounded-xl bg-base-200 text-xs space-y-1.5">${summaryItems.length ? summaryItems.map(x => `<div>• ${x}</div>`).join('') : '<div class="opacity-70 italic">Đêm nay chưa có hành động sát thương/bảo vệ nào được chọn.</div>'}</div>`;
    })()
  });
  return steps;
}

function toggleTrioInspect(rid, idx) {
  if (!Array.isArray(NA().inspectMap[rid])) NA().inspectMap[rid] = [];
  const arr = NA().inspectMap[rid], pos = arr.indexOf(idx);
  if (pos >= 0) arr.splice(pos, 1); else if (arr.length < 3) arr.push(idx);
  saveActiveGame(); renderNightWizard();
}

const NA = () => state.nightActions;
function toggleFlag(k) { NA()[k] = !NA()[k]; saveActiveGame(); renderNightWizard(); }
function setInspect(rid, idx) { NA().inspectMap[rid] = NA().inspectMap[rid] === idx ? null : idx; saveActiveGame(); renderNightWizard(); }
function setKill(rid, idx) { const m = NA().killMap; m[rid] = m[rid] === idx ? null : idx; saveActiveGame(); renderNightWizard(); }
function setCharm(rid, idx) { if (!NA().charmMap) NA().charmMap = {}; NA().charmMap[rid] = NA().charmMap[rid] === idx ? null : idx; saveActiveGame(); renderNightWizard(); }
function setIdol(rid, idx) {
  if (!state.idolMap) state.idolMap = {};
  if (state.players[idx]?.role?.id === rid) return alert('Không thể chọn chính mình!');
  state.idolMap[rid] = state.idolMap[rid] === idx ? null : idx;
  if (rid === 'nhanban') state.idolIdx = state.idolMap[rid];
  saveActiveGame(); renderNightWizard();
}
function setAct(k, idx) { state.nightActions[k] = state.nightActions[k] === idx ? null : idx; saveActiveGame(); renderNightWizard(); }
function toggleArr(arr, idx, max, syncLovers) {
  if (!syncLovers && arr === state.hoodlumTargets && state.players[idx]?.role?.id === 'ducon') return alert('Du Côn không thể chọn chính mình!');
  const pos = arr.indexOf(idx);
  if (pos >= 0) arr.splice(pos, 1); else if (arr.length < max) arr.push(idx);
  if (syncLovers) state.players.forEach((p, i) => p.lover = arr.includes(i));
  saveActiveGame(); renderNightWizard();
}
function toggleBite(idx, max) {
  const arr = state.nightActions.bitten, pos = arr.indexOf(idx);
  if (pos >= 0) arr.splice(pos, 1); else if (max === 1) state.nightActions.bitten = [idx]; else if (arr.length < max) arr.push(idx);
  if (!state.nightActions.bitten.length) { state.nightActions.alphaConvert = false; state.nightActions.healed = false; state.nightActions.healedIdx = null; state.nightActions.redirectIdx = null; }
  else if (state.nightActions.healedIdx !== null && !state.nightActions.bitten.includes(state.nightActions.healedIdx) && state.nightActions.redirectIdx !== state.nightActions.healedIdx) {
    state.nightActions.healedIdx = null; state.nightActions.healed = false;
  }
  saveActiveGame(); renderNightWizard();
}

function filterNightButtons(q) {
  const k = (q || '').trim().toLowerCase();
  document.querySelectorAll('#nightStepsContainer .grid-cols-2 > button').forEach(btn => {
    btn.classList.toggle('hidden', !!k && !btn.textContent.toLowerCase().includes(k));
  });
}

function renderNightWizard() {
  const fWrap = document.getElementById('nightQuickFilterWrap');
  const fInp = document.getElementById('nightQuickFilterInput');
  if (fWrap) fWrap.classList.toggle('hidden', state.players.filter(p => p.alive).length <= 10);
  if (fInp) fInp.value = '';
  document.getElementById('cycleTitle').innerText = `🌙 Đêm thứ ${state.day}`;
  const steps = buildNightStepsList();
  state.currentStepIdx = Math.max(0, Math.min(state.currentStepIdx, steps.length - 1));
  const box = document.getElementById('nightStepsContainer'), nav = document.getElementById('stepNavButtons');

  const cardHtml = (s, i) => {
    const hasDeadWarn = String(s.controls || '').includes('đã chết — vẫn gọi tên');
    const lockCls = (hasDeadWarn && state.dealMode === 'auto' && !window._unlockDeadStep) ? 'opacity-45 pointer-events-none select-none' : '';
    return `
    <div class="card bg-base-100 border border-primary/30 shadow-md"><div class="card-body p-3 space-y-2">
      <div class="flex justify-between items-center gap-2">
        <h3 class="font-extrabold text-sm sm:text-base text-primary leading-tight">${!state.stepByStepMode ? `<span class="badge badge-primary badge-xs mr-1">${i}</span>` : ''}${s.title}</h3>
        <button onclick="speakText(this.dataset.say)" data-say="${esc(s.say)}" class="btn btn-xs btn-secondary shrink-0">🔊 Đọc</button>
      </div>
      <div class="gm-say-box p-2.5 rounded-xl bg-primary/10 border-l-4 border-primary">
        <div class="text-[10px] font-extrabold uppercase tracking-wider text-primary mb-0.5">🗣️ ĐỌC TO</div>
        <div class="text-sm font-bold leading-snug">"${esc(s.say)}"</div>
      </div>
      <div class="gm-secret-box p-2 rounded-xl bg-warning/10 border border-dashed border-warning/50 text-xs">
        <div class="text-[10px] font-extrabold uppercase tracking-wider text-warning mb-0.5">🤫 CHỈ QUẢN TRÒ XEM</div>
        <div>${s.gesture}</div>
      </div>
      ${hasDeadWarn && state.dealMode === 'auto' ? `<div class="flex justify-between items-center gap-2 p-2 rounded-lg bg-error/15 text-error text-xs"><span>🔒 Vai đã chết — giả vờ gọi 3-5s rồi qua bước!</span><button onclick="window._unlockDeadStep=!window._unlockDeadStep;renderNightWizard()" class="btn btn-xs btn-ghost shrink-0">${window._unlockDeadStep ? '🔒 Khóa' : '🔓 Mở'}</button></div>` : ''}
      <div class="${lockCls}">${s.controls}</div>
    </div></div>`;
  };

  if (state.stepByStepMode) {
    document.getElementById('nightStepCounter').innerText = `Bước ${state.currentStepIdx + 1} / ${steps.length} ▾`;
    nav.classList.remove('hidden');
    document.getElementById('btnPrevStep').disabled = state.currentStepIdx === 0;
    document.getElementById('btnNextStep').innerText = state.currentStepIdx === steps.length - 1 ? '☀️ Trời Sáng' : 'Tiếp theo ➡️';
    box.innerHTML = cardHtml(steps[state.currentStepIdx], state.currentStepIdx + 1);
  } else {
    document.getElementById('nightStepCounter').innerText = `${steps.length} bước ▾`;
    nav.classList.add('hidden');
    box.innerHTML = steps.map((s, i) => cardHtml(s, i + 1)).join('') +
      `<button onclick="resolveNightAndStartDay()" class="btn btn-warning w-full font-extrabold h-12 mt-2 shadow-lg">☀️ TRỜI SÁNG</button>`;
  }
}

function toggleNightViewMode() { state.stepByStepMode = !state.stepByStepMode; document.getElementById('btnViewMode').innerText = state.stepByStepMode ? '📋 Toàn bộ' : '🎯 Từng bước'; renderNightWizard(); }
function prevNightStep() { if (state.currentStepIdx > 0) { state.currentStepIdx--; saveActiveGame(); renderNightWizard(); } }
function getMissingNightRoles() {
  const na = state.nightActions || {};
  const alive = state.players.filter(p => p.alive);
  const missing = [];
  const aliveHolders = (id) => state.players.filter(p => p.alive && p.role.id === id);
  const hasActiveRole = (id) => {
    if (!isRoleInDeck(id)) return false;
    const r = ROLES_DB.find(x => x.id === id);
    if (!r || isVillagerPowerBlocked(r)) return false;
    if (state.dealMode === 'auto') return aliveHolders(id).length > 0;
    const allH = state.players.filter(p => p.role.id === id);
    return allH.length === 0 || allH.some(p => p.alive);
  };

  // 1. Dan Ma Soi
  const aliveRealWolves = alive.filter(p => isRealWolf(p));
  const onlyVegWolf = aliveRealWolves.length > 0 && aliveRealWolves.every(p => p.role.id === 'soianchay');
  const wolvesCanBite = !state.wolvesSickThisNight && !onlyVegWolf && (state.dealMode === 'physical' ? ROLES_DB.some(r => r.team === 'wolf' && !['kephanboi','phapsusoi'].includes(r.id) && isRoleInDeck(r.id)) : aliveRealWolves.length > 0);
  if (wolvesCanBite) {
    const bigBadAlive = state.players.some(p => p.alive && p.role.id === 'soitrum') && !state.anyWolfDiedYet;
    const maxBites = (state.wolfCubDiedLastPhase ? 2 : 1) + (bigBadAlive ? 1 : 0);
    if (!na.bitten.length) missing.push({ matchKey: 'Đàn Ma Sói', reason: '🐺 Đàn Ma Sói chưa chọn nạn nhân bị cắn' });
    else if (maxBites >= 2 && na.bitten.length < maxBites && alive.length >= maxBites) missing.push({ matchKey: 'Đàn Ma Sói', reason: `🐺 Đêm nay Sói được cắn ${maxBites} người (mới chọn ${na.bitten.length})` });
  }

  // 2. Bao ve
  if (hasActiveRole('baove') && na.protectedIdx === null) {
    missing.push({ matchKey: 'Bảo vệ', reason: '🛡️ Bảo vệ chưa chọn người bảo vệ' });
  }

  // 3. Nhom Soi (bat buoc moi dem)
  const seerIds = ['tientri', 'tientrihaoquang', 'tientribian', 'phapsusoi'];
  if (!state.players.some(p => p.alive && p.role.id === 'tientri')) seerIds.push('tientritapsu');
  seerIds.forEach(id => {
    if (hasActiveRole(id) && (na.inspectMap?.[id] === undefined || na.inspectMap?.[id] === null)) {
      const r = ROLES_DB.find(x => x.id === id);
      missing.push({ matchKey: r.name, reason: `${r.icon} ${r.name} chưa chọn người để soi` });
    }
  });
  if (hasActiveRole('nhatinhthanhoc') && (na.mentalistPair?.length || 0) < 2) {
    missing.push({ matchKey: 'Nhà tinh thần học', reason: '🧠 Nhà tinh thần học chưa chọn đủ 2 người' });
  }

  // 4. Dem 1 bat buoc: Cupid, Du Con, Idol roles
  if (state.day === 1) {
    if (hasActiveRole('cupid') && (na.lovers?.length || 0) !== 2) {
      missing.push({ matchKey: 'Cupid', reason: '💘 Cupid chưa chọn đủ 2 người yêu nhau' });
    }
    if (hasActiveRole('ducon') && (state.hoodlumTargets?.length || 0) !== 2) {
      missing.push({ matchKey: 'Du Côn', reason: '🥊 Du Côn chưa chọn đủ 2 mục tiêu' });
    }
    ['nhanban', 'soidaukho', 'metre', 'nostradamus'].forEach(id => {
      if (hasActiveRole(id) && state.idolMap?.[id] == null) {
        const r = ROLES_DB.find(x => x.id === id);
        missing.push({ matchKey: r.name, reason: `${r.icon} ${r.name} chưa chọn mục tiêu Đêm 1` });
      }
    });
  }

  // 5. Cam noi / Roi lang / Ma Ca Rong / Xac Uop / Chupacabra / Bloody Mary / Charmers
  ['bagia', 'nguoiphuphep'].forEach(id => {
    if (hasActiveRole(id) && na.muteMap?.[id] == null) {
      const r = ROLES_DB.find(x => x.id === id);
      missing.push({ matchKey: r.name, reason: `${r.icon} ${r.name} chưa chọn mục tiêu` });
    }
  });
  ['macarong', 'mummy', 'chupacabra'].forEach(id => {
    if (hasActiveRole(id) && na.killMap?.[id] == null) {
      const r = ROLES_DB.find(x => x.id === id);
      missing.push({ matchKey: r.name, reason: `${r.icon} ${r.name} chưa chọn mục tiêu` });
    }
  });
  if (isRoleInDeck('bloodymary') && state.players.some(p => p.role.id === 'bloodymary' && !p.alive) && na.killMap?.['bloodymary'] == null) {
    missing.push({ matchKey: 'Bloody Mary', reason: '🪞 Bloody Mary (đã chết) chưa chọn nạn nhân' });
  }
  ['dracula', 'kethoisao', 'zombie', 'theblob'].forEach(id => {
    if (hasActiveRole(id) && na.charmMap?.[id] == null) {
      const r = ROLES_DB.find(x => x.id === id);
      missing.push({ matchKey: r.name, reason: `${r.icon} ${r.name} chưa chọn mục tiêu đêm nay` });
    }
  });

  return missing;
}

function jumpToNightStepByKey(key) {
  const steps = buildNightStepsList();
  const idx = steps.findIndex(st => st.title.toLowerCase().includes(key.toLowerCase()));
  if (idx >= 0) {
    state.currentStepIdx = idx;
    state.stepByStepMode = true;
    renderNightWizard();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function nextNightStep() {
  const s = buildNightStepsList(), t = s[state.currentStepIdx]?.title || '';
  if (t.includes('Cupid') && state.nightActions.lovers.length === 1) return showToast('💘 Cupid phải chọn đủ 2 người yêu nhau!');
  if (t.includes('Du Côn') && state.hoodlumTargets.length === 1) return showToast('🥊 Du Côn phải chọn đủ 2 mục tiêu!');

  const curMissing = getMissingNightRoles().filter(m => t.toLowerCase().includes(m.matchKey.toLowerCase()));
  if (curMissing.length && state.currentStepIdx < s.length - 1) {
    if (!confirm(`⚠️ Bước này chưa hoàn tất:\n• ${curMissing[0].reason}\n\nBấm [Hủy] để chọn ngay, hoặc [OK] nếu cố tình bỏ qua bước này.`)) return;
  }
  if (state.currentStepIdx < s.length - 1) {
    state.currentStepIdx++;
    saveActiveGame();
    renderNightWizard();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else {
    resolveNightAndStartDay();
  }
}

// ---- Kết quả đêm ----
function resolveNightAndStartDay() {
  if (isClient()) return alert('🔒 Chỉ Chủ phòng mới dùng được chức năng này!');
  if (state.phase !== 'night') return alert('Hiện đang là Ban Ngày!');
  const missing = getMissingNightRoles();
  if (missing.length) {
    const listTxt = missing.map(m => `• ${m.reason}`).join('\n');
    if (!confirm(`⚠️ CÒN ${missing.length} ROLE CHƯA THỰC HIỆN ĐÊM NAY:\n\n${listTxt}\n\nBấm [Hủy] để tự nhảy về làm nốt, hoặc [OK] nếu chắc chắn muốn qua Trời Sáng!`)) {
      jumpToNightStepByKey(missing[0].matchKey);
      return;
    }
  }
  pushUndo(); state.phase = 'day';
  const na = state.nightActions;
  let dead = new Set(), notes = [];
  state.wolfCubDiedLastPhase = false; state.wolvesSickThisNight = false;
  state.hungSomeoneToday = false;

  // 1. Người Cứng Cỏi (Tough Guy - Trang 15) bị cắn từ đêm trước sẽ chết vào đêm nay
  if (state.toughGuyVictimIdx !== null && state.players[state.toughGuyVictimIdx]?.alive) {
    dead.add(state.toughGuyVictimIdx);
    notes.push(`💪 Người Cứng Cỏi <b>${esc(state.players[state.toughGuyVictimIdx].name)}</b> đã cầm cự được 1 ngày và qua đời đêm qua!`);
    state.toughGuyVictimIdx = null;
  }

  // 2. Ông Già (Old Man - Trang 14): Chết vào đêm X = số lượng Sói hiện tại + 1
  const currentWolvesCnt = state.players.filter(p => p.alive && isRealWolf(p)).length;
  state.players.forEach((p, idx) => {
    if (p.alive && p.role.id === 'onggia' && state.day >= currentWolvesCnt + 1) {
      dead.add(idx);
      notes.push(`⏳ Ông Già <b>${esc(p.name)}</b> đã đến giới hạn tuổi thọ (Đêm ${state.day} = ${currentWolvesCnt} Sói + 1) và qua đời!`);
    }
  });

  state.lastProtectedIdx = na.protectedIdx;
  if (na.priestIdx !== null) state.priestBlessLeft = false;
  if (na.inspectMap['thamtu'] !== undefined && na.inspectMap['thamtu'] !== null) state.piUsed = true;
  const _wolvPreview = getNightPreview();
  if (_wolvPreview.wolverineClosest) notes.push(`🦡 <b>TIẾNG KIM LOẠI!</b> Chó Sói (Wolverine) ngồi gần nạn nhân nhất đêm qua!`);
  if (state.day === 1) {
    state.players.forEach((p, idx) => {
      if (p.alive && p.role.id === 'honma') {
        dead.add(idx);
        notes.push(`💨 Con Ma <b>${esc(p.name)}</b> tự động qua đời vào đêm đầu tiên (các đêm sau sẽ viết 1 chữ gợi ý)!`);
      }
    });
  }
  if (na.troubleTriggered && state.troublemakerLeft) {
    state.troublemakerLeft = false;
    state.doubleHangingToday = true;
    state.hangingsLeftToday = 2;
    notes.push(`🧨 Kẻ Phá Rối đã quậy phá! Hôm nay làng được biểu quyết treo cổ 2 lần!`);
  } else {
    state.doubleHangingToday = false;
    state.hangingsLeftToday = 1;
  }
  document.getElementById('statDoubleVoteBadge')?.classList.toggle('hidden', !state.doubleHangingToday);

  if (na.redirectIdx !== null && na.bitten.length) {
    na.bitten[0] = na.redirectIdx;
    na.bitten = Array.from(new Set(na.bitten));
    notes.push(`🍀 Yêu Tinh chuyển hướng Sói sang <b>${esc(state.players[na.redirectIdx].name)}</b>!`);
  }

  let wolfKilled = false;
  na.bitten.forEach((bIdx, idx) => {
    const healedThis = (na.healedIdx === bIdx) || (na.healed && na.healedIdx === undefined && idx === 0);
    const v = state.players[bIdx], shielded = (bIdx === na.protectedIdx || bIdx === na.priestIdx || healedThis);
    if (healedThis) state.witchHealLeft = false;
    if (shielded) notes.push(`✨ <b>${esc(v.name)}</b> được bảo vệ/cứu sống trong đêm!`);
    else if (v.role.id === 'macarong') notes.push(`🧛 Ma Cà Rồng <b>${esc(v.name)}</b> miễn nhiễm vết cắn của Sói!`);
    else if (v.role.id === 'kebinguyen') {
      v.role = { ...ROLES_DB.find(r => r.id === 'soi'), name: 'Ma sói (Kẻ Bị Nguyền)' };
      notes.push(`🧟 Kẻ Bị Nguyền Rủa <b>${esc(v.name)}</b> bị Sói cắn và hóa thành Ma Sói!`);
    } else if (na.alphaConvert && state.alphaCurseLeft && idx === 0) {
      state.alphaCurseLeft = false;
      v.role = { ...ROLES_DB.find(r => r.id === 'soi'), name: 'Ma sói (Bị Sói Alpha hóa)' };
      notes.push(`🩸 <b>${esc(v.name)}</b> bị Sói Alpha biến thành Ma Sói!`);
    } else if (v.role.id === 'nguoicungcoi') {
      state.toughGuyVictimIdx = bIdx;
      notes.push(`💪 Người Cứng Cỏi <b>${esc(v.name)}</b> bị Sói cắn nhưng cầm cự đến đêm sau mới chết!`);
    } else if (v.role.id === 'gialang' && v.elderLives > 1) {
      v.elderLives--;
      notes.push(`👴 Già Làng <b>${esc(v.name)}</b> mất 1 mạng (còn 1 mạng)!`);
    } else {
      dead.add(bIdx);
      wolfKilled = true;
      if (v.role.id === 'conbenh') {
        state.wolvesSickThisNight = true;
        notes.push(`🤒 Sói cắn trúng Người Bệnh <b>${esc(v.name)}</b>, đêm tiếp theo Sói mất lượt cắn!`);
      }
    }
  });
  if (na.poisonedIdx !== null) {
    state.witchPoisonLeft = false; dead.add(na.poisonedIdx);
    notes.push(`💀 Phù Thủy dùng bình độc giết <b>${esc(state.players[na.poisonedIdx].name)}</b>`);
    if (state.players[na.poisonedIdx]?.role?.id === 'gialang') {
      state.villageLostPowers = true;
      notes.push(`⚠️ Phù Thủy giết nhầm <b>Già Làng</b> — Dân làng mất toàn bộ kỹ năng!`);
    }
  }
  if (na.muteIdx !== null && state.players[na.muteIdx]) state.players[na.muteIdx].exiled = true;
  Object.entries(na.muteMap || {}).forEach(([rid, mIdx]) => {
    if (mIdx === null || !state.players[mIdx]) return;
    if (rid === 'bagia') {
      state.players[mIdx].exiled = true;
      notes.push(`👵 Phù Thủy Già đuổi <b>${esc(state.players[mIdx].name)}</b> khỏi làng hôm nay (cấm nói & cấm vote)`);
    } else {
      state.players[mIdx].muted = true;
      notes.push(`🔇 Người Phù Phép làm câm <b>${esc(state.players[mIdx].name)}</b> hôm nay (chỉ cấm nói)`);
    }
  });
  Object.entries(na.charmMap || {}).forEach(([rid, tIdx]) => {
    if (tIdx !== null && state.players[tIdx]) {
      const tp = state.players[tIdx];
      tp.charmed = true;
      if (!Array.isArray(tp.charmedBy)) tp.charmedBy = [];
      if (!tp.charmedBy.includes(rid)) tp.charmedBy.push(rid);
    }
  });

  state.vampireVictimIdx = null;
  state.mummyLinkedIdx = null;
  Object.entries(na.killMap).forEach(([rid, tIdx]) => {
    if (tIdx === null) return;
    const rObj = ROLES_DB.find(x => x.id === rid);
    if (rid === 'mummy') {
      state.mummyLinkedIdx = tIdx;
      notes.push(`🤕 Xác ướp trói phiếu của <b>${esc(state.players[tIdx].name)}</b> trong hôm nay!`);
      return;
    }
    if (rid === 'frankenstein') {
      const fP = state.players.find(p => p.alive && p.role.id === 'frankenstein');
      const dP = state.players[tIdx];
      if (fP && dP && !dP.alive && dP.role.id !== 'danlang') {
        fP.role = { ...dP.role, name: `${dP.role.name} (Frankenstein)` };
        notes.push(`🔩 Frankenstein <b>${esc(fP.name)}</b> đã lấy sức mạnh của <b>${esc(dP.role.name)}</b>!`);
      }
      return;
    }
    if (rObj?.act === 'target1') { notes.push(`${rObj.icon} ${rObj.name} chọn <b>${esc(state.players[tIdx].name)}</b>`); return; }
    if (rid === 'ongke' && wolfKilled) return;
    const target = state.players[tIdx];
    if (rid === 'nuthosan') state.huntressArrowLeft = false;
    if (rid === 'macarong') {
      if (tIdx !== na.protectedIdx && tIdx !== na.priestIdx) {
        if (target.role.id === 'kebinguyen') {
          target.role = { ...ROLES_DB.find(r => r.id === 'macarong'), name: 'Ma Cà Rồng (Kẻ Bị Nguyền)' };
          notes.push(`🧛 Kẻ Bị Nguyền <b>${esc(target.name)}</b> bị Ma Cà Rồng cắn và hóa thành Ma Cà Rồng!`);
        } else {
          state.vampireVictimIdx = tIdx;
          notes.push(`🧛 Ma Cà Rồng đã hút máu <b>${esc(target.name)}</b> (Sẽ chết vào chạng vạng ngay sau phiên biểu quyết treo cổ hôm nay!)`);
        }
      }
      return;
    }
    if (rid === 'nguoikhampha') {
      const revIdx = state.players.findIndex(p => p.role.id === 'nguoikhampha' && p.alive);
      if (isRealWolf(target)) { if (tIdx !== na.protectedIdx && tIdx !== na.priestIdx) dead.add(tIdx); }
      else if (revIdx >= 0) dead.add(revIdx);
    } else if (rid === 'chupacabra') {
      const anyWolfAlive = state.players.some(p => p.alive && isRealWolf(p));
      if ((isRealWolf(target) || !anyWolfAlive) && tIdx !== na.protectedIdx && tIdx !== na.priestIdx) dead.add(tIdx);
    } else if (tIdx !== na.protectedIdx && tIdx !== na.priestIdx) dead.add(tIdx);
  });

  processChainDeaths(dead, notes);
  const deadArr = Array.from(dead), deadNames = deadArr.map(i => esc(state.players[i].name));
  const msg = deadNames.length ? `Trời sáng rồi! Đêm qua có ${deadNames.length} người thiệt mạng: ${deadNames.join(', ')}.` : `Trời sáng rồi! Đêm qua bình yên, không ai thiệt mạng!`;
  state.logs.unshift(`<b>[Đêm ${state.day}]</b> ${notes.join(' • ')}<br/>👉 <span class="text-warning">${msg}</span>`);
  window._unlockDeadStep = false;
  stopTimer();
  state.timerRemain = state.timerTotal;
  state.timerEndsAt = null;
  window._autoStartDayTimerPending = true;
  document.getElementById('headerPhaseText').innerText = `☀️ Ngày thứ ${state.day}`;
  saveActiveGame(); broadcastRoomState(true); broadcastTimerTick(); renderBoard(); renderLogs(); updateTimerUI(); switchTab('board');
  showAnnouncementModal(`☀️ Sáng Ngày ${state.day}`, `<p class="font-semibold">${msg}</p>${state.doubleHangingToday ? '<p class="text-error font-bold mt-2">🧨 Kẻ Phá Rối đã ra tay: Hôm nay làng có 2 lượt treo cổ!</p>' : ''}`, msg);
  processNextHunterOrCheckWin();
}

function processChainDeaths(deadSet, notes) {
  let added = true;
  const n = state.players.length;
  const findAliveAdjIdx = (fromIdx, step) => {
    for (let k = 1; k < n; k++) {
      const j = (fromIdx + step * k + n) % n;
      if (state.players[j]?.alive) return j;
    }
    return null;
  };
  while (added) {
    added = false;
    Array.from(deadSet).forEach(idx => {
      const p = state.players[idx];
      if (p.lover && state.nightActions.lovers.length === 2) {
        const part = state.nightActions.lovers.find(i => i !== idx);
        if (part !== undefined && state.players[part].alive && !deadSet.has(part)) { deadSet.add(part); added = true; notes.push(`💔 <b>${esc(state.players[part].name)}</b> chết theo người yêu!`); }
      }
      if (state.idolMap?.['soidaukho'] === idx) {
        const dIdx = state.players.findIndex(x => x.role.id === 'soidaukho' && x.alive);
        if (dIdx >= 0 && !deadSet.has(dIdx)) { deadSet.add(dIdx); added = true; notes.push(`🥀 Sói Tuyết <b>${esc(state.players[dIdx].name)}</b> chết theo bạn đồng hành!`); }
      }
      if (p.role.id === 'soidaukho' && state.idolMap?.['soidaukho'] != null) {
        const compIdx = state.idolMap['soidaukho'];
        if (state.players[compIdx]?.alive && !deadSet.has(compIdx)) { deadSet.add(compIdx); added = true; notes.push(`🥀 <b>${esc(state.players[compIdx].name)}</b> chết theo Sói Tuyết!`); }
      }
      if (p.role.id === 'metre' && state.idolMap?.['metre'] != null) {
        const mTarget = state.idolMap['metre'];
        if (state.players[mTarget]?.alive && !deadSet.has(mTarget)) { deadSet.add(mTarget); added = true; notes.push(`👩‍👧 <b>${esc(state.players[mTarget].name)}</b> chết theo Mẹ Trẻ!`); }
      }
      if (p.role.id === 'kedanhbom') {
        [findAliveAdjIdx(idx, -1), findAliveAdjIdx(idx, 1)].forEach(adj => {
          if (adj !== null && adj !== idx && state.players[adj]?.alive && !deadSet.has(adj)) {
            deadSet.add(adj); added = true;
            notes.push(`💣 Bom nổ kéo theo <b>${esc(state.players[adj].name)}</b>!`);
          }
        });
      }
    });
  }
  deadSet.forEach(idx => {
    const p = state.players[idx]; if (!p.alive) return; p.alive = false;
    if (isRealWolf(p)) state.anyWolfDiedYet = true;
    if (p.role.id === 'soicon') state.wolfCubDiedLastPhase = true;
    if (p.role.id === 'thosan' && !state.villageLostPowers && !pendingHunters.includes(idx)) pendingHunters.push(idx);
    if ((state.idolMap?.['nhanban'] ?? state.idolIdx) === idx) {
      const wc = state.players.find(x => x.role.id === 'nhanban' && x.alive);
      if (wc) {
        wc.role = { ...p.role, name: `${p.role.name} (Nhân Bản)` };
        if (p.role.id === 'thitruong') wc.mayor = true;
        notes.push(`🎭 <b>${esc(wc.name)}</b> (Nhân Bản) kế thừa vai <b>${esc(p.role.name)}</b>!`);
      }
    }
  });
}
function processNextHunterOrCheckWin() {
  if (state.phase === 'ended') return;
  if (document.getElementById('announcementModal')?.open) {
    window._deferHunterCheck = true;
    return;
  }
  if (pendingHunters.length > 0 && state.players.some(p => p.alive)) openHunterShootModal(state.players[pendingHunters.shift()].name);
  else {
    pendingHunters = [];
    checkWinCondition();
    if (window._autoStartDayTimerPending && state.phase === 'day' && state.isHost && !state.timerRunning) {
      window._autoStartDayTimerPending = false;
      toggleTimerRun();
    }
  }
}

function openHunterShootModal(hunterName) {
  document.getElementById('hunterModalDesc').innerText = `🏹 Thợ Săn (${hunterName}) vừa chết! Chọn 1 người bị bắn kéo theo:`;
  document.getElementById('hunterTargetsBox').innerHTML = state.players.map((p, i) => p.alive ? `<button onclick="executeHunterShot(${i})" class="btn btn-sm btn-error h-10 font-bold">🔫 Bắn ${esc(p.name)}</button>` : '').join('');
  document.getElementById('hunterShootModal').showModal();
}

function skipHunterShot() { document.getElementById('hunterShootModal').close(); processNextHunterOrCheckWin(); }
function executeHunterShot(targetIdx) {
  pushUndo();
  document.getElementById('hunterShootModal').close();
  const dead = new Set([targetIdx]), notes = [`🏹 Thợ Săn bắn kéo theo <b>${esc(state.players[targetIdx].name)}</b>!`];
  if (state.players[targetIdx]?.role?.id === 'gialang') {
    state.villageLostPowers = true;
    notes.push(`⚠️ Thợ Săn bắn nhầm <b>Già Làng</b> — Dân làng mất toàn bộ kỹ năng!`);
  }
  processChainDeaths(dead, notes); state.logs.unshift(notes.join(' • ')); saveActiveGame(); renderBoard(); renderLogs(); updateTimerUI(); processNextHunterOrCheckWin();
}

// ---- Ban ngày & biểu quyết ----
function handleBoardVoteAdjust(idx, delta) {
  if (!state.isHost && state.roomCode) {
    if (!state.myClientName) return alert('Vui lòng nhập Tên tham gia phòng trước khi bỏ phiếu!');
    sendActionToHost({ type: 'CLIENT_VOTE', targetIdx: idx });
    return;
  }
  const p = state.players[idx];
  p.manualVotes = Math.max(0, (p.manualVotes || 0) + delta);
  recalcDayVotes();
  saveActiveGame();
  renderBoard();
}

function updateDayGmGuide() {
  const el = document.getElementById('dayGmGuideText');
  if (!el || !state.isHost) return;
  const maxVotes = Math.max(0, ...state.players.filter(p => p.alive).map(p => p.votes || 0));
  if (state.phase === 'ended') {
    el.innerHTML = '🏁 <b>Ván đấu đã kết thúc!</b> Bấm <b>Ván mới</b> trong Tiện ích để chia bài chơi tiếp.';
  } else if (state.phase === 'night') {
    el.innerHTML = '🌙 Hiện đang là <b>Ban Đêm</b> — Chuyển sang tab <b>Ban Đêm</b> để gọi các vai thức dậy.';
  } else if (state.hangingsLeftToday <= 0) {
    el.innerHTML = '✅ <b>Đã xong lượt treo cổ hôm nay!</b> Bấm <b>🌙 VÀO ĐÊM TIẾP THEO</b> để cả làng đi ngủ.';
  } else if (maxVotes >= 2) {
    el.innerHTML = '3️⃣ <b>Đã có người đủ phiếu nghi ngờ!</b> Bấm <b>⚖️ ĐƯA LÊN BIỆN HỘ</b> để cho họ bào chữa 30 giây.';
  } else if (state.timerRunning) {
    el.innerHTML = '2️⃣ <b>Đang thảo luận:</b> Ai bị nghi ngờ thì bấm nút <b>(+)</b> bên thẻ người đó để tích phiếu.';
  } else {
    el.innerHTML = '1️⃣ <b>Bắt đầu ngày mới:</b> Đọc thông báo ai chết đêm qua, rồi bấm <b>▶️ Bắt đầu</b> đồng hồ thảo luận.';
  }
}

function hangPlayerFromBoard(idx) {
  const p = state.players[idx];
  if (!p) return;
  if (!confirm(`🪢 Xác nhận treo cổ trực tiếp ${p.name} (bỏ qua biện hộ)?`)) return;
  hangPlayer(idx);
}

function renderBoard() {
  document.getElementById('statAlive').innerText = state.players.filter(p => p.alive).length;
  document.getElementById('statWolves').innerText = state.isHost ? state.players.filter(p => p.alive && isRealWolf(p)).length : '?';
  updateDayGmGuide();
  document.getElementById('boardPlayersGrid').innerHTML = state.players.map((p, i) => {
    const seatTitle = p.name.startsWith('Ghế #') ? p.name : `#${i + 1} ${p.name}`;
    const hideRole = !state.isHost && state.roomCode && p.alive && p.name.toLowerCase() !== state.myClientName.toLowerCase();
    return `
    <div class="card bg-base-100 border ${p.votes > 0 && p.alive ? 'border-error/60' : 'border-base-content/15'} shadow-sm ${!p.alive ? 'dead-card' : ''}">
      <div class="card-body p-3 space-y-2">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="text-2xl shrink-0 ${p.alive ? 'alive-role-badge' : ''}">${hideRole ? '👤' : esc(p.role.icon)}</span>
            <div class="min-w-0">
              <div class="font-extrabold text-sm md:text-base truncate">${esc(seatTitle)}</div>
              <div class="flex flex-wrap gap-1 mt-0.5">
                <span class="badge badge-neutral badge-xs ${p.alive ? 'alive-role-badge' : ''}">${hideRole ? '❓ Ẩn vai' : esc(p.role.name)}</span>
                ${state.isHost && p.note ? `<span class="badge badge-ghost badge-xs">📝 ${esc(p.note)}</span>` : ''}
                ${p.mayor ? '<span class="badge badge-info badge-xs">🎖️ x2</span>' : ''}
                ${p.lover ? '<span class="badge badge-secondary badge-xs">💘 Đôi</span>' : ''}
                ${p.exiled ? '<span class="badge badge-error badge-xs">👵 Rời làng</span>' : ''}
                ${p.muted ? '<span class="badge badge-warning badge-xs">🔇 Câm nói</span>' : ''}
                ${state.mummyLinkedIdx === i ? '<span class="badge badge-secondary badge-xs">🤕 Theo Xác ướp</span>' : ''}
                ${p.charmedBy?.includes('dracula') ? '<span class="badge badge-secondary badge-xs">🦇 Vợ Dracula</span>' : ''}
                ${p.charmedBy?.includes('theblob') ? '<span class="badge badge-accent badge-xs">🦠 Chất nhầy</span>' : ''}
                ${p.charmedBy?.includes('kethoisao') ? '<span class="badge badge-accent badge-xs">🪈 Giáo phái</span>' : ''}
                ${p.charmedBy?.includes('zombie') ? '<span class="badge badge-error badge-xs">🧠 Mất não</span>' : ''}
              </div>
            </div>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            ${state.isHost ? `<button onclick="openEditPlayerModal(${i})" class="btn btn-xs btn-ghost px-2" title="Sửa vai / Ghi chú">✏️</button>` : ''}
            ${!p.alive ? (state.isHost ? `<button onclick="pushUndo();state.players[${i}].alive=true;if(state.phase==='ended')state.phase='day';saveActiveGame();renderBoard();showToast('Đã hồi sinh ${esc(p.name)}')" class="btn btn-xs btn-success btn-outline">✨ Hồi sinh</button>` : `<span class="badge badge-ghost badge-xs">💀 Chết</span>`) : `<span class="badge ${p.votes > 0 ? 'badge-error font-bold' : 'badge-ghost'} badge-sm">🗳️ ${p.votes}</span>`}
          </div>
        </div>

        ${p.alive ? `
          <div class="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
            ${state.isHost ? `
              <div class="join border border-base-content/20 rounded-xl flex-1 min-w-[7.2rem]">
                <button onclick="handleBoardVoteAdjust(${i},-1)" class="btn btn-sm btn-neutral join-item flex-1 px-2 font-bold text-base">-</button>
                <span class="btn btn-sm btn-ghost no-animation join-item px-2 font-extrabold ${p.votes > 0 ? 'text-error' : ''}">${p.votes}</span>
                <button onclick="handleBoardVoteAdjust(${i},1)" class="btn btn-sm btn-neutral join-item flex-1 px-2 font-bold text-base">+</button>
              </div>
              <button onclick="openDefenseModal(${i}, ${p.votes})" class="btn btn-sm btn-warning font-bold px-2 text-xs">🎤 Biện hộ</button>
              <button onclick="hangPlayerFromBoard(${i})" class="btn btn-sm btn-error btn-outline font-bold px-2">🪢</button>
            ` : (state.phase === 'day' ? `
              <button onclick="handleBoardVoteAdjust(${i},1)" class="btn btn-sm btn-error btn-outline w-full font-bold">🗳️ Bỏ phiếu / Hủy (${p.votes})</button>
            ` : `<span class="text-xs opacity-60 italic w-full text-center">🌙 Chờ trời sáng để bỏ phiếu</span>`)}
          </div>
        ` : ''}
      </div>
    </div>`;
  }).join('');
}

function openDefenseModal(idx, votesCount) {
  if (state.phase === 'ended') return alert('Ván đấu đã kết thúc!');
  if (!state.isHost && state.roomCode) return alert('Chỉ Chủ phòng mới được mở phiên Biện hộ!');
  defTargetIdx = idx;
  window.manualKill = 0; window.manualSave = 0;
  state.verdictVoteMap = {};
  const p = state.players[idx];
  const sec = p.role.id === 'kecuopthoigian' ? 60 : 30;
  state.defenseDuration = sec;
  state.defenseState = { active: true, targetIdx: idx, remain: sec, duration: sec, killCnt: 0, saveCnt: 0 };
  recalcVerdictVotes();

  document.getElementById('defPlayerName').innerText = `${p.role.icon} ${p.name}`;
  const specRules = [];
  state.players.forEach((x, xi) => {
    if (!x.alive || xi === idx) return;
    if (x.role.id === 'danngoc') specRules.push(`🤪 ${x.name} (bắt buộc vote TREO)`);
    if (x.role.id === 'yeuhoabinh') specRules.push(`🕊️ ${x.name} (bắt buộc vote THA)`);
  });
  document.getElementById('defVoteInfo').innerHTML = (votesCount > 0 ? `${votesCount} phiếu nghi ngờ` : `Đang biện hộ`) + (specRules.length ? `<div class="mt-1 text-warning font-bold">📌 Nhắc Quản trò: ${esc(specRules.join(' • '))}</div>` : '');
  document.getElementById('defTimerLabel').innerText = `⏱️ Biện hộ (${sec}s${p.role.id === 'kecuopthoigian' ? ' - Kẻ Cướp Thời Gian' : ''})`;
  const hasMartyr = state.players.some((x, mIdx) => x.alive && x.role.id === 'ketudao' && mIdx !== idx);
  document.getElementById('martyrSacrificeBox').classList.toggle('hidden', !hasMartyr);
  document.getElementById('defHostActionBox')?.classList.remove('hidden');
  document.getElementById('defTimerControls')?.classList.remove('hidden');
  document.querySelectorAll('.def-host-only').forEach(el => el.classList.remove('hidden'));
  resetDefenseTimer(sec);
  document.getElementById('defenseModal').showModal();
  broadcastRoomState();
  speakText(`Mời ${p.name} có ${sec} giây biện hộ!`);
  toggleDefenseTimer();
}

function resetDefenseTimer(sec) {
  if (isClient()) return;
  if (defInterval) clearInterval(defInterval);
  defRunning = false;
  defRemain = sec || state.defenseDuration || 30;
  document.getElementById('defTimerText').innerText = `00:${String(defRemain).padStart(2, '0')}`;
  document.getElementById('defTimerBar').max = defRemain;
  document.getElementById('defTimerBar').value = defRemain;
  document.getElementById('btnDefTimer').innerText = `▶️ Bắt đầu ${defRemain}s`;
  if (state.defenseState) {
    state.defenseState.remain = defRemain;
    hostConnections.forEach(c => { try { if (c.open && c.authenticatedName) c.send({ type: 'DEFENSE_TICK', roomCode: state.roomCode, remain: defRemain, duration: state.defenseDuration || 30 }); } catch (e) {} });
  }
}

function toggleDefenseTimer() {
  if (isClient()) return;
  if (defRunning) {
    clearInterval(defInterval);
    defRunning = false;
    document.getElementById('btnDefTimer').innerText = '▶️ Tiếp tục';
  } else {
    if (defRemain <= 0) defRemain = state.defenseDuration || 30;
    defRunning = true;
    document.getElementById('btnDefTimer').innerText = '⏸️ Tạm dừng';
    defInterval = setInterval(() => {
      defRemain--;
      if (state.defenseState) {
        state.defenseState.remain = Math.max(0, defRemain);
        state.defenseState.endsAt = defRemain > 0 ? (Date.now() + defRemain * 1000) : null;
        hostConnections.forEach(c => {
          try { if (c.open && c.authenticatedName) c.send({ type: 'DEFENSE_TICK', roomCode: state.roomCode, remain: state.defenseState.remain, duration: state.defenseDuration || 30, endsAt: state.defenseState.endsAt, killCnt: verdictKill, saveCnt: verdictSave }); } catch (e) {}
        });
      }
      document.getElementById('defTimerText').innerText = `00:${String(Math.max(0, defRemain)).padStart(2, '0')}`;
      document.getElementById('defTimerBar').value = Math.max(0, defRemain);
      if (defRemain <= 0) {
        clearInterval(defInterval);
        defRunning = false;
        document.getElementById('btnDefTimer').innerText = '🔄 Đếm lại';
        try { navigator.vibrate?.([200, 100, 200]); } catch (e) {}
        speakText('Đã hết thời gian biện hộ! Mời cả làng biểu quyết xác nhận cuối cùng: Treo cổ hay Tha mạng!');
      }
    }, 1000);
  }
}

function adjVerdict(type, delta) {
  if (!state.isHost && state.roomCode) {
    if (delta > 0) sendActionToHost({ type: 'CLIENT_VERDICT', verdictType: type });
    return;
  }
  if (type === 'kill') window.manualKill = Math.max(0, (window.manualKill || 0) + delta);
  else window.manualSave = Math.max(0, (window.manualSave || 0) + delta);
  recalcVerdictVotes();
  broadcastRoomState();
}

function confirmVerdictByVotes() {
  if (!state.isHost && state.roomCode) return alert('Chỉ Chủ phòng mới có quyền chốt kết quả biểu quyết!');
  if (verdictKill === 0 && verdictSave === 0) {
    return alert('Chưa có phiếu biểu quyết Sinh Tử nào! Hãy cộng phiếu Treo cổ hoặc Tha mạng trước khi chốt kết quả.');
  }
  if (verdictKill > verdictSave) confirmVerdictExecution();
  else confirmVerdictSpare();
}

function executeMartyrSacrifice() {
  if (isClient()) return alert('🔒 Chỉ Chủ phòng mới dùng được chức năng này!');
  const martyrIdx = state.players.findIndex(p => p.alive && p.role.id === 'ketudao');
  if (martyrIdx < 0) return;
  if (defInterval) clearInterval(defInterval);
  if (state.defenseState) state.defenseState.active = false;
  document.getElementById('defenseModal').close();
  defTargetIdx = martyrIdx;
  hangPlayer(martyrIdx, true);
}

function confirmVerdictExecution() {
  if (defInterval) clearInterval(defInterval);
  if (state.defenseState) state.defenseState.active = false;
  document.getElementById('defenseModal').close();
  broadcastRoomState();
  if (defTargetIdx !== null) hangPlayer(defTargetIdx);
}

function resolveVampireDuskDeath(notesArr) {
  if (state.vampireVictimIdx === null || !state.players[state.vampireVictimIdx]?.alive) {
    state.vampireVictimIdx = null;
    return null;
  }
  const vIdx = state.vampireVictimIdx;
  state.vampireVictimIdx = null;
  const vName = state.players[vIdx].name;
  const vNotes = [`🧛 Nạn nhân của Ma Cà Rồng là <b>${esc(vName)}</b> chết lúc chạng vạng!`];
  processChainDeaths(new Set([vIdx]), vNotes);
  if (Array.isArray(notesArr)) notesArr.push(...vNotes);
  else state.logs.unshift(vNotes.join(' • '));
  return vName;
}

function confirmVerdictSpare() {
  if (defInterval) clearInterval(defInterval);
  if (state.defenseState) state.defenseState.active = false;
  document.getElementById('defenseModal').close();
  const p = state.players[defTargetIdx];
  state.dayVoteMap = {};
  state.players.forEach(x => { x.votes = 0; x.manualVotes = 0; });
  const vampVictim = resolveVampireDuskDeath();
  const vampMsg = vampVictim ? `<p class="mt-2 text-error font-bold">🧛 Chạng vạng: <b>${esc(vampVictim)}</b> gục chết vì vết cắn Ma Cà Rồng!</p>` : '';
  state.logs.unshift(`🕊️ <b>[Ngày ${state.day}]</b> Cả làng <b>THA MẠNG</b> cho <b>${esc(p.name)}</b> (${verdictSave} Tha / ${verdictKill} Treo).`);
  saveActiveGame(); renderBoard(); renderLogs(); updateTimerUI();
  showAnnouncementModal('🕊️ ĐƯỢC THA MẠNG!', `<p><b>${esc(p.name)}</b> được tha mạng (${verdictSave} Tha / ${verdictKill} Treo).</p>${vampMsg}`, `${p.name} được tha mạng!`);
  processNextHunterOrCheckWin();
}

function resolveDayVotes() {
  if (isClient()) return alert('🔒 Chỉ Chủ phòng mới dùng được chức năng này!');
  if (state.phase === 'ended') return alert('Ván đấu đã kết thúc!');
  const alive = state.players.map((p, idx) => ({ ...p, idx, effVotes: p.votes })).filter(p => p.alive && p.effVotes > 0);
  if (!alive.length) return alert('Chưa có ai nhận phiếu bầu nào! Hãy bấm dấu (+) cạnh tên người bị nghi ngờ.');
  const maxV = Math.max(...alive.map(p => p.effVotes)), top = alive.filter(p => p.effVotes === maxV);
  if (maxV < 2 && !confirm('⚠️ Theo sách luật, cần tối thiểu 2 người cùng nghi ngờ (2 phiếu) mới đưa người đó lên giàn biện hộ. Vẫn đưa người này lên Biện hộ chứ?')) return;
  if (top.length > 1) {
    return showAnnouncementModal('⚖️ HÒA PHIẾU NGHI NGỜ!', `<p>Có ${top.length} người cùng nhận ${maxV} phiếu (${top.map(x => esc(x.name)).join(', ')}). Hãy bấm nút <b>🎤 Biện hộ</b> ở thẻ từng người để nghe bào chữa và biểu quyết lại!</p>`, 'Hòa phiếu nghi ngờ!');
  }
  openDefenseModal(top[0].idx, maxV);
}


function hangPlayer(idx, isMartyrSacrifice = false) {
  if (isClient()) return alert('🔒 Chỉ Chủ phòng mới dùng được chức năng này!');
  if (state.phase === 'ended') return alert('Ván đấu đã kết thúc!');
  if (state.phase !== 'day') return alert('Chỉ có thể treo cổ vào Ban Ngày!');
  const p = state.players[idx];

  if (state.hangingsLeftToday <= 0 && !isMartyrSacrifice && !confirm('⚠️ Hôm nay đã dùng hết lượt treo cổ. Vẫn tiếp tục treo thêm người này?')) return;

  // Luật Hoàng Tử (Trang 15): Lật bài miễn treo cổ và cả làng đi ngủ ngay lập tức
  if (p.role.id === 'hoangtu' && !isMartyrSacrifice) {
    pushUndo();
    state.hangingsLeftToday = 0;
    const vampV = resolveVampireDuskDeath();
    state.logs.unshift(`👑 <b>[Ngày ${state.day}]</b> <b>${esc(p.name)}</b> lật bài là <b>Hoàng Tử</b> (miễn treo cổ — kết thúc phiên treo cổ hôm nay!).`);
    saveActiveGame(); renderBoard(); renderLogs(); updateTimerUI();
    showAnnouncementModal('👑 HOÀNG TỬ LỘ DIỆN!', `<p><b>${esc(p.name)}</b> là <b>Hoàng Tử</b> nên miễn treo cổ!${vampV ? `<br/><b class="text-error">🧛 Chạng vạng: ${esc(vampV)} chết do Ma Cà Rồng!</b>` : ''}</p>`, `${p.name} là Hoàng Tử!`);
    processNextHunterOrCheckWin();
    return;
  }

  pushUndo();
  state.hungSomeoneToday = true;
  state.hangingsLeftToday = Math.max(0, (state.hangingsLeftToday || 1) - 1);
  let notes = [isMartyrSacrifice ? `🛡️ <b>[Ngày ${state.day}]</b> Thiếu Nữ <b>${esc(p.name)}</b> hy sinh thế chỗ!` : `☀️ <b>[Ngày ${state.day}]</b> Treo cổ <b>${esc(p.name)}</b> (${esc(p.role.name)}).`];

  if (p.role.id === 'gialang') {
    state.villageLostPowers = true;
    notes.push(`⚠️ Treo nhầm <b>Già Làng</b> — Dân làng mất toàn bộ kỹ năng!`);
  }

  const dead = new Set([idx]);
  processChainDeaths(dead, notes);
  resolveVampireDuskDeath(notes);
  state.dayVoteMap = {}; state.players.forEach(x => { x.votes = 0; x.manualVotes = 0; });
  state.logs.unshift(notes.join(' • '));
  saveActiveGame(); renderBoard(); renderLogs(); updateTimerUI();

  if (p.role.id === 'thangngo') {
    state.phase = 'ended'; saveActiveGame(); window.confetti?.({ particleCount: 150, spread: 90 });
    return showAnnouncementModal(`🤡 CHÁN ĐỜI CHIẾN THẮNG!`, `<p><b>${esc(p.name)}</b> đã thắng nhờ bị treo cổ!</p>`, `${p.name} chiến thắng!`);
  }
  processNextHunterOrCheckWin();
}

function startNextNight() {
  if (isClient()) return alert('🔒 Chỉ Chủ phòng mới dùng được chức năng này!');
  if (state.phase === 'ended') return alert('Ván đấu đã kết thúc!');
  if (state.phase !== 'day') return switchTab('night');
  if (pendingHunters.length > 0) {
    showToast('🏹 Còn Thợ Săn chưa nổ súng!');
    processNextHunterOrCheckWin();
    return;
  }
  const dayWarns = [];
  const aliveWithVotes = state.players.filter(p => p.alive && (p.votes || 0) > 0);
  if (state.hangingsLeftToday > 0) {
    if (aliveWithVotes.length) {
      const topV = Math.max(...aliveWithVotes.map(p => p.votes));
      const names = aliveWithVotes.filter(p => p.votes === topV).map(p => p.name).join(', ');
      dayWarns.push(`🗳️ Đang có phiếu nghi ngờ (${names}: ${topV} phiếu) nhưng chưa đưa lên Biện hộ / Treo cổ`);
    } else if (state.doubleHangingToday) {
      dayWarns.push(`🧨 Kẻ Phá Rối bật 2 lượt treo hôm nay — vẫn còn ${state.hangingsLeftToday} lượt chưa dùng`);
    } else if (!state.hungSomeoneToday) {
      const hasBigfoot = state.players.some(p => p.alive && p.role.id === 'bigfoot' && p.role.team !== 'wolf');
      dayWarns.push(`🪢 Hôm nay làng chưa treo cổ ai${hasBigfoot ? ' (🦶 Lưu ý: Chân To sẽ hóa Sói!)' : ''}`);
    }
  }
  if (state.timerRunning && state.timerRemain > 15) {
    dayWarns.push(`⏱️ Đồng hồ thảo luận vẫn còn ${state.timerRemain} giây`);
  }
  if (dayWarns.length) {
    if (!confirm(`⚠️ LƯU Ý TRƯỚC KHI SANG ĐÊM:\n\n${dayWarns.map(w => '• ' + w).join('\n')}\n\nBấm [Hủy] để xử lý nốt Ban Ngày, hoặc [OK] để vào Đêm tiếp theo.`)) return;
  }
  pushUndo(); stopTimer();

  resolveVampireDuskDeath();
  checkWinCondition();
  if (state.phase === 'ended') return;

  // Luật Chân To (Bigfoot): Chuyển sang phe Sói khi có 1 ngày không ai bị treo cổ
  if (!state.hungSomeoneToday) {
    state.players.forEach(p => {
      if (p.alive && p.role.id === 'bigfoot' && p.role.team !== 'wolf') {
        p.role = { ...ROLES_DB.find(r => r.id === 'soi'), name: 'Chân To (Đã hóa Sói)', icon: '🦶' };
        state.logs.unshift(`🦶 Do hôm nay không ai bị treo cổ, <b>${esc(p.name)}</b> (Chân To) đã chính thức chuyển sang <b>Phe Ma Sói</b>!`);
      }
    });
  }

  state.doubleHangingToday = false;
  document.getElementById('statDoubleVoteBadge')?.classList.add('hidden');
  window._unlockDeadStep = false;
  state.phase = 'night'; state.day++; state.currentStepIdx = 0;
  resetNightActions(); saveActiveGame(); broadcastRoomState(true);
  document.getElementById('headerPhaseText').innerText = `🌙 Đêm thứ ${state.day}`;
  renderNightWizard(); renderLogs(); switchTab('night');
}

function checkWinCondition() {
  if (state.phase === 'ended') return;
  const alive = state.players.filter(p => p.alive);
  const endGame = (t, b, s) => { state.phase = 'ended'; saveActiveGame(); window.confetti?.({ particleCount: 150, spread: 90 }); showAnnouncementModal(t, b, s); };
  if (!alive.length) { state.phase = 'ended'; saveActiveGame(); return showAnnouncementModal('💀 HÒA CẢ LÀNG!', '<p>Tất cả mọi người đều đã thiệt mạng!</p>', 'Không ai sống sót!'); }
  if (state.dealMode === 'physical' && !state.players.some(p => isRealWolf(p) || p.role.team === 'third')) return;

  if (alive.length === 2 && alive.every(p => p.lover) && (alive[0].role.team !== alive[1].role.team)) {
    return endGame('💘 CẶP ĐÔI KHÁC PHE CHIẾN THẮNG!', `<p><b>${esc(alive[0].name)}</b> và <b>${esc(alive[1].name)}</b> đã sống sót đến cuối cùng!</p>`, 'Cặp đôi chiến thắng!');
  }
  const draculaP = alive.find(p => p.role.id === 'dracula');
  if (draculaP && alive.filter(p => p !== draculaP && (p.charmedBy?.includes('dracula') || (!p.charmedBy && p.charmed))).length >= 3) {
    return endGame('🦇 BÁ TƯỚC DRACULA CHIẾN THẮNG!', `<p><b>${esc(draculaP.name)}</b> đã có đủ 3 người Vợ còn sống!</p>`, 'Bá Tước Dracula chiến thắng!');
  }
  const charmer = alive.find(p => ['kethoisao', 'zombie', 'theblob'].includes(p.role.id));
  if (charmer && alive.length > 1 && alive.filter(p => p !== charmer).every(p => p.charmedBy?.includes(charmer.role.id) || (!p.charmedBy && p.charmed))) {
    return endGame(`${charmer.role.icon} ${charmer.role.name.toUpperCase()} CHIẾN THẮNG!`, `<p>Tất cả người sống đã thuộc quyền kiểm soát của <b>${esc(charmer.name)}</b>!</p>`, `${charmer.role.name} chiến thắng!`);
  }
  const hoodlum = alive.find(p => p.role.id === 'ducon');
  if (hoodlum && state.hoodlumTargets.length === 2 && state.hoodlumTargets.every(i => !state.players[i]?.alive)) {
    return endGame('🥊 DU CÔN CHIẾN THẮNG!', `<p>Cả 2 mục tiêu đều đã chết và <b>${esc(hoodlum.name)}</b> vẫn còn sống!</p>`, 'Du Côn chiến thắng!');
  }
  if (alive.length === 1 && ['soicodon', 'chupacabra'].includes(alive[0].role.id)) {
    return endGame(`${alive[0].role.icon} ${alive[0].role.name.toUpperCase()} CHIẾN THẮNG!`, `<p><b>${esc(alive[0].name)}</b> là người cuối cùng sống sót!</p>`, `${alive[0].role.name} chiến thắng!`);
  }

  const wolves = alive.filter(p => isRealWolf(p)).length;
  const wolfSide = alive.filter(p => p.role.team === 'wolf').length;
  const vampires = alive.filter(p => p.role.id === 'macarong').length;
  const activeThird = alive.some(p => ['chupacabra', 'dracula', 'kethoisao', 'zombie', 'theblob'].includes(p.role.id));
  const others = alive.length - wolfSide - vampires;
  const onlyLoneWolfLeft = wolves === 1 && wolfSide === 1 && alive.find(isRealWolf)?.role?.id === 'soicodon';
  const canClutchDay1v1 = state.phase === 'day' && alive.length === 2 && wolfSide === 1 && !state.villageLostPowers && alive.some(p => p.role.team !== 'wolf' && (p.mayor || p.role.id === 'thosan'));

  if (wolves === 0 && vampires === 0 && !activeThird) endGame('🎉 PHE DÂN LÀNG CHIẾN THẮNG!', '<p>Toàn bộ phe ác đã bị tiêu diệt!</p>', 'Phe Dân Làng chiến thắng!');
  else if (wolves > 0 && vampires === 0 && wolfSide >= others && !onlyLoneWolfLeft && !canClutchDay1v1) endGame('🐺 PHE MA SÓI CHIẾN THẮNG!', '<p>Phe Ma Sói đã áp đảo hoàn toàn Dân Làng!</p>', 'Phe Ma Sói chiến thắng!');
  else if (vampires > 0 && wolves === 0 && vampires >= others) endGame('🧛 PHE MA CÀ RỒNG CHIẾN THẮNG!', '<p>Ma Cà Rồng đã nắm quyền kiểm soát ngôi làng!</p>', 'Phe Ma Cà Rồng chiến thắng!');
}
// ---- Đồng hồ & tiện ích ----
function setCustomTimer(sec) {
  if (isClient()) return;
  stopTimer();
  state.timerTotal = Math.max(10, parseInt(sec) || 120);
  state.timerRemain = state.timerTotal;
  state.timerEndsAt = null;
  document.getElementById('customTimerInput').value = state.timerTotal;
  updateTimerUI(); broadcastTimerTick();
}
function autoTimerByAlive() { if (isClient()) return; setCustomTimer(Math.min(300, Math.max(60, (state.players.filter(p => p.alive).length || 6) * 20))); }
function adjustTimer(delta) {
  if (isClient()) return;
  state.timerRemain = Math.max(0, state.timerRemain + delta);
  state.timerTotal = Math.max(state.timerTotal, state.timerRemain);
  if (state.timerRunning) state.timerEndsAt = Date.now() + state.timerRemain * 1000;
  updateTimerUI(); broadcastTimerTick();
}
function toggleTimerRun() {
  if (isClient()) return;
  if (state.timerRunning) stopTimer();
  else {
    if (state.timerRemain <= 0) state.timerRemain = state.timerTotal;
    state.timerRunning = true;
    state.timerEndsAt = Date.now() + state.timerRemain * 1000;
    window._warned30s = state.timerRemain <= 30;
    const btn = document.getElementById('btnTimerToggle');
    if (btn) btn.innerText = '⏸️ Tạm dừng';
    updateDayGmGuide(); broadcastTimerTick();
    timerInterval = setInterval(() => {
      state.timerRemain = Math.max(0, Math.ceil((state.timerEndsAt - Date.now()) / 1000));
      updateTimerUI();
      if (state.timerRemain === 30 && !window._warned30s) { window._warned30s = true; speakText('Còn 30 giây thảo luận! Hãy đưa ra nghi vấn và bỏ phiếu.'); }
      if (state.timerRemain <= 0) { stopTimer(); try { navigator.vibrate?.([250, 100, 250]); } catch (e) {} speakText('Đã hết thời gian thảo luận! Mời cả làng biểu quyết.'); }
    }, 500);
  }
}
function stopTimer() {
  if (isClient()) return;
  state.timerRunning = false;
  state.timerEndsAt = null;
  if (timerInterval) clearInterval(timerInterval);
  const btn = document.getElementById('btnTimerToggle');
  if (btn) btn.innerText = '▶️ Bắt đầu';
  broadcastTimerTick();
}
function updateTimerUI() {
  const rm = Math.max(0, state.timerRemain || 0);
  const tot = Math.max(10, state.timerTotal || 120);
  const m = String(Math.floor(rm / 60)).padStart(2, '0'), s = String(rm % 60).padStart(2, '0');
  const txt = `${m}:${s}`;
  const tEl = document.getElementById('timerText');
  if (tEl) tEl.innerText = txt;
  const bar = document.getElementById('timerProgress');
  if (bar) { bar.max = tot; bar.value = rm; bar.className = `progress w-full h-2 ${rm <= 30 ? 'progress-error' : 'progress-warning'}`; }
  const ctEl = document.getElementById('cTimerText');
  if (ctEl) ctEl.innerText = txt;
  const cBar = document.getElementById('cTimerProgress');
  if (cBar) { cBar.max = tot; cBar.value = rm; cBar.className = `progress w-full h-2 ${rm <= 30 ? 'progress-error' : 'progress-warning'}`; }
  const cSt = document.getElementById('cTimerStateBadge');
  if (cSt) cSt.innerText = state.timerRunning ? 'Đang chạy' : (rm <= 0 ? 'Hết giờ' : 'Tạm dừng');
}

function drawNewMoonEvent() {
  if (isClient()) return alert('🔒 Chỉ Chủ phòng mới dùng được chức năng này!');
  const ev = EVENTS_DB[Math.floor(Math.random() * EVENTS_DB.length)];
  state.logs.unshift(`🎲 <b>${ev.name}:</b> ${ev.desc}`); renderLogs();
  showAnnouncementModal(ev.name, `<p>${ev.desc}</p>`, `${ev.name}. ${ev.desc}`);
}

function renderWikiModal() {
  const q = (document.getElementById('wikiSearch')?.value || '').toLowerCase();
  document.getElementById('wikiContent').innerHTML = ROLES_DB.filter(r => !q || r.name.toLowerCase().includes(q) || r.desc.toLowerCase().includes(q)).map(r => {
    const sc = r.score || 0;
    return `<div class="p-2.5 rounded-lg bg-base-200 flex gap-2"><span class="text-2xl">${r.icon}</span><div><b class="text-primary">${esc(r.name)}</b> <span class="badge badge-xs badge-outline">${sc >= 0 ? '+' + sc : sc}</span><div class="opacity-80">${esc(r.desc)}</div></div></div>`;
  }).join('');
}

function openPassAndPlayModal() { if (!state.isHost && state.roomCode) return openMySecretCardModal();
  if (!state.players.length) return;
  passPlayIndex = 0; passCardRevealed = false; updatePassPlayUI();
  document.getElementById('passPlayModal').showModal();
}

function updatePassPlayUI() {
  const p = state.players[passPlayIndex];
  const r = p?.role;
  if (!r) return;
  document.getElementById('ppPlayerName').innerText = `${p.name} (${passPlayIndex + 1}/${state.players.length})`;
  document.getElementById('ppIcon').innerText = passCardRevealed ? r.icon : '🔒';
  document.getElementById('ppRoleTitle').innerText = passCardRevealed ? r.name : 'Bài đang úp';
  document.getElementById('ppRoleDesc').innerText = passCardRevealed ? r.desc : 'Chạm "Lật bài" để xem vai';
}

function toggleRevealPassCard() { passCardRevealed = !passCardRevealed; updatePassPlayUI(); }
function nextPassPlayer() { if (!state.isHost && state.roomCode) return showToast('🔒 Chỉ được xem lá bài của chính mình!'); passCardRevealed = false; passPlayIndex = (passPlayIndex + 1) % state.players.length; updatePassPlayUI(); }
function renderLogs() { document.getElementById('logTimeline').innerHTML = state.logs.map(l => `<div class="p-2.5 rounded-lg bg-base-200">${l}</div>`).join(''); }

function showAnnouncementModal(t, b, s) {
  const dlg = document.getElementById('announcementModal');
  if (dlg.open) { modalQueue.push({ t, b, s }); return; }
  document.getElementById('modalTitle').innerText = t; document.getElementById('modalBody').innerHTML = b; lastModalSpeech = s || t; dlg.showModal();
}

function closeAnnouncementModal() {
  document.getElementById('announcementModal').close();
  if (modalQueue.length) { const n = modalQueue.shift(); showAnnouncementModal(n.t, n.b, n.s); }
  else if (window._deferHunterCheck) { window._deferHunterCheck = false; processNextHunterOrCheckWin(); }
  else if (window._autoStartDayTimerPending && state.phase === 'day' && state.isHost && !state.timerRunning) {
    window._autoStartDayTimerPending = false;
    toggleTimerRun();
  }
}

function speakModalText() { speakText(lastModalSpeech); }
function speakLastLog() { if (state.logs.length) { const d = document.createElement('div'); d.innerHTML = state.logs[0]; speakText(d.innerText); } }
function speakText(txt) { if ('speechSynthesis' in window) { window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(txt); u.lang = 'vi-VN'; window.speechSynthesis.speak(u); } }

function setWitchHeal(idx) {
  const na = NA();
  if (na.healedIdx === idx) { na.healedIdx = null; na.healed = false; }
  else { na.healedIdx = idx; na.healed = true; }
  saveActiveGame(); renderNightWizard();
}

function showToast(msg) {
  const el = document.getElementById('appToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(window._toastT);
  window._toastT = setTimeout(() => el.classList.add('hidden'), 2400);
}

let _editingPlayerIdx = null;
function openEditPlayerModal(idx) {
  if (!state.isHost) return;
  const p = state.players[idx]; if (!p) return;
  _editingPlayerIdx = idx;
  document.getElementById('editPlayerTitle').innerText = `✏️ Chỉnh sửa #${idx + 1} ${p.name}`;
  const sel = document.getElementById('editPlayerRoleSelect');
  sel.innerHTML = ROLES_DB.map(r => `<option value="${esc(r.id)}" ${p.role.id === r.id ? 'selected' : ''}>${esc(r.icon)} ${esc(r.name)}</option>`).join('');
  document.getElementById('editPlayerNoteInput').value = p.note || '';
  document.getElementById('editPlayerModal').showModal();
}

function unlinkEditingPlayerDevice() {
  if (_editingPlayerIdx === null) return;
  const p = state.players[_editingPlayerIdx]; if (!p) return;
  const key = p.name.trim().toLowerCase();
  if (state.authTokens) delete state.authTokens[key];
  if (playerAuthMap) delete playerAuthMap[key];
  saveActiveGame(); renderSetupPlayers();
  showToast(`🔌 Đã gỡ máy liên kết của ${p.name} (máy mới có thể quét QR vào lại ghế này)`);
}

function saveEditPlayerModal() {
  if (_editingPlayerIdx === null) return;
  const p = state.players[_editingPlayerIdx];
  const rId = document.getElementById('editPlayerRoleSelect').value;
  const note = document.getElementById('editPlayerNoteInput').value;
  pushUndo();
  const rObj = ROLES_DB.find(r => r.id === rId);
  if (rObj) { p.role = { ...rObj }; p.assigned = true; p.mayor = (rId === 'thitruong'); }
  p.note = Array.from(String(note ?? '').trim()).slice(0, 20).join('');
  document.getElementById('editPlayerModal').close();
  saveActiveGame(); broadcastRoomState(true); renderBoard(); renderNightWizard();
  showToast(`Đã cập nhật ${p.name}`);
}

function openNightJumpModal() {
  const steps = buildNightStepsList();
  document.getElementById('nightJumpList').innerHTML = steps.map((s, i) => `
    <button onclick="state.currentStepIdx=${i};document.getElementById('nightJumpModal').close();renderNightWizard()" class="btn btn-sm justify-start text-left ${i === state.currentStepIdx ? 'btn-primary font-bold' : 'btn-ghost'}">
      <span class="badge badge-xs mr-1">${i + 1}</span> ${s.title}
    </button>`).join('');
  document.getElementById('nightJumpModal').showModal();
}

let _clientSubTab = 'vote';
function switchClientSubTab(tab) {
  _clientSubTab = tab;
  document.getElementById('ctab-vote')?.classList.toggle('tab-active', tab === 'vote');
  document.getElementById('ctab-log')?.classList.toggle('tab-active', tab === 'log');
  document.getElementById('cDayVotePanel')?.classList.toggle('hidden', tab !== 'vote');
  document.getElementById('cDayLogPanel')?.classList.toggle('hidden', tab !== 'log');
}

function syncClientTimer(remain, total, running, endsAt) {
  state.timerTotal = Math.max(10, total ?? 120);
  state.timerRunning = !!running;
  if (window._clientTimerIv) clearInterval(window._clientTimerIv);
  if (state.timerRunning && endsAt) {
    const tick = () => {
      state.timerRemain = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      updateTimerUI();
      if (state.timerRemain <= 0 && window._clientTimerIv) clearInterval(window._clientTimerIv);
    };
    tick();
    window._clientTimerIv = setInterval(tick, 500);
  } else {
    state.timerRemain = Math.max(0, remain ?? 0);
    updateTimerUI();
  }
}

function syncClientDefenseTimer(remain, duration, endsAt, killCnt, saveCnt) {
  const bar = document.getElementById('defTimerBar'), tEl = document.getElementById('defTimerText');
  const maxDur = Math.max(Number(bar?.max) || 30, duration || 30, remain || 0);
  if (killCnt !== undefined) document.getElementById('verdictKillCnt').innerText = killCnt;
  if (saveCnt !== undefined) document.getElementById('verdictSaveCnt').innerText = saveCnt;
  const draw = (r) => {
    const rm = Math.max(0, r);
    if (tEl) tEl.innerText = `00:${String(rm).padStart(2, '0')}`;
    if (bar) { bar.max = maxDur; bar.value = rm; }
  };
  if (window._clientDefIv) clearInterval(window._clientDefIv);
  if (endsAt && endsAt > Date.now()) {
    const tick = () => {
      const rm = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      draw(rm);
      if (rm <= 0 && window._clientDefIv) clearInterval(window._clientDefIv);
    };
    tick();
    window._clientDefIv = setInterval(tick, 500);
  } else {
    draw(remain ?? 0);
  }
}

function setPeekClientCard(show, boxId = 'cPeekRevealBox') {
  const box = document.getElementById(boxId);
  if (!box) return;
  if (!show) { box.classList.add('hidden'); return; }
  const me = state.players.find(p => p.name.trim().toLowerCase() === state.myClientName.trim().toLowerCase());
  if (!me) return;
  const roleLine = (me.assigned || state.dealMode === 'auto')
    ? `<div class="text-4xl">${esc(me.role.icon)}</div><div class="font-extrabold text-lg text-primary">${esc(me.role.name)}</div><div class="text-xs opacity-85 leading-snug">${esc(me.role.desc || '')}</div>`
    : `<div class="text-xs text-warning font-bold">Chưa khai báo vai bài giấy — bấm nút "Nhập vai" bên cạnh</div>`;
  const intel = state.secretIntel ? `<div class="mt-2 p-2 rounded-lg bg-warning/15 text-warning text-xs font-bold">${esc(state.secretIntel)}</div>` : '';
  box.innerHTML = roleLine + intel;
  box.classList.remove('hidden');
}

function renderClientShell() {
  if (state.isHost) return;
  const shell = document.getElementById('clientShell');
  if (!shell) return;
  shell.classList.remove('hidden');
  document.body.classList.toggle('client-night-bg', state.phase === 'night');

  const rEl = document.getElementById('cRoomCodeText');
  if (rEl) rEl.innerText = `#${state.roomCode || '----'}`;
  const me = state.players.find(p => p.name.trim().toLowerCase() === state.myClientName.trim().toLowerCase());
  const nEl = document.getElementById('cMyNameText');
  if (nEl) nEl.innerText = me ? me.name : (state.myClientName || 'Người chơi');

  document.getElementById('cViewSetup')?.classList.toggle('hidden', state.phase !== 'setup');
  document.getElementById('cViewNight')?.classList.toggle('hidden', state.phase !== 'night');
  document.getElementById('cViewDay')?.classList.toggle('hidden', state.phase === 'setup' || state.phase === 'night');

  const deckBadges = Object.entries(state.roleCounts || {}).filter(([_, c]) => c > 0).map(([rid, c]) => {
    const r = ROLES_DB.find(x => x.id === rid);
    return r ? `<span class="badge badge-xs badge-ghost">${r.icon} ${esc(r.name)} x${c}</span>` : '';
  }).filter(Boolean).join(' ');

  // 1. Setup Lobby View
  if (state.phase === 'setup') {
    const pList = document.getElementById('cLobbyPlayers');
    if (pList) pList.innerHTML = state.players.map((p, i) => `<span class="badge badge-neutral badge-sm py-2.5">#${i + 1} ${esc(p.name)}</span>`).join('') || '<span class="text-xs opacity-60">Đang chờ người vào bàn...</span>';
    const dBox = document.getElementById('cLobbyDeck');
    if (dBox) dBox.innerHTML = deckBadges || '<span class="text-xs opacity-60">Quản trò đang chọn bộ bài...</span>';
    return;
  }

  // 2. OLED Night View
  if (state.phase === 'night') {
    const nt = document.getElementById('cNightTitle');
    if (nt) nt.innerText = `🌙 Đêm thứ ${state.day}`;
    const hybN = document.getElementById('cNightHybridBtn');
    if (hybN) hybN.classList.toggle('hidden', state.dealMode !== 'physical');
    return;
  }

  // 3. Day & Ended View
  const dHead = document.getElementById('cDayPhaseBadge');
  if (dHead) dHead.innerText = state.phase === 'ended' ? '🏁 VÁN ĐẤU KẾT THÚC' : `☀️ NGÀY THỨ ${state.day}`;
  document.getElementById('cClockCard')?.classList.toggle('hidden', state.phase === 'ended');
  document.getElementById('cHybridClaimBtn')?.classList.toggle('hidden', state.dealMode !== 'physical');

  const mySt = document.getElementById('cMyAliveBadge');
  if (mySt && me) {
    mySt.innerText = me.alive ? '🟢 Đang sống' : '💀 Đã chết';
    mySt.className = `badge badge-xs font-bold ${me.alive ? 'badge-success' : 'badge-error'}`;
  }

  const canVote = state.phase === 'day' && me && me.alive && !me.exiled && !me.charmedBy?.includes('zombie');
  const stBanner = document.getElementById('cVoteStatusBanner');
  if (stBanner) {
    if (state.phase === 'ended') {
      stBanner.innerHTML = '🏁 Ván đấu đã kết thúc — Toàn bộ vai trò đã được lật mở bên dưới!';
      stBanner.className = 'p-2.5 rounded-xl bg-success/15 text-success text-xs font-bold text-center';
      stBanner.classList.remove('hidden');
    } else if (!me?.alive) {
      stBanner.innerHTML = '💀 Bạn đã chết — chỉ theo dõi diễn biến, không thể bỏ phiếu.';
      stBanner.className = 'p-2.5 rounded-xl bg-base-200 text-xs font-semibold text-center opacity-80';
      stBanner.classList.remove('hidden');
    } else if (me.exiled || me.muted || me.charmedBy?.includes('zombie')) {
      stBanner.innerHTML = me.charmedBy?.includes('zombie') ? '🧠 Bạn đã bị Xác sống ăn não — mất quyền bỏ phiếu!' : me.exiled ? '👵 Bạn bị Phù Thủy Già đuổi khỏi làng — cấm nói & cấm bỏ phiếu hôm nay!' : '🔇 Bạn bị Người Phù Phép làm câm — KHÔNG được nói, nhưng vẫn được bấm phiếu!';
      stBanner.className = 'p-2.5 rounded-xl bg-warning/15 text-warning text-xs font-bold text-center';
      stBanner.classList.remove('hidden');
    } else if (state.doubleHangingToday) {
      stBanner.innerHTML = `🧨 Kẻ Phá Rối đã ra tay: Hôm nay treo cổ 2 lần (còn ${state.hangingsLeftToday} lượt)!`;
      stBanner.className = 'p-2.5 rounded-xl bg-error/15 text-error text-xs font-bold text-center';
      stBanner.classList.remove('hidden');
    } else {
      stBanner.classList.add('hidden');
    }
  }

  const vList = document.getElementById('cPlayersVoteList');
  if (vList) {
    vList.innerHTML = state.players.map((p, i) => {
      const isMe = me && p.name.trim().toLowerCase() === me.name.trim().toLowerCase();
      const showRole = !p.alive || state.phase === 'ended';
      const isMyPick = state.myDayVoteIdx === i;
      return `
        <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-base-100 border ${isMyPick ? 'border-error bg-error/5' : 'border-base-content/10'} ${!p.alive ? 'dead-card' : ''}">
          <div class="flex items-center gap-2 min-w-0 flex-1">
            <span class="text-xl shrink-0">${showRole ? esc(p.role.icon) : '👤'}</span>
            <div class="min-w-0">
              <div class="text-sm font-extrabold truncate">${p.name.startsWith('Ghế #') ? esc(p.name) : `#${i + 1} ${esc(p.name)}`} ${isMe ? '<span class="badge badge-xs badge-primary">Bạn</span>' : ''}</div>
              <div class="flex flex-wrap gap-1 mt-0.5">
                ${showRole ? `<span class="badge badge-xs badge-neutral">${esc(p.role.name)}</span>` : ''}
                ${p.mayor ? '<span class="badge badge-xs badge-info">🎖️ x2</span>' : ''}
                ${p.muted ? '<span class="badge badge-xs badge-warning">🔇 Câm</span>' : ''}
                ${p.charmedBy?.includes('zombie') ? '<span class="badge badge-xs badge-error">🧠 Mất não</span>' : ''}
              </div>
            </div>
          </div>
          <div class="shrink-0 flex items-center gap-1.5">
            ${!p.alive ? '<span class="badge badge-ghost badge-xs">💀 Chết</span>' : (
              state.phase === 'ended' ? '<span class="badge badge-success badge-xs">🟢 Sống</span>' : `
              <button onclick="handleBoardVoteAdjust(${i},1)" ${!canVote ? 'disabled' : ''} class="btn btn-sm ${isMyPick ? 'btn-error font-extrabold' : 'btn-outline btn-error'} min-w-[4.5rem] px-2 text-xs">
                ${isMyPick ? '✅' : '🗳️'} ${p.votes > 0 ? p.votes : 'Vote'}
              </button>`
            )}
          </div>
        </div>`;
    }).join('');
  }

  const lBox = document.getElementById('cPublicLogsList');
  if (lBox) lBox.innerHTML = (state.logs || []).map(l => `<div class="p-2.5 rounded-xl bg-base-100 border border-base-content/10 text-xs">${l}</div>`).join('') || '<div class="text-xs opacity-60 text-center py-4">Chưa có diễn biến nào.</div>';

  const dDay = document.getElementById('cDayDeckBox');
  if (dDay) dDay.innerHTML = deckBadges;
  updateTimerUI();
}

function resyncOnWake() {
  if (document.hidden || !state.roomCode) return;
  if (state.isHost) {
    if (!mqttClient || !mqttClient.connected) reopenHostPeerIfNeeded();
    else { broadcastRoomState(true); broadcastTimerTick(); }
  } else {
    if (!mqttClient || !mqttClient.connected) joinOnlineRoom(state.roomCode);
    else sendActionToHost({ type: 'REQUEST_SYNC', roomCode: state.roomCode });
  }
}
document.addEventListener('visibilitychange', resyncOnWake);
window.addEventListener('online', resyncOnWake);

initApp();
