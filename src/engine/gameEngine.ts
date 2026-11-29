import { BASE_ROLES, HIDDEN_ROLE, getRoleById } from './rolesData';
import type {
  ClientGameSnapshot,
  ClientPrivateCard,
  DealMode,
  DefenseState,
  GameState,
  LogEntry,
  NightActions,
  NightMissingItem,
  NightStepDef,
  Player,
  RoleActType,
  RoleDef,
  WinCheckResult,
} from './types';

export function makeId(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

export function createEmptyNightActions(lovers: number[] = []): NightActions {
  return {
    protectedIdx: null,
    priestIdx: null,
    redirectIdx: null,
    bitten: [],
    alphaConvert: false,
    healed: false,
    healedIdx: null,
    poisonedIdx: null,
    inspectMap: {},
    muteMap: {},
    troubleTriggered: false,
    killMap: {},
    charmMap: {},
    mentalistPair: [],
    lovers: [...lovers],
  };
}

export function createEmptyDefenseState(): DefenseState {
  return {
    active: false,
    targetIdx: null,
    remain: 30,
    duration: 30,
    endsAt: null,
    killCnt: 0,
    saveCnt: 0,
    manualKill: 0,
    manualSave: 0,
  };
}

export function createPlayer(name: string, allRoles: RoleDef[] = BASE_ROLES): Player {
  const vil = getRoleById('danlang', allRoles);
  return {
    id: makeId('pl'),
    name: Array.from(name.trim()).slice(0, 25).join(''),
    note: '',
    role: { ...vil },
    assigned: false,
    alive: true,
    lover: false,
    charmed: false,
    charmedBy: [],
    muted: false,
    exiled: false,
    mayor: false,
    votes: 0,
    manualVotes: 0,
    elderLives: 2,
  };
}

export function createDefaultRoleCounts(allRoles: RoleDef[] = BASE_ROLES): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of allRoles) {
    counts[r.id] = r.defaultCount || 0;
  }
  return counts;
}

export function createInitialGameState(allRoles: RoleDef[] = BASE_ROLES): GameState {
  return {
    phase: 'setup',
    day: 1,
    dealMode: 'auto',
    stepByStepMode: true,
    currentStepIdx: 0,
    hideBoardRoles: false,
    players: [],
    roleCounts: createDefaultRoleCounts(allRoles),
    witchHealLeft: true,
    witchPoisonLeft: true,
    alphaCurseLeft: true,
    piUsed: false,
    priestBlessLeft: true,
    huntressArrowLeft: true,
    troublemakerLeft: true,
    doubleHangingToday: false,
    hangingsLeftToday: 1,
    hungSomeoneToday: false,
    villageLostPowers: false,
    wolfCubDiedLastPhase: false,
    wolvesSickThisNight: false,
    anyWolfDiedYet: false,
    toughGuyDelayedIndices: [],
    vampireVictimIdx: null,
    mummyLinkedIdx: null,
    lastProtectedIdx: null,
    idolMap: {},
    hoodlumTargets: [],
    timerTotal: 120,
    timerRemain: 120,
    timerRunning: false,
    timerEndsAt: null,
    nightActions: createEmptyNightActions(),
    dayVoteMap: {},
    verdictVoteMap: {},
    defenseState: createEmptyDefenseState(),
    pendingHunters: [],
    winnerTitle: null,
    winnerSummary: null,
    logs: [],
  };
}

export function isRealWolf(p?: Pick<Player, 'role'> | null): boolean {
  return Boolean(p?.role?.team === 'wolf' && !['kephanboi', 'phapsusoi', 'ongke'].includes(p.role.id));
}

export function isVillagerPowerBlocked(state: Pick<GameState, 'villageLostPowers'>, role?: RoleDef | null): boolean {
  return Boolean(state.villageLostPowers && role?.team === 'villager');
}

export function isRoleInDeck(state: Pick<GameState, 'roleCounts' | 'players'>, roleId: string): boolean {
  return (state.roleCounts[roleId] || 0) > 0 || state.players.some((p) => p.role.id === roleId);
}

export function getTotalDeckRoles(roleCounts: Record<string, number>): number {
  return Object.values(roleCounts).reduce((sum, n) => sum + (n > 0 ? n : 0), 0);
}

export function calculateDeckBalance(roleCounts: Record<string, number>, allRoles: RoleDef[] = BASE_ROLES): number {
  return allRoles.reduce((sum, r) => sum + (roleCounts[r.id] || 0) * (r.score || 0), 0);
}

export function autoBalanceDeckCounts(targetPlayers: number, allRoles: RoleDef[] = BASE_ROLES): Record<string, number> {
  const n = Math.max(5, Math.min(68, targetPlayers || 8));
  const counts: Record<string, number> = {};
  for (const r of allRoles) counts[r.id] = 0;

  const wolves = Math.max(1, Math.floor(n / 4));
  counts.soi = wolves;
  counts.tientri = 1;
  counts.baove = 1;
  if (n >= 7) counts.phuthuy = 1;
  if (n >= 9) counts.thosan = 1;
  if (n >= 12) counts.thitruong = 1;
  if (n >= 14) counts.phapsusoi = 1;

  const used = Object.values(counts).reduce((a, b) => a + b, 0);
  counts.danlang = Math.max(1, n - used);
  return counts;
}

export function getAliveCircleNeighbor(players: Player[], fromIdx: number, step: -1 | 1): number | null {
  const n = players.length;
  if (n <= 1) return null;
  for (let k = 1; k < n; k++) {
    const j = (fromIdx + step * k + n) % n;
    if (players[j]?.alive) return j;
  }
  return null;
}

export function getCircularDistance(totalPlayers: number, a: number, b: number): number {
  if (totalPlayers <= 0) return 0;
  const d = Math.abs(a - b);
  return Math.min(d, totalPlayers - d);
}

export interface NightPreview {
  effectiveBitten: number[];
  isProtected: (idx: number) => boolean;
  isHealed: (idx: number, pos?: number) => boolean;
  convertingSet: Set<number>;
  wolverineClosest: boolean;
}

export function getNightPreview(state: GameState): NightPreview {
  const na = state.nightActions;
  const effectiveBitten = Array.from(
    new Set(na.bitten.map((b, idx) => (idx === 0 && na.redirectIdx !== null ? na.redirectIdx : b))),
  );
  const isProtected = (idx: number) => idx === na.protectedIdx || idx === na.priestIdx;
  const isHealed = (idx: number, pos = 0) =>
    na.healedIdx === idx || (na.healed && na.healedIdx === null && pos === 0 && effectiveBitten[0] === idx);

  const convertingSet = new Set<number>();
  effectiveBitten.forEach((bIdx, pos) => {
    const v = state.players[bIdx];
    if (!v || isProtected(bIdx) || isHealed(bIdx, pos)) return;
    if (v.role.id === 'kebinguyen') convertingSet.add(bIdx);
    if (na.alphaConvert && state.alphaCurseLeft && pos === 0 && v.role.id !== 'macarong') {
      convertingSet.add(bIdx);
    }
  });

  let wolverineClosest = false;
  const aliveWolves = state.players
    .map((p, i) => ({ p, i }))
    .filter((x) => x.p.alive && isRealWolf(x.p));
  const wolv = aliveWolves.find((x) => x.p.role.id === 'chonwolverine');
  if (wolv && effectiveBitten.length > 0) {
    wolverineClosest = effectiveBitten.some((vIdx) => {
      const wDist = getCircularDistance(state.players.length, wolv.i, vIdx);
      const minDist = Math.min(...aliveWolves.map((w) => getCircularDistance(state.players.length, w.i, vIdx)));
      return wDist === minDist;
    });
  }

  return { effectiveBitten, isProtected, isHealed, convertingSet, wolverineClosest };
}

