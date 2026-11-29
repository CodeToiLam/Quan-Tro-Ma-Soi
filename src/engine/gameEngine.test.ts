import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConnectPacket,
  buildPublishPacket,
  buildSubscribePacket,
  decodeRemainingLength,
  encodeRemainingLength,
  parseMqttPackets,
} from '../hooks/mqttFallback';
import {
  advanceToNextNightState,
  appearsAsWolf,
  autoBalanceDeckCounts,
  buildPrivateCardForPlayer,
  buildPublicSnapshot,
  calculateDeckBalance,
  checkWinCondition,
  createInitialGameState,
  createPlayer,
  didPlayerWakeTonight,
  executeHunterShotState,
  getAliveCircleNeighbor,
  getCircularDistance,
  getMaxWolfBites,
  getMissingNightRoles,
  getNightPreview,
  hangPlayerState,
  recalcDayVotes,
  recalcVerdictCounts,
  resolveNightPhase,
  sparePlayerState,
  startGameState,
  validateGameStart,
} from './gameEngine';
import { BASE_ROLES, getRoleById } from './rolesData';
import { appendNotificationHistory, createNotificationRecord, formatClock } from './notifications';
import type { GameState } from './types';

function makeAssignedGame(roleIds: string[]): GameState {
  const s = createInitialGameState(BASE_ROLES);
  s.phase = 'night';
  s.day = 1;
  s.dealMode = 'auto';
  s.roleCounts = {};
  s.players = roleIds.map((rid, i) => {
    const r = getRoleById(rid);
    s.roleCounts[rid] = (s.roleCounts[rid] || 0) + 1;
    const p = createPlayer(`Player ${i + 1}`);
    p.role = { ...r };
    p.assigned = true;
    p.mayor = rid === 'thitruong';
    return p;
  });
  return s;
}

test('validateGameStart enforces minimum players and faction ratio', () => {
  assert.equal(validateGameStart({ soi: 1, danlang: 3 }).ok, false);
  assert.equal(validateGameStart({ danlang: 6 }).ok, false);
  assert.equal(validateGameStart({ soi: 3, danlang: 3 }).ok, false);
  assert.equal(validateGameStart({ soi: 2, tientri: 1, danlang: 4 }).ok, true);
});

test('autoBalanceDeckCounts produces valid deck matching player count', () => {
  for (const n of [5, 8, 12, 16]) {
    const counts = autoBalanceDeckCounts(n);
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    assert.equal(total, n);
    assert.equal(validateGameStart(counts).ok, true);
    assert.equal(typeof calculateDeckBalance(counts), 'number');
  }
});

test('Bodyguard protection and Witch heal/poison resolve accurately', () => {
  const s = makeAssignedGame(['soi', 'baove', 'phuthuy', 'danlang', 'danlang', 'danlang']);
  s.nightActions.bitten = [3];
  s.nightActions.protectedIdx = 3;
  s.nightActions.poisonedIdx = 4;

  const res = resolveNightPhase(s);
  assert.equal(res.state.players[3].alive, true, 'Protected villager survives wolf bite');
  assert.equal(res.state.players[4].alive, false, 'Poisoned villager dies');
  assert.equal(res.state.witchPoisonLeft, false, 'Witch poison consumed');
  assert.equal(res.state.lastProtectedIdx, 3, 'Bodyguard last protected tracked');
});

test('Leprechaun redirect does not mutate input state and redirects wolf bite cleanly', () => {
  const s = makeAssignedGame(['soi', 'leprechaun', 'danlang', 'danlang', 'danlang']);
  s.nightActions.bitten = [2];
  s.nightActions.redirectIdx = 3;

  const res = resolveNightPhase(s);
  assert.deepEqual(s.nightActions.bitten, [2], 'Original input state stays immutable');
  assert.equal(res.state.players[2].alive, true);
  assert.equal(res.state.players[3].alive, false);
});

test('Cursed turns into Werewolf when bitten (unshielded) and appears as Wolf to Seer', () => {
  const s = makeAssignedGame(['soi', 'kebinguyen', 'tientri', 'danlang', 'danlang']);
  s.nightActions.bitten = [1];

  const preview = getNightPreview(s);
  assert.equal(appearsAsWolf(s, 1, preview).isWolf, true, 'Seer sees converting Cursed as wolf');

  const res = resolveNightPhase(s);
  assert.equal(res.state.players[1].alive, true);
  assert.equal(res.state.players[1].role.team, 'wolf');
});