export function appearsAsWolf(
  state: GameState,
  idx: number,
  preview?: NightPreview,
): { isWolf: boolean; isVampire: boolean } {
  const p = state.players[idx];
  if (!p) return { isWolf: false, isVampire: false };
  if (preview?.convertingSet.has(idx)) return { isWolf: true, isVampire: false };
  if (p.role.id === 'macarong') return { isWolf: false, isVampire: true };
  const isWolf =
    (isRealWolf(p) && p.role.id !== 'wolfman') || ['nguoilaisoi', 'bigfoot'].includes(p.role.id);
  return { isWolf, isVampire: false };
}

export function didPlayerWakeTonight(state: GameState, p?: Player | null): boolean {
  if (!p || !p.alive || !p.role || p.role.act === 'none') return false;
  if (isVillagerPowerBlocked(state, p.role)) return false;
  const id = p.role.id;
  const act = p.role.act;
  if (id === 'bloodymary') return false;
  if (id === 'soichiembao') return state.anyWolfDiedYet;
  if (id === 'tientritapsu') {
    const seerInDeck = isRoleInDeck(state, 'tientri');
    const seerAlive = state.players.some((x) => x.alive && x.role.id === 'tientri');
    return seerInDeck ? !seerAlive : true;
  }
  if (id === 'nanhsoi' && state.day > 1) {
    const aliveW = state.players.filter((x) => x.alive && isRealWolf(x));
    return aliveW.length <= 1;
  }
  if (id === 'soidaukho') return true;
  if (id === 'thamtu' && state.piUsed) return false;
  if (id === 'thaytu' && !state.priestBlessLeft) return false;
  if (id === 'nuthosan' && !state.huntressArrowLeft) return false;
  if (id === 'kepharoi' && !state.troublemakerLeft) return false;
  if (act === 'passive') return false;
  const night1Only: RoleActType[] = ['ally', 'cupid', 'idol', 'hoodlum', 'minion', 'beholder', 'count'];
  if (night1Only.includes(act)) return state.day === 1;
  return true;
}

export function getMaxWolfBites(state: GameState): number {
  const bigBadAlive = state.players.some((p) => p.alive && p.role.id === 'soitrum') && !state.anyWolfDiedYet;
  return (state.wolfCubDiedLastPhase ? 2 : 1) + (bigBadAlive ? 1 : 0);
}

export function validateGameStart(
  roleCounts: Record<string, number>,
  allRoles: RoleDef[] = BASE_ROLES,
): { ok: true; totalRoles: number } | { ok: false; error: string } {
  const totalRoles = getTotalDeckRoles(roleCounts);
  if (totalRoles < 5) {
    return { ok: false, error: `Cần tối thiểu 5 người chơi / 5 lá bài để bắt đầu (hiện có ${totalRoles} lá).` };
  }
  const wolfCnt = allRoles
    .filter((r) => r.team === 'wolf' && !['kephanboi', 'phapsusoi', 'ongke'].includes(r.id))
    .reduce((sum, r) => sum + (roleCounts[r.id] || 0), 0);
  const thirdCnt = allRoles
    .filter((r) => r.team === 'third')
    .reduce((sum, r) => sum + (roleCounts[r.id] || 0), 0);

  if (wolfCnt === 0 && thirdCnt === 0) {
    return { ok: false, error: 'Bộ bài cần ít nhất 1 Ma sói hoặc vai Phe thứ 3 đối kháng.' };
  }
  if (wolfCnt >= totalRoles - wolfCnt) {
    return {
      ok: false,
      error: `Số lượng Ma sói (${wolfCnt}) phải nhỏ hơn phần còn lại của làng (${totalRoles - wolfCnt}).`,
    };
  }
  return { ok: true, totalRoles };
}

export function startGameState(
  prevState: GameState,
  dealMode: DealMode,
  allRoles: RoleDef[] = BASE_ROLES,
  rng: () => number = Math.random,
): { state: GameState; error?: string } {
  const nextRoleCounts = { ...prevState.roleCounts };
  if (nextRoleCounts.hoitamdiem === 1) nextRoleCounts.hoitamdiem = 2;

  const savedNames = prevState.players.map((p) => p.name).filter(Boolean);
  let totalRoles = getTotalDeckRoles(nextRoleCounts);

  if (savedNames.length > 0 && savedNames.length !== totalRoles) {
    if (savedNames.length > totalRoles) {
      nextRoleCounts.danlang = (nextRoleCounts.danlang || 0) + (savedNames.length - totalRoles);
      totalRoles = getTotalDeckRoles(nextRoleCounts);
    } else if (savedNames.length >= 5) {
      const diff = totalRoles - savedNames.length;
      const curVil = nextRoleCounts.danlang || 0;
      if (curVil >= diff) {
        nextRoleCounts.danlang = curVil - diff;
        totalRoles = getTotalDeckRoles(nextRoleCounts);
      }
    }
  }

  const check = validateGameStart(nextRoleCounts, allRoles);
  if (!check.ok) {
    return { state: prevState, error: check.error };
  }

  const vil = getRoleById('danlang', allRoles);
  const players: Player[] = [];
  for (let i = 0; i < totalRoles; i++) {
    const existing = prevState.players[i];
    const p = createPlayer(savedNames[i] || `Ghế ${i + 1}`, allRoles);
    if (existing) p.id = existing.id;
    players.push(p);
  }

  if (dealMode === 'auto') {
    const deck: RoleDef[] = [];
    for (const r of allRoles) {
      const cnt = nextRoleCounts[r.id] || 0;
      for (let i = 0; i < cnt; i++) deck.push({ ...r });
    }
    while (deck.length < totalRoles) deck.push({ ...vil });

    for (let round = 0; round < 3; round++) {
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
    }

    players.forEach((p, i) => {
      p.role = { ...deck[i] };
      p.assigned = true;
      p.mayor = p.role.id === 'thitruong';
    });
  } else {
    players.forEach((p) => {
      p.role = { ...vil };
      p.assigned = false;
      p.mayor = false;
    });
  }

  const deckSummary = Object.entries(nextRoleCounts)
    .filter(([, c]) => c > 0)
    .map(([rid, c]) => {
      const r = getRoleById(rid, allRoles);
      return `${r.name} x${c}`;
    })
    .join(', ');

  const startLog: LogEntry = {
    id: makeId('log'),
    timestamp: Date.now(),
    phase: 'night',
    day: 1,
    title: 'Bắt đầu ván đấu',
    detail: `${totalRoles} người chơi · Chế độ ${dealMode === 'auto' ? 'Máy chia bài' : 'Bài giấy Hybrid'} · Bộ bài: ${deckSummary}`,
    publicText: `Bắt đầu ván đấu mới với ${totalRoles} người chơi.`,
  };

  const nextState: GameState = {
    ...createInitialGameState(allRoles),
    phase: 'night',
    day: 1,
    dealMode,
    stepByStepMode: prevState.stepByStepMode,
    hideBoardRoles: prevState.hideBoardRoles,
    timerTotal: prevState.timerTotal,
    timerRemain: prevState.timerTotal,
    players,
    roleCounts: nextRoleCounts,
    logs: [startLog],
  };

  return { state: nextState };
}

export function buildNightSteps(state: GameState, allRoles: RoleDef[] = BASE_ROLES): NightStepDef[] {
  const alive = state.players.filter((p) => p.alive);
  const aliveRealWolves = alive.filter((p) => isRealWolf(p));
  const onlyVegWolf = aliveRealWolves.length > 0 && aliveRealWolves.every((p) => p.role.id === 'soianchay');
  const maxBites = getMaxWolfBites(state);
  const bigBadAlive = state.players.some((p) => p.alive && p.role.id === 'soitrum') && !state.anyWolfDiedYet;
  const preview = getNightPreview(state);

  const steps: NightStepDef[] = [
    {
      id: 'start',
      kind: 'start',
      title: `Mở màn Đêm ${state.day}`,
      say: 'Mọi người hãy nhắm mắt đi ngủ. Cả ngôi làng chìm vào bóng tối.',
      gesture: 'Quan sát đảm bảo toàn bộ người chơi đã nhắm mắt trước khi gọi vai đầu tiên.',
    },
  ];

  if (state.day === 3 && isRoleInDeck(state, 'sayruou')) {
    const drunkIdx = state.players.findIndex((p) => p.role.id === 'sayruou' && p.alive);
    if (drunkIdx >= 0) {
      steps.push({
        id: 'drunk_night3',
        kind: 'drunk',
        roleId: 'sayruou',
        title: 'Say rượu tỉnh giấc (Đêm 3)',
        say: 'Mời người Say rượu mở mắt để nhận vai trò thực sự của mình.',
        gesture: `Chọn vai trò thực tế cho ghế #${drunkIdx + 1} (${state.players[drunkIdx].name}).`,
      });
    }
  }

  const effOrder = (r: RoleDef) =>
    (r.id === 'soichiembao' && state.anyWolfDiedYet) ||
    (r.id === 'soidaukho' && state.day > 1) ||
    r.act === 'bigbad'
      ? 12
      : r.order;

  const activeRoles = allRoles
    .filter((r) => r.act !== 'none' && isRoleInDeck(state, r.id))
    .sort((a, b) => effOrder(a) - effOrder(b));

  let wolfPackAdded = false;
  const pushWolfPack = () => {
    if (wolfPackAdded) return;
    wolfPackAdded = true;
    const disableBite = state.wolvesSickThisNight || onlyVegWolf;
    const hints: string[] = [];
    if (bigBadAlive) hints.push('Sói trùm còn sống và chưa có Sói chết (+1 lượt cắn).');
    if (state.wolfCubDiedLastPhase) hints.push('Sói con vừa thiệt mạng (+1 lượt cắn đêm nay).');
    if (state.day > 1 && aliveRealWolves.length > 1 && aliveRealWolves.some((w) => w.role.id === 'nanhsoi')) {
      hints.push('Lưu ý: Nanh sói không thức dậy khi vẫn còn Sói khác sống.');
    }
    if (preview.wolverineClosest) {
      hints.push('Cảnh báo Wolverine: ngồi gần nạn nhân nhất — nhớ tạo tiếng kim loại sáng nay.');
    }
    steps.push({
      id: 'wolves',
      kind: 'wolves',
      roleId: 'soi',
      title: state.wolvesSickThisNight
        ? 'Đàn Ma sói (Bị ốm — mất lượt)'
        : onlyVegWolf
          ? 'Đàn Ma sói (Sói ăn chay — không cắn)'
          : `Đàn Ma sói (Cắn tối đa ${maxBites})`,
      say: disableBite
        ? 'Ma sói dậy đi... Đêm nay bầy sói không thể chọn nạn nhân.'
        : `Ma sói mở mắt nhận diện nhau. Đêm nay thống nhất cắn ${maxBites > 1 ? `${maxBites} người` : 'ai'}?`,
      gesture: hints.length ? hints.join(' ') : 'Chạm vào người chơi bị đàn Sói thống nhất chỉ tay.',
      deadWarning:
        state.dealMode === 'auto' &&
        state.players.some((p) => isRealWolf(p)) &&
        aliveRealWolves.length === 0,
    });
  };

  for (const r of activeRoles) {
    const isNight1Only = ['passive', 'ally', 'cupid', 'idol', 'hoodlum', 'minion', 'beholder', 'count'].includes(r.act);

    if (r.id === 'honma' && state.day > 1 && state.players.some((p) => p.role.id === 'honma' && !p.alive)) {
      steps.push({
        id: 'role_honma_clue',
        kind: 'ghost_clue',
        roleId: 'honma',
        role: r,
        title: 'Con ma (Gợi ý một chữ cái)',
        say: 'Mời Con ma mở mắt viết một chữ cái gợi ý lên giấy cho dân làng.',
        gesture: 'Chỉ được viết đúng 1 chữ cái, không viết tên riêng.',
      });
      continue;
    }

    if (r.id === 'soidaukho' && state.day > 1) {
      pushWolfPack();
      continue;
    }
    if (r.act === 'bigbad') {
      pushWolfPack();
      continue;
    }
    if (state.day > 1 && isNight1Only && !(r.id === 'soichiembao' && state.anyWolfDiedYet)) {
      continue;
    }
    if (r.act === 'bloodymary' && !state.players.some((p) => p.role.id === 'bloodymary' && !p.alive)) {
      continue;
    }
    if (r.act === 'wolf' || (r.id === 'soichiembao' && state.day > 1 && state.anyWolfDiedYet)) {
      pushWolfPack();
      continue;
    }

    const holders = state.players.filter((p) => p.role.id === r.id);
    const allDead = holders.length > 0 && holders.every((h) => !h.alive) && r.act !== 'bloodymary';
    const powerBlocked = isVillagerPowerBlocked(state, r);

    let say = `Mời ${r.name} mở mắt thực hiện kỹ năng.`;
    if (r.act === 'cupid') say = 'Mời Thần tình yêu chọn hai người ghép đôi, sau đó chạm vai để họ nhìn nhau.';
    else if (r.act === 'witch') say = 'Mời Phù thủy dậy. Người này bị tấn công, bạn có muốn cứu không? Bạn có dùng bình độc không?';
    else if (r.act === 'seer' || r.act === 'aura' || r.act === 'mystic' || r.act === 'sorceress' || r.act === 'apprentice') {
      say = `Mời ${r.name} dậy và chỉ tay vào một người để soi.`;
    } else if (r.act === 'guard' || r.act === 'priest') {
      say = `Mời ${r.name} dậy chọn một người để bảo vệ đêm nay.`;
    } else if (r.act === 'pi') {
      say = 'Mời Thám tử chỉ vào một người để kiểm tra người đó cùng hai người ngồi sát bên.';
    } else if (r.act === 'insomniac') {
      say = 'Mời Mất ngủ dậy nhận dấu hiệu xem hai người bên cạnh đêm nay có thức dậy không.';
    } else if (r.act === 'trouble') {
      say = 'Mời Kẻ phá rối dậy: bạn có muốn kích hoạt hai lượt treo cổ vào ngày mai không?';
    } else if (r.act === 'minion' || r.act === 'beholder') {
      say = `Mời ${r.name} mở mắt nhận diện mục tiêu đồng hành.`;
    } else if (r.act === 'passive' || r.act === 'ally') {
      say = `Mời ${r.name} mở mắt nhận diện vai trò đêm đầu tiên.`;
    }

    steps.push({
      id: `role_${r.id}`,
      kind: 'role',
      roleId: r.id,
      role: r,
      title: powerBlocked ? `${r.name} (Đã mất kỹ năng)` : r.name,
      say,
      gesture: powerBlocked
        ? 'Già làng đã bị phe Dân giết nhầm — toàn bộ Dân làng mất kỹ năng đặc biệt.'
        : r.desc,
      deadWarning: allDead,
      powerBlocked,
    });
  }

  if (
    !wolfPackAdded &&
    activeRoles.some((r) => r.team === 'wolf' && !['kephanboi', 'phapsusoi', 'soichiembao', 'ongke'].includes(r.id))
  ) {
    pushWolfPack();
  }

  steps.push({
    id: 'summary',
    kind: 'summary',
    title: `Tổng kết Đêm ${state.day}`,
    say: 'Trời sáng rồi! Mọi người hãy mở mắt ra và lắng nghe diễn biến đêm qua.',
    gesture: 'Kiểm tra danh sách hành động còn sót trước khi bấm Trời sáng.',
  });

  return steps;
}