test('Tough Guy delays death by 1 night and dies at the end of the next night', () => {
  const s = makeAssignedGame(['soi', 'nguoicungcoi', 'danlang', 'danlang', 'danlang']);
  s.nightActions.bitten = [1];

  const day1 = resolveNightPhase(s);
  assert.equal(day1.state.players[1].alive, true, 'Tough Guy survives the night bitten');
  assert.deepEqual(day1.state.toughGuyDelayedIndices, [1]);

  const night2 = advanceToNextNightState(day1.state).state;
  const day2 = resolveNightPhase(night2);
  assert.equal(day2.state.players[1].alive, false, 'Tough Guy dies at end of next night');
});

test('Elder survives 1st wolf bite, dies on 2nd, and strips villager powers if hung or poisoned', () => {
  const s = makeAssignedGame(['soi', 'gialang', 'tientri', 'danlang', 'danlang']);
  s.nightActions.bitten = [1];
  const after1 = resolveNightPhase(s).state;
  assert.equal(after1.players[1].alive, true);
  assert.equal(after1.players[1].elderLives, 1);

  const afterHang = hangPlayerState(after1, 1).state;
  assert.equal(afterHang.players[1].alive, false);
  assert.equal(afterHang.villageLostPowers, true);
  assert.equal(didPlayerWakeTonight(afterHang, afterHang.players[2]), false, 'Seer loses powers after Elder hung');
});

test('Wolf Cub death grants 2 bites next night and Big Bad Wolf loses bonus after first wolf dies', () => {
  const s = makeAssignedGame(['soicon', 'soitrum', 'danlang', 'danlang', 'danlang', 'danlang']);
  assert.equal(getMaxWolfBites(s), 2, 'Big Bad Wolf grants 2 bites before any wolf dies');

  const day1 = resolveNightPhase(s).state;
  const afterHangCub = hangPlayerState(day1, 0).state;
  assert.equal(afterHangCub.anyWolfDiedYet, true);
  assert.equal(afterHangCub.wolfCubDiedLastPhase, true);

  const night2 = advanceToNextNightState(afterHangCub).state;
  assert.equal(getMaxWolfBites(night2), 2, 'Wolf Cub grants 2 bites while Big Bad Wolf bonus is lost');

  const day2 = resolveNightPhase(night2).state;
  assert.equal(day2.wolfCubDiedLastPhase, false, 'Wolf Cub bonus resets after being used');
  assert.equal(getMaxWolfBites(day2), 1, 'Back to 1 bite normally');
});

test('Chain deaths: Bomber + Lovers + Hunter queue + Doppelganger inheritance', () => {
  const s = makeAssignedGame(['soi', 'kedanhbom', 'thosan', 'nhanban', 'danlang', 'danlang']);
  // Lovers: Player 2 (Bomber, idx 1) & Player 5 (Villager, idx 4)
  s.nightActions.lovers = [1, 4];
  s.players[1].lover = true;
  s.players[4].lover = true;
  // Doppelganger (idx 3) chose Hunter (idx 2)
  s.idolMap.nhanban = 2;
  // Wolf bites Bomber (idx 1) -> Bomber kills neighbors idx 0 (Wolf) & idx 2 (Hunter) + Lover idx 4
  s.nightActions.bitten = [1];

  const res = resolveNightPhase(s);
  assert.equal(res.state.players[1].alive, false, 'Bomber dies');
  assert.equal(res.state.players[0].alive, false, 'Left neighbor dies to bomb');
  assert.equal(res.state.players[2].alive, false, 'Right neighbor (Hunter) dies to bomb');
  assert.equal(res.state.players[4].alive, false, 'Lover dies of heartbreak');
  assert.deepEqual(res.state.pendingHunters, [2], 'Hunter queued to shoot');
  assert.equal(res.state.players[3].role.id, 'thosan', 'Doppelganger inherits Hunter role');

  const afterShot = executeHunterShotState(res.state, 5).state;
  assert.equal(afterShot.players[5].alive, false, 'Hunter shot eliminates target');
  assert.equal(afterShot.pendingHunters.length, 0);
});