export function getMissingNightRoles(state: GameState, allRoles: RoleDef[] = BASE_ROLES): NightMissingItem[] {
  const na = state.nightActions;
  const alive = state.players.filter((p) => p.alive);
  const missing: NightMissingItem[] = [];

  const hasActiveRole = (id: string) => {
    if (!isRoleInDeck(state, id)) return false;
    const r = getRoleById(id, allRoles);
    if (isVillagerPowerBlocked(state, r)) return false;
    if (state.dealMode === 'auto') {
      return state.players.some((p) => p.alive && p.role.id === id);
    }
    const allH = state.players.filter((p) => p.role.id === id);
    return allH.length === 0 || allH.some((p) => p.alive);
  };

  const aliveRealWolves = alive.filter((p) => isRealWolf(p));
  const onlyVegWolf = aliveRealWolves.length > 0 && aliveRealWolves.every((p) => p.role.id === 'soianchay');
  const wolvesCanBite =
    !state.wolvesSickThisNight &&
    !onlyVegWolf &&
    (state.dealMode === 'physical'
      ? allRoles.some((r) => r.team === 'wolf' && !['kephanboi', 'phapsusoi', 'ongke'].includes(r.id) && isRoleInDeck(state, r.id))
      : aliveRealWolves.length > 0);

  if (wolvesCanBite) {
    const maxBites = getMaxWolfBites(state);
    if (na.bitten.length === 0) {
      missing.push({ roleKey: 'wolves', stepTitleMatch: 'Đàn Ma sói', reason: 'Đàn Ma sói chưa chọn nạn nhân.' });
    } else if (maxBites >= 2 && na.bitten.length < maxBites && alive.length >= maxBites) {
      missing.push({
        roleKey: 'wolves',
        stepTitleMatch: 'Đàn Ma sói',
        reason: `Đêm nay Sói được cắn ${maxBites} người (mới chọn ${na.bitten.length}).`,
      });
    }
  }

  if (hasActiveRole('baove') && na.protectedIdx === null) {
    missing.push({ roleKey: 'baove', stepTitleMatch: 'Bảo vệ', reason: 'Bảo vệ chưa chọn mục tiêu.' });
  }

  const seerIds = ['tientri', 'tientrihaoquang', 'tientribian', 'phapsusoi'];
  if (!state.players.some((p) => p.alive && p.role.id === 'tientri')) seerIds.push('tientritapsu');
  for (const id of seerIds) {
    if (hasActiveRole(id) && (na.inspectMap[id] === undefined || na.inspectMap[id] === null)) {
      const r = getRoleById(id, allRoles);
      missing.push({ roleKey: id, stepTitleMatch: r.name, reason: `${r.name} chưa chọn người soi.` });
    }
  }

  if (hasActiveRole('nhatinhthanhoc') && na.mentalistPair.length < 2) {
    missing.push({ roleKey: 'nhatinhthanhoc', stepTitleMatch: 'Nhà tinh thần học', reason: 'Nhà tinh thần học chưa chọn đủ 2 người.' });
  }

  if (state.day === 1) {
    if (hasActiveRole('cupid') && na.lovers.length !== 2) {
      missing.push({ roleKey: 'cupid', stepTitleMatch: 'Thần tình yêu', reason: 'Thần tình yêu chưa ghép đủ 2 người.' });
    }
    if (hasActiveRole('ducon') && state.hoodlumTargets.length !== 2) {
      missing.push({ roleKey: 'ducon', stepTitleMatch: 'Du côn', reason: 'Du côn chưa chọn đủ 2 mục tiêu.' });
    }
    for (const id of ['nhanban', 'soidaukho', 'metre', 'nostradamus']) {
      if (hasActiveRole(id) && (state.idolMap[id] === undefined || state.idolMap[id] === null)) {
        const r = getRoleById(id, allRoles);
        missing.push({ roleKey: id, stepTitleMatch: r.name, reason: `${r.name} chưa chọn mục tiêu đêm 1.` });
      }
    }
  }

  for (const id of ['bagia', 'nguoiphuphep']) {
    if (hasActiveRole(id) && (na.muteMap[id] === undefined || na.muteMap[id] === null)) {
      const r = getRoleById(id, allRoles);
      missing.push({ roleKey: id, stepTitleMatch: r.name, reason: `${r.name} chưa chọn mục tiêu.` });
    }
  }

  for (const id of ['macarong', 'mummy', 'chupacabra']) {
    if (hasActiveRole(id) && (na.killMap[id] === undefined || na.killMap[id] === null)) {
      const r = getRoleById(id, allRoles);
      missing.push({ roleKey: id, stepTitleMatch: r.name, reason: `${r.name} chưa chọn mục tiêu.` });
    }
  }

  if (
    isRoleInDeck(state, 'bloodymary') &&
    state.players.some((p) => p.role.id === 'bloodymary' && !p.alive) &&
    (na.killMap.bloodymary === undefined || na.killMap.bloodymary === null)
  ) {
    missing.push({ roleKey: 'bloodymary', stepTitleMatch: 'Bloody Mary', reason: 'Bloody Mary (đã chết) chưa chọn nạn nhân.' });
  }

  for (const id of ['dracula', 'kethoisao', 'zombie', 'theblob']) {
    if (hasActiveRole(id) && (na.charmMap[id] === undefined || na.charmMap[id] === null)) {
      const r = getRoleById(id, allRoles);
      missing.push({ roleKey: id, stepTitleMatch: r.name, reason: `${r.name} chưa chọn mục tiêu đêm nay.` });
    }
  }

  return missing;
}

function cloneGameState(state: GameState): GameState {
  return {
    ...state,
    players: state.players.map((p) => ({
      ...p,
      role: { ...p.role },
      charmedBy: [...(p.charmedBy || [])],
    })),
    roleCounts: { ...state.roleCounts },
    toughGuyDelayedIndices: [...state.toughGuyDelayedIndices],
    idolMap: { ...state.idolMap },
    hoodlumTargets: [...state.hoodlumTargets],
    nightActions: {
      ...state.nightActions,
      bitten: [...state.nightActions.bitten],
      inspectMap: { ...state.nightActions.inspectMap },
      muteMap: { ...state.nightActions.muteMap },
      killMap: { ...state.nightActions.killMap },
      charmMap: { ...state.nightActions.charmMap },
      mentalistPair: [...state.nightActions.mentalistPair],
      lovers: [...state.nightActions.lovers],
    },
    dayVoteMap: { ...state.dayVoteMap },
    verdictVoteMap: { ...state.verdictVoteMap },
    defenseState: { ...state.defenseState },
    pendingHunters: [...state.pendingHunters],
    logs: [...state.logs],
  };
}

export function applyChainDeaths(
  state: GameState,
  deadSet: Set<number>,
  notes: string[],
): void {
  let added = true;
  while (added) {
    added = false;
    for (const idx of Array.from(deadSet)) {
      const p = state.players[idx];
      if (!p) continue;

      if (p.lover && state.nightActions.lovers.length === 2) {
        const partner = state.nightActions.lovers.find((i) => i !== idx);
        if (partner !== undefined && state.players[partner]?.alive && !deadSet.has(partner)) {
          deadSet.add(partner);
          added = true;
          notes.push(`${state.players[partner].name} chết theo người yêu.`);
        }
      }

      if (state.idolMap.soidaukho === idx) {
        const snowIdx = state.players.findIndex((x) => x.role.id === 'soidaukho' && x.alive);
        if (snowIdx >= 0 && !deadSet.has(snowIdx)) {
          deadSet.add(snowIdx);
          added = true;
          notes.push(`Sói tuyết ${state.players[snowIdx].name} chết theo bạn đồng hành.`);
        }
      }

      if (p.role.id === 'soidaukho' && state.idolMap.soidaukho != null) {
        const compIdx = state.idolMap.soidaukho;
        if (state.players[compIdx]?.alive && !deadSet.has(compIdx)) {
          deadSet.add(compIdx);
          added = true;
          notes.push(`${state.players[compIdx].name} chết theo Sói tuyết.`);
        }
      }

      if (p.role.id === 'metre' && state.idolMap.metre != null) {
        const childIdx = state.idolMap.metre;
        if (state.players[childIdx]?.alive && !deadSet.has(childIdx)) {
          deadSet.add(childIdx);
          added = true;
          notes.push(`${state.players[childIdx].name} chết theo Mẹ trẻ.`);
        }
      }

      if (p.role.id === 'kedanhbom') {
        const left = getAliveCircleNeighbor(state.players, idx, -1);
        const right = getAliveCircleNeighbor(state.players, idx, 1);
        for (const adj of [left, right]) {
          if (adj !== null && adj !== idx && state.players[adj]?.alive && !deadSet.has(adj)) {
            deadSet.add(adj);
            added = true;
            notes.push(`Bom nổ kéo theo ${state.players[adj].name}.`);
          }
        }
      }
    }
  }

  for (const idx of Array.from(deadSet)) {
    const p = state.players[idx];
    if (!p || !p.alive) continue;
    p.alive = false;
    if (isRealWolf(p)) state.anyWolfDiedYet = true;
    if (p.role.id === 'soicon') state.wolfCubDiedLastPhase = true;
    if (p.role.id === 'thosan' && !state.villageLostPowers && !state.pendingHunters.includes(idx)) {
      state.pendingHunters.push(idx);
    }

    if (state.idolMap.nhanban === idx) {
      const doppel = state.players.find((x) => x.role.id === 'nhanban' && x.alive);
      if (doppel) {
        doppel.role = { ...p.role, name: `${p.role.name} (Nhân bản)` };
        if (p.role.id === 'thitruong') doppel.mayor = true;
        notes.push(`${doppel.name} (Nhân bản) kế thừa vai trò ${p.role.name}.`);
      }
    }
  }
}