test('Prince immunity, Tanner instant win, Vampire dusk death, and Bigfoot conversion', () => {
  const s = makeAssignedGame(['soi', 'hoangtu', 'thangngo', 'macarong', 'bigfoot', 'danlang']);
  s.nightActions.killMap.macarong = 5;
  const day1 = resolveNightPhase(s).state;
  assert.equal(day1.players[5].alive, true, 'Vampire victim stays alive during day');
  assert.equal(day1.vampireVictimIdx, 5);

  // Hang Prince -> immune, dusk triggers vampire death
  const afterPrince = hangPlayerState(day1, 1);
  assert.equal(afterPrince.princeRevealed, true);
  assert.equal(afterPrince.state.players[1].alive, true);
  assert.equal(afterPrince.vampireVictim, 'Player 6');
  assert.equal(afterPrince.state.players[5].alive, false);

  // Next night with nobody hung -> Bigfoot converts to Wolf
  const night2 = advanceToNextNightState(afterPrince.state).state;
  assert.equal(night2.players[4].role.team, 'wolf', 'Bigfoot converts to wolf on no-hang day');

  // Hanging Tanner wins immediately
  const sTanner = makeAssignedGame(['soi', 'thangngo', 'danlang', 'danlang', 'danlang']);
  sTanner.phase = 'day';
  const afterTanner = hangPlayerState(sTanner, 1);
  assert.equal(afterTanner.tannerWon, true);
  assert.equal(afterTanner.state.phase, 'ended');
});

test('Circular neighbors, Wolverine distance, and Seer/Lycan/Wolf-Man alignment', () => {
  const s = makeAssignedGame(['chonwolverine', 'danlang', 'nguoilaisoi', 'wolfman', 'soi']);
  assert.equal(getAliveCircleNeighbor(s.players, 0, -1), 4);
  assert.equal(getAliveCircleNeighbor(s.players, 4, 1), 0);
  assert.equal(getCircularDistance(5, 0, 4), 1);

  s.nightActions.bitten = [1];
  const preview = getNightPreview(s);
  assert.equal(preview.wolverineClosest, true, 'Wolverine at idx 0 is distance 1 from victim idx 1');
  assert.equal(appearsAsWolf(s, 2, preview).isWolf, true, 'Lycan appears as wolf');
  assert.equal(appearsAsWolf(s, 3, preview).isWolf, false, 'Wolf-Man appears as villager');
});

test('Mayor x2 vote, Exiled/Zombie vote block, and Mummy vote linking', () => {
  const s = makeAssignedGame(['soi', 'thitruong', 'mummy', 'danlang', 'danlang']);
  s.phase = 'day';
  s.mummyLinkedIdx = 3; // Player 4 follows Mummy (Player 3)
  s.players[4].exiled = true;
  s.dayVoteMap = {
    'player 2': 0, // Mayor -> +2
    'player 3': 0, // Mummy -> +1, drags Player 4 -> +1
    'player 5': 0, // Exiled -> 0
  };
  const updated = recalcDayVotes(s);
  assert.equal(updated.players[0].votes, 4);

  updated.verdictVoteMap = {
    'player 2': 'kill', // +2
    'player 3': 'save', // +1 + slave +1 = +2
  };
  const verdict = recalcVerdictCounts(updated);
  assert.equal(verdict.killCnt, 2);
  assert.equal(verdict.saveCnt, 2);

  const spared = sparePlayerState(updated, 0, 2, 2);
  assert.equal(spared.state.players[0].alive, true);
});

test('Win conditions cover Villagers, Wolves, Lovers, Dracula, and Day 1v1 Mayor clutch', () => {
  // Villagers win
  const vWin = makeAssignedGame(['soi', 'danlang', 'danlang', 'danlang', 'danlang']);
  vWin.players[0].alive = false;
  assert.equal(checkWinCondition(vWin)?.faction, 'villager');

  // Day 1v1 Mayor vs Wolf should NOT end immediately
  const clutch = makeAssignedGame(['soi', 'thitruong', 'danlang', 'danlang', 'danlang']);
  clutch.phase = 'day';
  clutch.players[2].alive = false;
  clutch.players[3].alive = false;
  clutch.players[4].alive = false;
  assert.equal(checkWinCondition(clutch), null, 'Mayor can win 1v1 during day');

  // Cross-team Lovers win
  const lovers = makeAssignedGame(['soi', 'danlang', 'danlang', 'danlang', 'danlang']);
  lovers.players[0].lover = true;
  lovers.players[1].lover = true;
  lovers.players[2].alive = false;
  lovers.players[3].alive = false;
  lovers.players[4].alive = false;
  assert.equal(checkWinCondition(lovers)?.faction, 'lovers');

  // Dracula 3 brides win
  const drac = makeAssignedGame(['dracula', 'danlang', 'danlang', 'danlang', 'soi']);
  drac.players[1].charmedBy = ['dracula'];
  drac.players[2].charmedBy = ['dracula'];
  drac.players[3].charmedBy = ['dracula'];
  assert.equal(checkWinCondition(drac)?.faction, 'third');
});