export function resolveNightPhase(
  prevState: GameState,
  allRoles: RoleDef[] = BASE_ROLES,
): {
  state: GameState;
  deadIndices: number[];
  announcementTitle: string;
  announcementBody: string;
  announcementSpeech: string;
} {
  const next = cloneGameState(prevState);
  next.phase = 'day';
  const na = next.nightActions;
  const dead = new Set<number>();
  const notes: string[] = [];

  next.wolfCubDiedLastPhase = false;
  next.wolvesSickThisNight = false;
  next.hungSomeoneToday = false;

  // 1. Tough Guy delayed death from previous night
  const remainingDelayed: number[] = [];
  for (const tgIdx of next.toughGuyDelayedIndices) {
    if (next.players[tgIdx]?.alive) {
      dead.add(tgIdx);
      notes.push(`Người cứng cỏi ${next.players[tgIdx].name} hết thời gian cầm cự và qua đời.`);
    }
  }
  next.toughGuyDelayedIndices = remainingDelayed;

  // 2. Old Man age limit (Night X >= alive wolves + 1)
  const currentWolvesCnt = next.players.filter((p) => p.alive && isRealWolf(p)).length;
  next.players.forEach((p, idx) => {
    if (p.alive && p.role.id === 'onggia' && next.day >= currentWolvesCnt + 1) {
      dead.add(idx);
      notes.push(`Ông già ${p.name} qua đời vì giới hạn tuổi thọ (Đêm ${next.day}).`);
    }
  });

  next.lastProtectedIdx = na.protectedIdx;
  if (na.priestIdx !== null) next.priestBlessLeft = false;
  if (na.inspectMap.thamtu !== undefined && na.inspectMap.thamtu !== null) next.piUsed = true;

  const preview = getNightPreview(next);
  if (preview.wolverineClosest) {
    notes.push('Cảnh báo Wolverine: tiếng kim loại vang lên từ vị trí gần nạn nhân nhất.');
  }

  if (next.day === 1) {
    next.players.forEach((p, idx) => {
      if (p.alive && p.role.id === 'honma') {
        dead.add(idx);
        notes.push(`Con ma ${p.name} tự động qua đời cuối Đêm 1 để gửi chữ cái gợi ý từ các đêm sau.`);
      }
    });
  }

  if (na.troubleTriggered && next.troublemakerLeft) {
    next.troublemakerLeft = false;
    next.doubleHangingToday = true;
    next.hangingsLeftToday = 2;
    notes.push('Kẻ phá rối kích hoạt 2 lượt treo cổ trong ngày hôm nay.');
  } else {
    next.doubleHangingToday = false;
    next.hangingsLeftToday = 1;
  }

  // Immutable effective bitten list (Leprechaun redirect)
  const effectiveBitten = Array.from(
    new Set(na.bitten.map((b, idx) => (idx === 0 && na.redirectIdx !== null ? na.redirectIdx : b))),
  );
  if (na.redirectIdx !== null && na.bitten.length > 0 && next.players[na.redirectIdx]) {
    notes.push(`Yêu tinh chuyển hướng vết cắn của Sói sang ${next.players[na.redirectIdx].name}.`);
  }

  let wolfKilled = false;
  const wolfTemplate = getRoleById('soi', allRoles);
  const vampTemplate = getRoleById('macarong', allRoles);

  effectiveBitten.forEach((bIdx, idx) => {
    const v = next.players[bIdx];
    if (!v || !v.alive) return;
    const healedThis = na.healedIdx === bIdx || (na.healed && na.healedIdx === null && idx === 0);
    if (healedThis) next.witchHealLeft = false;

    const shielded = bIdx === na.protectedIdx || bIdx === na.priestIdx || healedThis;
    if (shielded) {
      notes.push(`${v.name} được bảo vệ hoặc cứu sống trong đêm.`);
    } else if (v.role.id === 'macarong') {
      notes.push(`Ma cà rồng ${v.name} miễn nhiễm vết cắn của Sói.`);
    } else if (v.role.id === 'kebinguyen') {
      v.role = { ...wolfTemplate, name: 'Ma sói (Kẻ bị nguyền)' };
      notes.push(`Kẻ bị nguyền rủa ${v.name} bị Sói cắn và hóa thành Ma sói.`);
    } else if (na.alphaConvert && next.alphaCurseLeft && idx === 0) {
      next.alphaCurseLeft = false;
      v.role = { ...wolfTemplate, name: 'Ma sói (Bị Sói Alpha hóa)' };
      notes.push(`${v.name} bị Sói Alpha biến thành Ma sói.`);
    } else if (v.role.id === 'nguoicungcoi') {
      if (!next.toughGuyDelayedIndices.includes(bIdx)) {
        next.toughGuyDelayedIndices.push(bIdx);
      }
      notes.push(`Người cứng cỏi ${v.name} bị cắn nhưng cầm cự đến đêm sau.`);
    } else if (v.role.id === 'gialang' && v.elderLives > 1) {
      v.elderLives -= 1;
      notes.push(`Già làng ${v.name} mất 1 mạng bảo hộ (còn 1 mạng).`);
    } else {
      dead.add(bIdx);
      wolfKilled = true;
      if (v.role.id === 'conbenh') {
        next.wolvesSickThisNight = true;
        notes.push(`Sói cắn trúng Người bệnh ${v.name} — đàn Sói mất lượt cắn đêm sau.`);
      }
    }
  });

  if (na.poisonedIdx !== null && next.players[na.poisonedIdx]?.alive) {
    next.witchPoisonLeft = false;
    dead.add(na.poisonedIdx);
    const poisoned = next.players[na.poisonedIdx];
    notes.push(`Phù thủy dùng bình độc loại bỏ ${poisoned.name}.`);
    if (poisoned.role.id === 'gialang') {
      next.villageLostPowers = true;
      notes.push('Phù thủy giết nhầm Già làng — Dân làng mất toàn bộ kỹ năng đặc biệt.');
    }
  }

  Object.entries(na.muteMap).forEach(([rid, mIdx]) => {
    if (mIdx === null || !next.players[mIdx]) return;
    if (rid === 'bagia') {
      next.players[mIdx].exiled = true;
      notes.push(`Phù thủy già đuổi ${next.players[mIdx].name} khỏi làng hôm nay (cấm nói và bỏ phiếu).`);
    } else {
      next.players[mIdx].muted = true;
      notes.push(`Người phù phép làm câm ${next.players[mIdx].name} hôm nay (cấm nói).`);
    }
  });

  Object.entries(na.charmMap).forEach(([rid, tIdx]) => {
    if (tIdx === null || !next.players[tIdx]) return;
    const tp = next.players[tIdx];
    tp.charmed = true;
    if (!tp.charmedBy.includes(rid)) tp.charmedBy.push(rid);
  });

  next.vampireVictimIdx = null;
  next.mummyLinkedIdx = null;

  Object.entries(na.killMap).forEach(([rid, tIdx]) => {
    if (tIdx === null) return;
    const rObj = getRoleById(rid, allRoles);
    const target = next.players[tIdx];
    if (!target) return;

    if (rid === 'mummy') {
      next.mummyLinkedIdx = tIdx;
      notes.push(`Xác ướp trói phiếu bầu của ${target.name} trong ngày hôm nay.`);
      return;
    }

    if (rid === 'frankenstein') {
      const frank = next.players.find((p) => p.alive && p.role.id === 'frankenstein');
      if (frank && !target.alive && target.role.id !== 'danlang') {
        frank.role = { ...target.role, name: `${target.role.name} (Frankenstein)` };
        notes.push(`Frankenstein ${frank.name} kế thừa sức mạnh của ${target.role.name}.`);
      }
      return;
    }

    if (rObj.act === 'target1') {
      notes.push(`${rObj.name} chọn mục tiêu ${target.name}.`);
      return;
    }

    if (rid === 'ongke' && wolfKilled) return;
    if (rid === 'nuthosan') next.huntressArrowLeft = false;

    const isProtected = tIdx === na.protectedIdx || tIdx === na.priestIdx;
    if (rid === 'macarong') {
      if (!isProtected && target.alive) {
        if (target.role.id === 'kebinguyen') {
          target.role = { ...vampTemplate, name: 'Ma cà rồng (Kẻ bị nguyền)' };
          notes.push(`Kẻ bị nguyền ${target.name} bị Ma cà rồng cắn và hóa thành Ma cà rồng.`);
        } else {
          next.vampireVictimIdx = tIdx;
          notes.push(`Ma cà rồng hút máu ${target.name} — nạn nhân sẽ gục chết vào lúc chạng vạng.`);
        }
      }
      return;
    }

    if (rid === 'nguoikhampha') {
      const revIdx = next.players.findIndex((p) => p.role.id === 'nguoikhampha' && p.alive);
      if (isRealWolf(target)) {
        if (!isProtected) dead.add(tIdx);
      } else if (revIdx >= 0) {
        dead.add(revIdx);
        notes.push(`Kẻ khám phá ${next.players[revIdx].name} soi nhầm người không phải Sói và thiệt mạng.`);
      }
      return;
    }

    if (rid === 'chupacabra') {
      const anyWolfAlive = next.players.some((p) => p.alive && isRealWolf(p));
      if ((isRealWolf(target) || !anyWolfAlive) && !isProtected) {
        dead.add(tIdx);
      }
      return;
    }

    if (!isProtected) {
      dead.add(tIdx);
      if (rid === 'nuthosan' && target.role.id === 'gialang') {
        next.villageLostPowers = true;
        notes.push('Nữ thợ săn bắn nhầm Già làng — Dân làng mất kỹ năng đặc biệt.');
      }
    }
  });

  applyChainDeaths(next, dead, notes);

  const deadIndices = Array.from(dead);
  const deadNames = deadIndices.map((i) => next.players[i]?.name).filter(Boolean);
  const publicMsg = deadNames.length
    ? `Trời sáng rồi! Đêm qua có ${deadNames.length} người thiệt mạng: ${deadNames.join(', ')}.`
    : 'Trời sáng rồi! Đêm qua bình yên, không có ai thiệt mạng.';

  next.logs.unshift({
    id: makeId('log'),
    timestamp: Date.now(),
    phase: 'day',
    day: next.day,
    title: `Kết quả Đêm ${next.day}`,
    detail: notes.length ? `${notes.join(' ')} — ${publicMsg}` : publicMsg,
    publicText: publicMsg,
  });

  next.timerRunning = false;
  next.timerRemain = next.timerTotal;
  next.timerEndsAt = null;

  const extraDouble = next.doubleHangingToday
    ? ' Kẻ phá rối đã ra tay: hôm nay cả làng có 2 lượt treo cổ.'
    : '';
  const extraWolv = preview.wolverineClosest
    ? ' Nhắc Quản trò: phát ra tiếng kim loại báo hiệu Wolverine!'
    : '';

  return {
    state: next,
    deadIndices,
    announcementTitle: `Sáng Ngày ${next.day}`,
    announcementBody: `${publicMsg}${extraDouble}${extraWolv}`,
    announcementSpeech: `${publicMsg}${extraDouble}`,
  };
}

export function resolveVampireDusk(state: GameState, notes: string[]): string | null {
  if (state.vampireVictimIdx === null || !state.players[state.vampireVictimIdx]?.alive) {
    state.vampireVictimIdx = null;
    return null;
  }
  const vIdx = state.vampireVictimIdx;
  state.vampireVictimIdx = null;
  const victimName = state.players[vIdx].name;
  const vNotes = [`Chạng vạng: ${victimName} gục chết do vết cắn Ma cà rồng.`];
  applyChainDeaths(state, new Set([vIdx]), vNotes);
  notes.push(...vNotes);
  return victimName;
}

export function executeHunterShotState(
  prevState: GameState,
  targetIdx: number | null,
): { state: GameState; notes: string[] } {
  const next = cloneGameState(prevState);
  next.pendingHunters.shift();
  const notes: string[] = [];

  if (targetIdx !== null && next.players[targetIdx]?.alive) {
    const target = next.players[targetIdx];
    notes.push(`Thợ săn nổ súng kéo theo ${target.name} (${target.role.name}).`);
    if (target.role.id === 'gialang') {
      next.villageLostPowers = true;
      notes.push('Thợ săn bắn nhầm Già làng — Dân làng mất toàn bộ kỹ năng đặc biệt.');
    }
    applyChainDeaths(next, new Set([targetIdx]), notes);
    next.logs.unshift({
      id: makeId('log'),
      timestamp: Date.now(),
      phase: next.phase,
      day: next.day,
      title: 'Thợ săn nổ súng',
      detail: notes.join(' '),
      publicText: `Thợ săn đã bắn kéo theo ${target.name}.`,
    });
  } else {
    notes.push('Thợ săn chọn bắn lên trời (không kéo theo ai).');
  }

  return { state: next, notes };
}