test('Sanitized public snapshot hides alive roles while private card reveals secret intel', () => {
  const base = createInitialGameState(BASE_ROLES);
  base.players = ['An', 'Bình', 'Chi', 'Dũng', 'Em', 'Phong'].map((n) => createPlayer(n));
  base.roleCounts = { soi: 2, tientri: 1, baove: 1, danlang: 2 };
  const started = startGameState(base, 'auto', BASE_ROLES, () => 0.42).state;

  const snap = buildPublicSnapshot(started, '12345');
  assert.equal(snap.players.every((p) => p.role.id === 'hidden'), true, 'Alive players hidden in public snapshot');

  const wolfPlayer = started.players.find((p) => p.role.id === 'soi');
  assert.ok(wolfPlayer);
  const priv = buildPrivateCardForPlayer(started, wolfPlayer.name);
  assert.ok(priv);
  assert.equal(priv.role.id, 'soi');
  assert.equal(priv.secretIntel.some((s) => s.includes('Đồng bọn Ma sói')), true);

  const missing = getMissingNightRoles(started);
  assert.equal(missing.length >= 3, true, 'Missing night roles detected before selections');
});

test('Notification pipeline creates, deduplicates, and formats records cleanly', () => {
  const n1 = createNotificationRecord({ title: 'Trời sáng', message: 'Đêm qua bình yên', severity: 'success' });
  const n2 = createNotificationRecord({ title: 'Trời sáng', message: 'Đêm qua bình yên', severity: 'success' });
  const n3 = createNotificationRecord({ title: 'Hết giờ', message: 'Mời cả làng bỏ phiếu', severity: 'warning', source: 'broadcast', deliveredCount: 6 });

  let history = appendNotificationHistory([], n1);
  history = appendNotificationHistory(history, n2);
  assert.equal(history.length, 1, 'Duplicate notifications within 1.2s are deduplicated');

  history = appendNotificationHistory(history, n3);
  assert.equal(history.length, 2);
  assert.equal(history[0].deliveredCount, 6);
  assert.equal(formatClock(125), '02:05');
  assert.equal(formatClock(-5), '00:00');
});

test('MQTT 3.1.1 fallback encoder/decoder handles multi-byte JSON payloads and split frames', () => {
  const len = 320;
  const encodedLen = encodeRemainingLength(len);
  const decodedLen = decodeRemainingLength(new Uint8Array(encodedLen), 0);
  assert.ok(decodedLen);
  assert.equal(decodedLen.value, len);

  const connectPkt = buildConnectPacket('ms3_test_1');
  assert.equal(connectPkt[0], 0x10);
  const subPkt = buildSubscribePacket(7, ['masoi_v3/12345/pub']);
  assert.equal(subPkt[0], 0x82);

  const bigPayload = JSON.stringify({
    type: 'PUBLIC_SYNC',
    roomCode: '12345',
    note: 'Tiếng Việt đầy đủ dấu '.repeat(25),
  });
  const pubPkt = buildPublishPacket('masoi_v3/12345/pub', bigPayload);
  // Split packet in half to verify remainder buffering
  const splitAt = Math.floor(pubPkt.length / 2);
  const part1 = parseMqttPackets(pubPkt.subarray(0, splitAt));
  assert.equal(part1.packets.length, 0);
  assert.equal(part1.remainder.length, splitAt);

  const combined = new Uint8Array(part1.remainder.length + (pubPkt.length - splitAt));
  combined.set(part1.remainder, 0);
  combined.set(pubPkt.subarray(splitAt), part1.remainder.length);
  const part2 = parseMqttPackets(combined);
  assert.equal(part2.packets.length, 1);
  assert.equal(part2.packets[0].topic, 'masoi_v3/12345/pub');
  assert.equal(part2.packets[0].payload, bigPayload);
});