export function hangPlayerState(
  prevState: GameState,
  targetIdx: number,
  isMartyrSacrifice = false,
): {
  state: GameState;
  princeRevealed: boolean;
  tannerWon: boolean;
  vampireVictim: string | null;
  notes: string[];
} {
  const next = cloneGameState(prevState);
  const p = next.players[targetIdx];
  const notes: string[] = [];

  if (!p || !p.alive) {
    return { state: next, princeRevealed: false, tannerWon: false, vampireVictim: null, notes };
  }

  next.defenseState = createEmptyDefenseState();
  next.verdictVoteMap = {};

  if (p.role.id === 'hoangtu' && !isMartyrSacrifice) {
    next.hangingsLeftToday = 0;
    const vampV = resolveVampireDusk(next, notes);
    const msg = `${p.name} lật bài là Hoàng tử — miễn treo cổ và kết thúc phiên biểu quyết hôm nay.`;
    notes.unshift(msg);
    next.logs.unshift({
      id: makeId('log'),
      timestamp: Date.now(),
      phase: 'day',
      day: next.day,
      title: `Ngày ${next.day} — Hoàng tử lộ diện`,
      detail: notes.join(' '),
      publicText: msg + (vampV ? ` Chạng vạng: ${vampV} gục chết.` : ''),
    });
    return { state: next, princeRevealed: true, tannerWon: false, vampireVictim: vampV, notes };
  }

  next.hungSomeoneToday = true;
  next.hangingsLeftToday = Math.max(0, (next.hangingsLeftToday || 1) - 1);
  notes.push(
    isMartyrSacrifice
      ? `Thiếu nữ ${p.name} hy sinh chịu treo cổ thay thế.`
      : `Cả làng treo cổ ${p.name} (${p.role.name}).`,
  );

  if (p.role.id === 'gialang') {
    next.villageLostPowers = true;
    notes.push('Treo nhầm Già làng — Dân làng mất toàn bộ kỹ năng đặc biệt.');
  }

  applyChainDeaths(next, new Set([targetIdx]), notes);
  const vampV = resolveVampireDusk(next, notes);

  next.dayVoteMap = {};
  next.players.forEach((x) => {
    x.votes = 0;
    x.manualVotes = 0;
  });

  next.logs.unshift({
    id: makeId('log'),
    timestamp: Date.now(),
    phase: 'day',
    day: next.day,
    title: `Ngày ${next.day} — Kết quả treo cổ`,
    detail: notes.join(' '),
    publicText: notes[0] + (vampV ? ` Chạng vạng: ${vampV} thiệt mạng.` : ''),
  });

  if (p.role.id === 'thangngo') {
    next.phase = 'ended';
    next.winnerTitle = 'Chán đời chiến thắng';
    next.winnerSummary = `${p.name} đã thắng ngay lập tức nhờ bị dân làng treo cổ.`;
    return { state: next, princeRevealed: false, tannerWon: true, vampireVictim: vampV, notes };
  }

  return { state: next, princeRevealed: false, tannerWon: false, vampireVictim: vampV, notes };
}

export function sparePlayerState(
  prevState: GameState,
  targetIdx: number,
  killCnt: number,
  saveCnt: number,
): { state: GameState; vampireVictim: string | null } {
  const next = cloneGameState(prevState);
  const p = next.players[targetIdx];
  const notes: string[] = [];

  next.defenseState = createEmptyDefenseState();
  next.verdictVoteMap = {};
  next.dayVoteMap = {};
  next.players.forEach((x) => {
    x.votes = 0;
    x.manualVotes = 0;
  });

  const vampV = resolveVampireDusk(next, notes);
  const msg = `${p?.name || 'Người chơi'} được tha mạng (${saveCnt} Tha / ${killCnt} Treo).`;

  next.logs.unshift({
    id: makeId('log'),
    timestamp: Date.now(),
    phase: 'day',
    day: next.day,
    title: `Ngày ${next.day} — Tha mạng`,
    detail: [msg, ...notes].join(' '),
    publicText: msg + (vampV ? ` Chạng vạng: ${vampV} thiệt mạng.` : ''),
  });

  return { state: next, vampireVictim: vampV };
}

export function advanceToNextNightState(
  prevState: GameState,
  allRoles: RoleDef[] = BASE_ROLES,
): { state: GameState; bigfootConverted: string[] } {
  const next = cloneGameState(prevState);
  const notes: string[] = [];
  resolveVampireDusk(next, notes);

  const bigfootConverted: string[] = [];
  if (!next.hungSomeoneToday) {
    const wolfTemplate = getRoleById('soi', allRoles);
    next.players.forEach((p) => {
      if (p.alive && p.role.id === 'bigfoot' && p.role.team !== 'wolf') {
        p.role = { ...wolfTemplate, name: 'Chân to (Đã hóa Sói)', artKey: 'bigfoot' };
        bigfootConverted.push(p.name);
        next.logs.unshift({
          id: makeId('log'),
          timestamp: Date.now(),
          phase: 'day',
          day: next.day,
          title: 'Biến đổi phe',
          detail: `Do hôm nay không ai bị treo cổ, ${p.name} (Chân to) đã gia nhập phe Ma sói.`,
          publicText: '',
          isSecret: true,
        });
      }
    });
  }

  next.doubleHangingToday = false;
  next.phase = 'night';
  next.day += 1;
  next.currentStepIdx = 0;
  next.timerRunning = false;
  next.timerEndsAt = null;
  next.dayVoteMap = {};
  next.verdictVoteMap = {};
  next.defenseState = createEmptyDefenseState();
  next.players.forEach((p) => {
    p.muted = false;
    p.exiled = false;
    p.votes = 0;
    p.manualVotes = 0;
  });
  next.nightActions = createEmptyNightActions(next.nightActions.lovers);

  return { state: next, bigfootConverted };
}

export function checkWinCondition(state: GameState): WinCheckResult | null {
  if (state.phase === 'ended') return null;
  const alive = state.players.filter((p) => p.alive);

  if (alive.length === 0) {
    return {
      ended: true,
      title: 'Hòa cả làng',
      body: 'Toàn bộ người chơi đều đã thiệt mạng.',
      speech: 'Không còn ai sống sót, ván đấu hòa.',
      faction: 'draw',
    };
  }

  if (state.dealMode === 'physical' && !state.players.some((p) => isRealWolf(p) || p.role.team === 'third')) {
    return null;
  }

  if (alive.length === 2 && alive.every((p) => p.lover) && alive[0].role.team !== alive[1].role.team) {
    return {
      ended: true,
      title: 'Cặp đôi khác phe chiến thắng',
      body: `${alive[0].name} và ${alive[1].name} đã sống sót đến cuối cùng.`,
      speech: 'Cặp đôi khác phe đã chiến thắng.',
      faction: 'lovers',
    };
  }

  const dracula = alive.find((p) => p.role.id === 'dracula');
  if (dracula && alive.filter((p) => p !== dracula && p.charmedBy.includes('dracula')).length >= 3) {
    return {
      ended: true,
      title: 'Bá tước Dracula chiến thắng',
      body: `${dracula.name} đã thu phục đủ 3 người Vợ còn sống sót.`,
      speech: 'Bá tước Dracula chiến thắng.',
      faction: 'third',
    };
  }

  const charmer = alive.find((p) => ['kethoisao', 'zombie', 'theblob'].includes(p.role.id));
  if (charmer && alive.length > 1 && alive.filter((p) => p !== charmer).every((p) => p.charmedBy.includes(charmer.role.id))) {
    return {
      ended: true,
      title: `${charmer.role.name} chiến thắng`,
      body: `Toàn bộ người chơi còn sống đều thuộc quyền kiểm soát của ${charmer.name}.`,
      speech: `${charmer.role.name} đã chiến thắng.`,
      faction: 'third',
    };
  }

  const hoodlum = alive.find((p) => p.role.id === 'ducon');
  if (
    hoodlum &&
    state.hoodlumTargets.length === 2 &&
    state.hoodlumTargets.every((i) => !state.players[i]?.alive)
  ) {
    return {
      ended: true,
      title: 'Du côn chiến thắng',
      body: `Cả hai mục tiêu đều đã bị loại và ${hoodlum.name} vẫn còn sống.`,
      speech: 'Du côn đã chiến thắng.',
      faction: 'third',
    };
  }

  if (alive.length === 1 && ['soicodon', 'chupacabra'].includes(alive[0].role.id)) {
    return {
      ended: true,
      title: `${alive[0].role.name} chiến thắng`,
      body: `${alive[0].name} là người duy nhất sống sót cuối cùng.`,
      speech: `${alive[0].role.name} chiến thắng.`,
      faction: alive[0].role.team === 'wolf' ? 'wolf' : 'third',
    };
  }

  const wolves = alive.filter((p) => isRealWolf(p)).length;
  const wolfSide = alive.filter((p) => p.role.team === 'wolf').length;
  const vampires = alive.filter((p) => p.role.id === 'macarong').length;
  const activeThird = alive.some((p) => ['chupacabra', 'dracula', 'kethoisao', 'zombie', 'theblob'].includes(p.role.id));
  const others = alive.length - wolfSide - vampires;
  const onlyLoneWolfLeft = wolves === 1 && wolfSide === 1 && alive.find(isRealWolf)?.role.id === 'soicodon';
  const canClutchDay1v1 =
    state.phase === 'day' &&
    alive.length === 2 &&
    wolfSide === 1 &&
    !state.villageLostPowers &&
    alive.some((p) => p.role.team !== 'wolf' && (p.mayor || p.role.id === 'thosan'));

  if (wolves === 0 && vampires === 0 && !activeThird) {
    return {
      ended: true,
      title: 'Phe Dân làng chiến thắng',
      body: 'Toàn bộ thế lực hắc ám đã bị loại bỏ khỏi ngôi làng.',
      speech: 'Phe Dân làng đã chiến thắng.',
      faction: 'villager',
    };
  }

  if (wolves > 0 && vampires === 0 && wolfSide >= others && !onlyLoneWolfLeft && !canClutchDay1v1) {
    return {
      ended: true,
      title: 'Phe Ma sói chiến thắng',
      body: 'Đàn Ma sói đã áp đảo hoàn toàn số lượng dân làng còn sống.',
      speech: 'Phe Ma sói đã chiến thắng.',
      faction: 'wolf',
    };
  }

  if (vampires > 0 && wolves === 0 && vampires >= others) {
    return {
      ended: true,
      title: 'Phe Ma cà rồng chiến thắng',
      body: 'Phe Ma cà rồng đã chiếm trọn quyền kiểm soát ngôi làng.',
      speech: 'Phe Ma cà rồng đã chiến thắng.',
      faction: 'third',
    };
  }

  return null;
}

export function recalcDayVotes(state: GameState): GameState {
  const next = cloneGameState(state);
  next.players.forEach((p) => {
    p.votes = Math.max(0, p.manualVotes || 0);
  });

  const voteMap = { ...next.dayVoteMap };
  if (next.mummyLinkedIdx !== null) {
    const mummy = next.players.find((p) => p.alive && p.role.id === 'mummy');
    const slave = next.players[next.mummyLinkedIdx];
    if (mummy && slave && slave.alive) {
      const mKey = mummy.name.trim().toLowerCase();
      const sKey = slave.name.trim().toLowerCase();
      if (voteMap[mKey] !== undefined) voteMap[sKey] = voteMap[mKey];
    }
  }

  Object.entries(voteMap).forEach(([voterKey, targetIdx]) => {
    const voter = next.players.find((p) => p.name.trim().toLowerCase() === voterKey);
    const target = next.players[targetIdx];
    const brainEaten = voter?.charmedBy.includes('zombie');
    if (voter && voter.alive && !voter.exiled && !brainEaten && target && target.alive) {
      target.votes += voter.mayor && !next.villageLostPowers ? 2 : 1;
    }
  });

  return next;
}

export function recalcVerdictCounts(state: GameState): { killCnt: number; saveCnt: number } {
  let k = state.defenseState.manualKill || 0;
  let s = state.defenseState.manualSave || 0;

  const vMap = { ...state.verdictVoteMap };
  if (state.mummyLinkedIdx !== null) {
    const mummy = state.players.find((p) => p.alive && p.role.id === 'mummy');
    const slave = state.players[state.mummyLinkedIdx];
    if (mummy && slave && slave.alive) {
      const mKey = mummy.name.trim().toLowerCase();
      const sKey = slave.name.trim().toLowerCase();
      if (vMap[mKey]) vMap[sKey] = vMap[mKey];
    }
  }

  Object.entries(vMap).forEach(([voterKey, vType]) => {
    const voter = state.players.find((p) => p.name.trim().toLowerCase() === voterKey);
    const brainEaten = voter?.charmedBy.includes('zombie');
    if (voter && voter.alive && !voter.exiled && !brainEaten) {
      const w = voter.mayor && !state.villageLostPowers ? 2 : 1;
      if (vType === 'kill') k += w;
      else if (vType === 'save') s += w;
    }
  });

  return { killCnt: Math.max(0, k), saveCnt: Math.max(0, s) };
}

export function buildPublicSnapshot(state: GameState, roomCode: string): ClientGameSnapshot {
  const claimedRoleCounts: Record<string, number> = {};
  state.players.forEach((p) => {
    if (p.assigned && p.role.id) {
      claimedRoleCounts[p.role.id] = (claimedRoleCounts[p.role.id] || 0) + 1;
    }
  });

  const compactRoleCounts: Record<string, number> = {};
  Object.entries(state.roleCounts).forEach(([k, v]) => {
    if (v > 0) compactRoleCounts[k] = v;
  });

  return {
    roomCode,
    phase: state.phase,
    day: state.day,
    dealMode: state.dealMode,
    roleCounts: compactRoleCounts,
    claimedRoleCounts,
    doubleHangingToday: state.doubleHangingToday,
    hangingsLeftToday: state.hangingsLeftToday,
    timerTotal: state.timerTotal,
    timerRemain: state.timerRemain,
    timerRunning: state.timerRunning,
    timerEndsAt: state.timerEndsAt,
    defenseState: state.defenseState,
    dayVoteMap: state.dayVoteMap,
    verdictVoteMap: state.verdictVoteMap,
    logs: state.logs
      .filter((l) => !l.isSecret && Boolean(l.publicText))
      .slice(0, 25)
      .map((l) => ({
        id: l.id,
        day: l.day,
        phase: l.phase,
        publicText: l.publicText,
        timestamp: l.timestamp,
      })),
    players: state.players.map((p) => {
      const reveal = !p.alive || state.phase === 'ended';
      return {
        id: p.id,
        name: p.name,
        assigned: p.assigned,
        alive: p.alive,
        lover: reveal ? p.lover : false,
        charmed: reveal ? p.charmed : false,
        charmedBy: reveal ? p.charmedBy : p.charmedBy.includes('zombie') ? ['zombie'] : [],
        muted: p.muted,
        exiled: p.exiled,
        mayor: p.mayor,
        votes: p.votes,
        role: reveal
          ? { id: p.role.id, name: p.role.name, team: p.role.team, artKey: p.role.artKey, desc: p.role.desc }
          : { id: HIDDEN_ROLE.id, name: HIDDEN_ROLE.name, team: HIDDEN_ROLE.team, artKey: HIDDEN_ROLE.artKey, desc: HIDDEN_ROLE.desc },
      };
    }),
  };
}

export function buildPrivateCardForPlayer(state: GameState, playerName: string): ClientPrivateCard | null {
  const key = playerName.trim().toLowerCase();
  const me = state.players.find((p) => p.name.trim().toLowerCase() === key);
  if (!me) return null;

  const secretIntel: string[] = [];
  if (state.dealMode === 'auto' || me.assigned) {
    if (isRealWolf(me) || me.role.id === 'kephanboi') {
      const pack = state.players.filter((p) => p !== me && isRealWolf(p)).map((p) => p.name);
      secretIntel.push(`Đồng bọn Ma sói: ${pack.length ? pack.join(', ') : 'Chỉ có một mình bạn'}`);
    }
    if (me.role.id === 'hoitamdiem') {
      const twins = state.players.filter((p) => p !== me && p.role.id === 'hoitamdiem').map((p) => p.name);
      if (twins.length) secretIntel.push(`Sinh đôi cùng bạn: ${twins.join(', ')}`);
    }
    if (me.role.id === 'beholder') {
      const seers = state.players.filter((p) => p.role.id === 'tientri').map((p) => p.name);
      if (seers.length) secretIntel.push(`Tiên tri trong làng: ${seers.join(', ')}`);
    }
    if (me.lover) {
      const partner = state.players.find((p) => p !== me && p.lover);
      if (partner) secretIntel.push(`Người yêu ghép đôi: ${partner.name} (${partner.role.name})`);
    }
  }

  return {
    playerName: me.name,
    assigned: me.assigned,
    role: me.role,
    lover: me.lover,
    charmed: me.charmed,
    charmedBy: me.charmedBy,
    secretIntel,
  };
}
