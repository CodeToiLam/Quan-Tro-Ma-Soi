import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  advanceToNextNightState,
  autoBalanceDeckCounts,
  buildPrivateCardForPlayer,
  buildPublicSnapshot,
  checkWinCondition,
  createEmptyDefenseState,
  createInitialGameState,
  createPlayer,
  executeHunterShotState,
  getMissingNightRoles,
  getTotalDeckRoles,
  hangPlayerState,
  makeId,
  recalcDayVotes,
  recalcVerdictCounts,
  resolveNightPhase,
  sparePlayerState,
  startGameState,
} from './engine/gameEngine';
import {
  appendNotificationHistory,
  createNotificationRecord,
  dispatchBrowserNotification,
  playSoundCue,
  requestBrowserNotificationPermission,
  speakVietnamese,
  type SoundCue,
} from './engine/notifications';
import { BASE_ROLES, EVENTS_DB, getRoleById } from './engine/rolesData';
import type {
  AnnouncementItem,
  ClientGameSnapshot,
  ClientPrivateCard,
  ComboDef,
  DealMode,
  GameState,
  HostTab,
  NotificationRecord,
  NotificationSeverity,
  RoleDef,
} from './engine/types';
import { useRoomSocket, type IncomingClientAction } from './hooks/useRoomSocket';
import { TopNav } from './components/TopNav';
import { SetupView } from './components/SetupView';
import { NightWizardView } from './components/NightWizardView';
import { DayBoardView } from './components/DayBoardView';
import { LogView } from './components/LogView';
import { ClientCompanionView } from './components/ClientCompanionView';
import { NotificationCenterModal, ToastStack } from './components/NotificationCenter';
import {
  AnnouncementModal,
  ConfirmModal,
  CustomRoleModal,
  DefenseModal,
  EditPlayerModal,
  HunterModal,
  HybridClaimModal,
  PassPlayModal,
  RoomModal,
  SaveComboModal,
  ShuffleModal,
  WikiModal,
} from './components/Modals';

const STORAGE_GAME_KEY = 'ww_v3_active_game';
const STORAGE_PLAYERS_KEY = 'ww_v3_players';
const STORAGE_COMBOS_KEY = 'ww_v3_my_combos';
const STORAGE_CUSTOM_ROLES_KEY = 'ww_v3_custom_roles';
const STORAGE_THEME_KEY = 'ww_v3_theme';

interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}

function loadCustomRoles(): RoleDef[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_CUSTOM_ROLES_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function loadMyCombos(): ComboDef[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_COMBOS_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function loadInitialGame(allRoles: RoleDef[]): GameState {
  const base = createInitialGameState(allRoles);
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_GAME_KEY) || 'null');
    if (saved && typeof saved === 'object' && Array.isArray(saved.players)) {
      return {
        ...base,
        ...saved,
        timerRunning: false,
        timerEndsAt: null,
        roleCounts: { ...base.roleCounts, ...(saved.roleCounts || {}) },
        defenseState: saved.defenseState || createEmptyDefenseState(),
        toughGuyDelayedIndices: Array.isArray(saved.toughGuyDelayedIndices) ? saved.toughGuyDelayedIndices : [],
        pendingHunters: Array.isArray(saved.pendingHunters) ? saved.pendingHunters : [],
      };
    }
    const savedNames = JSON.parse(localStorage.getItem(STORAGE_PLAYERS_KEY) || '[]');
    if (Array.isArray(savedNames) && savedNames.length > 0) {
      base.players = savedNames.map((n: string) => createPlayer(String(n), allRoles));
    }
  } catch {
    // ignore corrupted storage
  }
  return base;
}

export default function App() {
  const [customRoles, setCustomRoles] = useState<RoleDef[]>(() => loadCustomRoles());
  const allRoles = useMemo(() => [...customRoles, ...BASE_ROLES], [customRoles]);

  const [state, setState] = useState<GameState>(() => loadInitialGame(allRoles));
  const [activeTab, setActiveTab] = useState<HostTab>(() =>
    state.phase === 'night' ? 'night' : state.phase === 'day' || state.phase === 'ended' ? 'board' : 'setup',
  );
  const [undoStack, setUndoStack] = useState<GameState[]>([]);
  const [myCombos, setMyCombos] = useState<ComboDef[]>(() => loadMyCombos());

  // Theme
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_THEME_KEY) !== 'light';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  // Notifications & Audio
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
  );
  const [toasts, setToasts] = useState<NotificationRecord[]>([]);
  const [notificationHistory, setNotificationHistory] = useState<NotificationRecord[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationModalOpen, setNotificationModalOpen] = useState(false);

  // Modals & Queues
  const [announcementQueue, setAnnouncementQueue] = useState<AnnouncementItem[]>([]);
  const [confirmReq, setConfirmReq] = useState<ConfirmRequest | null>(null);
  const [roomModalState, setRoomModalState] = useState<{ open: boolean; tab: 'host' | 'join' }>({
    open: false,
    tab: 'host',
  });
  const [wikiOpen, setWikiOpen] = useState(false);
  const [shuffleOpen, setShuffleOpen] = useState(false);
  const [passPlayOpen, setPassPlayOpen] = useState(false);
  const [hybridOpen, setHybridOpen] = useState(false);
  const [saveComboOpen, setSaveComboOpen] = useState(false);
  const [customRoleOpen, setCustomRoleOpen] = useState(false);
  const [editingPlayerIdx, setEditingPlayerIdx] = useState<number | null>(null);
  const [defenseRunning, setDefenseRunning] = useState(false);

  // Client companion state (only populated when joined as a player)
  const [myClientName, setMyClientName] = useState('');
  const [clientSnapshot, setClientSnapshot] = useState<ClientGameSnapshot | null>(null);
  const [clientPrivateCard, setClientPrivateCard] = useState<ClientPrivateCard | null>(null);
  const [clientBannerNotif, setClientBannerNotif] = useState<NotificationRecord | null>(null);

  // Track token <-> playerName authentication map on Host
  const authMapRef = useRef<Record<string, string>>({}); // playerKey -> token
  const tokenToNameRef = useRef<Record<string, string>>({}); // token -> playerName
  const stateRef = useRef(state);
  stateRef.current = state;

  const pushToast = useCallback(
    (
      title: string,
      message = '',
      severity: NotificationSeverity = 'info',
      options?: { source?: 'local' | 'broadcast' | 'system'; cue?: SoundCue; browserPush?: boolean; deliveredCount?: number },
    ): NotificationRecord => {
      const record = createNotificationRecord({
        title,
        message,
        severity,
        source: options?.source || 'local',
        deliveredCount: options?.deliveredCount,
      });

      setToasts((prev) => [record, ...prev].slice(0, 3));
      setNotificationHistory((prev) => appendNotificationHistory(prev, record));
      if (!notificationModalOpen) {
        setUnreadNotifications((c) => c + 1);
      }

      if (options?.cue) {
        playSoundCue(options.cue, soundEnabled);
      }
      if (options?.browserPush) {
        dispatchBrowserNotification(record.title, record.message);
      }

      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== record.id));
      }, 3600);

      return record;
    },
    [notificationModalOpen, soundEnabled],
  );

  const enqueueAnnouncement = useCallback(
    (title: string, body: string, speech?: string, tone: AnnouncementItem['tone'] = 'info') => {
      setAnnouncementQueue((prev) => [
        ...prev,
        { id: makeId('ann'), title, body, speech: speech || body, tone },
      ]);
    },
    [],
  );

  const pushUndoSnapshot = useCallback((snapshot: GameState) => {
    setUndoStack((prev) => [...prev.slice(-14), snapshot]);
  }, []);

  // Persist Host game state locally for zero-latency offline resilience
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_GAME_KEY, JSON.stringify(state));
      localStorage.setItem(STORAGE_PLAYERS_KEY, JSON.stringify(state.players.map((p) => p.name)));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  // Ref holder for socket actions so callbacks never go stale
  const socketActionsRef = useRef<{
    roomCode: string | null;
    replyToClient: (targetToken: string, payload: unknown, replyType?: string, playerName?: string) => void;
    sendPublicSnapshot: (snap: ClientGameSnapshot) => void;
    sendPrivateCards: (cards: Record<string, ClientPrivateCard>, force?: boolean) => void;
    sendTimerSync: (payload: { remain: number; total: number; running: boolean; endsAt: number | null }) => void;
    sendDefenseSync: (payload: { remain: number; duration: number; endsAt: number | null; killCnt: number; saveCnt: number }) => void;
    broadcastNotification: (n: NotificationRecord) => boolean;
  } | null>(null);

  const syncAllPrivateCards = useCallback((targetState: GameState, force = false) => {
    const cards: Record<string, ClientPrivateCard> = {};
    for (const [token, playerName] of Object.entries(tokenToNameRef.current)) {
      const card = buildPrivateCardForPlayer(targetState, playerName);
      if (card) cards[token] = card;
    }
    socketActionsRef.current?.sendPrivateCards(cards, force);
  }, []);

  // Handle incoming actions from connected player devices
  const handleIncomingClientAction = useCallback(
    ({ token, action }: IncomingClientAction) => {
      const cur = stateRef.current;

      if (action.type === 'JOIN_ROOM') {
        const desired = Array.from(String(action.desiredName || '').trim()).slice(0, 20).join('');
        const dKey = desired.toLowerCase();

        // Check if token already bound
        let existingName = tokenToNameRef.current[token];
        let targetIdx = existingName
          ? cur.players.findIndex((p) => p.name.trim().toLowerCase() === existingName.toLowerCase())
          : -1;

        if (targetIdx < 0 && desired) {
          // Check duplicate claimed by another device
          const claimedBy = authMapRef.current[dKey];
          if (claimedBy && claimedBy !== token) {
            socketActionsRef.current?.replyToClient(token, {
              type: 'JOIN_REJECTED',
              reason: `Tên "${desired}" đã có người sử dụng. Hãy thêm biệt danh khác.`,
            });
            return;
          }
          targetIdx = cur.players.findIndex((p) => p.name.trim().toLowerCase() === dKey);
        }

        let updatedState = cur;
        let finalName = desired;

        if (targetIdx < 0) {
          // Try claiming a generic seat
          const genericIdx = cur.players.findIndex(
            (p) => /^Ghế \d+$/i.test(p.name.trim()) && !authMapRef.current[p.name.trim().toLowerCase()],
          );
          if (genericIdx >= 0) {
            const players = cur.players.map((p, i) =>
              i === genericIdx ? { ...p, name: desired || p.name } : p,
            );
            updatedState = { ...cur, players };
            finalName = players[genericIdx].name;
            setState(updatedState);
          } else if (cur.phase !== 'setup') {
            socketActionsRef.current?.replyToClient(token, {
              type: 'JOIN_REJECTED',
              reason: 'Ván đấu đang diễn ra và không còn ghế trống. Hãy nhập đúng tên bạn trên bàn.',
            });
            return;
          } else {
            const newName = desired || `Ghế ${cur.players.length + 1}`;
            const nextPlayers = [...cur.players, createPlayer(newName, allRoles)];
            const nextCounts = { ...cur.roleCounts };
            const totalRoles = getTotalDeckRoles(nextCounts);
            if (nextPlayers.length > totalRoles) {
              nextCounts.danlang = (nextCounts.danlang || 0) + (nextPlayers.length - totalRoles);
            }
            updatedState = { ...cur, players: nextPlayers, roleCounts: nextCounts };
            finalName = newName;
            setState(updatedState);
          }
        } else {
          finalName = cur.players[targetIdx].name;
        }

        const key = finalName.trim().toLowerCase();
        authMapRef.current[key] = token;
        tokenToNameRef.current[token] = finalName;

        const activeRoomCode = socketActionsRef.current?.roomCode || null;
        socketActionsRef.current?.replyToClient(
          token,
          { type: 'JOIN_ACCEPTED', playerName: finalName, roomCode: activeRoomCode },
          'JOIN_ACCEPTED',
          finalName,
        );
        if (activeRoomCode) {
          socketActionsRef.current?.sendPublicSnapshot(buildPublicSnapshot(updatedState, activeRoomCode));
          syncAllPrivateCards(updatedState, true);
        }
        pushToast('Người chơi vào bàn', `${finalName} vừa kết nối vào phòng.`, 'info', {
          source: 'system',
        });
        return;
      }

      const boundName = tokenToNameRef.current[token];
      if (!boundName) return;
      const voterKey = boundName.trim().toLowerCase();

      const activeRoomCode = socketActionsRef.current?.roomCode || null;
      if (action.type === 'REQUEST_SYNC' && activeRoomCode) {
        socketActionsRef.current?.sendPublicSnapshot(buildPublicSnapshot(cur, activeRoomCode));
        syncAllPrivateCards(cur, true);
        return;
      }

      if (action.type === 'RENAME_PLAYER' && action.newName) {
        const clean = Array.from(action.newName.trim()).slice(0, 20).join('');
        const newKey = clean.toLowerCase();
        if (!clean) return;
        if (newKey !== voterKey && cur.players.some((p) => p.name.trim().toLowerCase() === newKey)) {
          socketActionsRef.current?.replyToClient(token, {
            type: 'ACTION_REJECTED',
            reason: `Tên "${clean}" đã được sử dụng.`,
          });
          return;
        }
        delete authMapRef.current[voterKey];
        authMapRef.current[newKey] = token;
        tokenToNameRef.current[token] = clean;

        setState((prev) => {
          const players = prev.players.map((p) =>
            p.name.trim().toLowerCase() === voterKey ? { ...p, name: clean } : p,
          );
          const dayVoteMap = { ...prev.dayVoteMap };
          if (voterKey in dayVoteMap) {
            dayVoteMap[newKey] = dayVoteMap[voterKey];
            delete dayVoteMap[voterKey];
          }
          const verdictVoteMap = { ...prev.verdictVoteMap };
          if (voterKey in verdictVoteMap) {
            verdictVoteMap[newKey] = verdictVoteMap[voterKey];
            delete verdictVoteMap[voterKey];
          }
          return recalcDayVotes({ ...prev, players, dayVoteMap, verdictVoteMap });
        });
        socketActionsRef.current?.replyToClient(
          token,
          { type: 'JOIN_ACCEPTED', playerName: clean, roomCode: activeRoomCode },
          'JOIN_ACCEPTED',
          clean,
        );
        return;
      }

      if (action.type === 'CLAIM_HYBRID_ROLE' && action.roleId && cur.dealMode === 'physical') {
        const pIdx = cur.players.findIndex((p) => p.name.trim().toLowerCase() === voterKey);
        const roleObj = allRoles.find((r) => r.id === action.roleId);
        if (pIdx < 0 || !roleObj) return;
        const maxCnt = cur.roleCounts[action.roleId] || 1;
        const holders = cur.players.filter((p, idx) => idx !== pIdx && p.assigned && p.role.id === action.roleId);
        if (action.roleId !== 'danlang' && holders.length >= maxCnt) {
          socketActionsRef.current?.replyToClient(token, {
            type: 'ACTION_REJECTED',
            reason: `Vai ${roleObj.name} đã đủ người khai báo (${maxCnt}/${maxCnt}).`,
          });
          return;
        }
        setState((prev) => {
          const players = prev.players.map((p, idx) =>
            idx === pIdx
              ? { ...p, role: { ...roleObj }, assigned: true, mayor: roleObj.id === 'thitruong' }
              : p,
          );
          const next = { ...prev, players };
          syncAllPrivateCards(next, true);
          return next;
        });
        return;
      }

      if (action.type === 'CLIENT_VOTE' && typeof action.targetIdx === 'number' && cur.phase === 'day') {
        const voter = cur.players.find((p) => p.name.trim().toLowerCase() === voterKey);
        if (!voter || !voter.alive || voter.exiled || voter.charmedBy.includes('zombie')) return;
        if (!cur.players[action.targetIdx]?.alive) return;

        setState((prev) => {
          const dayVoteMap = { ...prev.dayVoteMap };
          if (dayVoteMap[voterKey] === action.targetIdx) delete dayVoteMap[voterKey];
          else dayVoteMap[voterKey] = action.targetIdx!;
          return recalcDayVotes({ ...prev, dayVoteMap });
        });
        return;
      }

      if (action.type === 'CLIENT_VERDICT' && action.verdictType && cur.defenseState.active) {
        const voterIdx = cur.players.findIndex((p) => p.name.trim().toLowerCase() === voterKey);
        const voter = cur.players[voterIdx];
        if (!voter || !voter.alive || voter.exiled || voter.charmedBy.includes('zombie')) return;
        if (voterIdx === cur.defenseState.targetIdx) return;

        if (voter.role.id === 'danngoc' && action.verdictType === 'save') {
          socketActionsRef.current?.replyToClient(token, {
            type: 'ACTION_REJECTED',
            reason: 'Thằng ngốc bắt buộc phải bỏ phiếu Treo cổ.',
          });
          return;
        }
        if (voter.role.id === 'yeuhoabinh' && action.verdictType === 'kill') {
          socketActionsRef.current?.replyToClient(token, {
            type: 'ACTION_REJECTED',
            reason: 'Người yêu hòa bình bắt buộc phải bỏ phiếu Tha mạng.',
          });
          return;
        }

        setState((prev) => {
          const verdictVoteMap = { ...prev.verdictVoteMap };
          if (verdictVoteMap[voterKey] === action.verdictType) delete verdictVoteMap[voterKey];
          else verdictVoteMap[voterKey] = action.verdictType!;
          const next = { ...prev, verdictVoteMap };
          const { killCnt, saveCnt } = recalcVerdictCounts(next);
          next.defenseState = { ...next.defenseState, killCnt, saveCnt };
          return next;
        });
      }
    },
    [allRoles, pushToast, syncAllPrivateCards],
  );

  const socket = useRoomSocket({
    onClientAction: handleIncomingClientAction,
    onNotificationAck: (notificationId, deliveredCount) => {
      setNotificationHistory((prev) =>
        prev.map((item) => (item.id === notificationId ? { ...item, deliveredCount } : item)),
      );
      setToasts((prev) =>
        prev.map((item) => (item.id === notificationId ? { ...item, deliveredCount } : item)),
      );
    },
    onClientJoinAccepted: (playerName, roomCode) => {
      setMyClientName(playerName);
      setRoomModalState({ open: false, tab: 'join' });
      try {
        sessionStorage.setItem('ww_v3_client_room', roomCode);
      } catch {
        // ignore
      }
      pushToast('Đã vào bàn chơi', `Bạn đang ngồi ghế ${playerName} tại phòng #${roomCode}.`, 'success', {
        cue: 'alert',
      });
    },
    onClientJoinRejected: (reason) => {
      pushToast('Không thể vào phòng', reason, 'danger', { cue: 'alert' });
    },
    onClientPublicSync: (snap) => {
      setClientSnapshot(snap);
    },
    onClientPrivateSync: (card) => {
      setClientPrivateCard(card);
    },
    onClientTimerSync: (payload) => {
      setClientSnapshot((prev) =>
        prev
          ? {
              ...prev,
              timerRemain: payload.remain,
              timerTotal: payload.total,
              timerRunning: payload.running,
              timerEndsAt: payload.endsAt,
            }
          : prev,
      );
    },
    onClientDefenseSync: (payload) => {
      setClientSnapshot((prev) =>
        prev
          ? {
              ...prev,
              defenseState: {
                ...prev.defenseState,
                remain: payload.remain,
                duration: payload.duration,
                endsAt: payload.endsAt,
                killCnt: payload.killCnt,
                saveCnt: payload.saveCnt,
              },
            }
          : prev,
      );
    },
    onClientNotification: (notif) => {
      setClientBannerNotif(notif);
      playSoundCue('alert', soundEnabled);
      dispatchBrowserNotification(notif.title, notif.message);
    },
    onClientActionRejected: (reason) => {
      pushToast('Hành động bị từ chối', reason, 'warning');
    },
    onRoomClosed: () => {
      setClientSnapshot(null);
      setClientPrivateCard(null);
      setMyClientName('');
      pushToast('Phòng đã đóng', 'Quản trò đã đóng phòng kết nối.', 'warning');
    },
  });

  socketActionsRef.current = {
    roomCode: socket.roomCode,
    replyToClient: socket.replyToClient,
    sendPublicSnapshot: socket.sendPublicSnapshot,
    sendPrivateCards: socket.sendPrivateCards,
    sendTimerSync: socket.sendTimerSync,
    sendDefenseSync: socket.sendDefenseSync,
    broadcastNotification: socket.broadcastNotification,
  };

  // Handle ?room=XXXXX or ?autostart=1 on load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room')?.trim().toUpperCase();
    if (urlRoom) {
      setRoomModalState({ open: true, tab: 'join' });
    } else if (params.get('autostart') === '1' && stateRef.current.phase === 'setup') {
      const sampleNames = ['Minh', 'Lan', 'Hùng', 'Trang', 'Khánh', 'Vy', 'Đức', 'Ngọc'];
      const seeded = {
        ...stateRef.current,
        players: sampleNames.map((n) => createPlayer(n, allRoles)),
        roleCounts: autoBalanceDeckCounts(8, allRoles),
      };
      const started = startGameState(seeded, 'auto', allRoles);
      if (!started.error) {
        setState(started.state);
        setActiveTab('night');
      }
    }
  }, [allRoles]);

  // Debounced broadcast of public snapshot to connected companion devices (zero overhead when offline)
  useEffect(() => {
    if (socket.mode !== 'host' || !socket.roomCode || !socket.connected) return;
    const t = window.setTimeout(() => {
      socket.sendPublicSnapshot(buildPublicSnapshot(state, socket.roomCode!));
      syncAllPrivateCards(state, false);
    }, 120);
    return () => window.clearTimeout(t);
  }, [state, socket.mode, socket.roomCode, socket.connected, socket.sendPublicSnapshot, syncAllPrivateCards]);

  // Day discussion countdown timer
  useEffect(() => {
    if (!state.timerRunning || !state.timerEndsAt) return;
    let warned30 = state.timerRemain <= 30;
    const iv = window.setInterval(() => {
      const remain = Math.max(0, Math.ceil((state.timerEndsAt! - Date.now()) / 1000));
      setState((prev) => {
        if (!prev.timerRunning) return prev;
        if (remain <= 0) {
          return { ...prev, timerRemain: 0, timerRunning: false, timerEndsAt: null };
        }
        return prev.timerRemain === remain ? prev : { ...prev, timerRemain: remain };
      });
      if (remain === 30 && !warned30) {
        warned30 = true;
        pushToast('Còn 30 giây thảo luận', 'Hãy chốt nghi phạm để đưa lên biện hộ.', 'warning', {
          cue: 'timer_warn',
        });
        speakVietnamese('Còn 30 giây thảo luận.');
      }
      if (remain <= 0) {
        window.clearInterval(iv);
        pushToast('Hết giờ thảo luận', 'Mời cả làng chuyển sang biểu quyết.', 'danger', {
          cue: 'timer_end',
          browserPush: true,
        });
        speakVietnamese('Đã hết thời gian thảo luận. Mời cả làng biểu quyết.');
        if (socket.mode === 'host' && socket.roomCode) {
          socket.sendTimerSync({ remain: 0, total: stateRef.current.timerTotal, running: false, endsAt: null });
        }
      }
    }, 450);
    return () => window.clearInterval(iv);
  }, [state.timerRunning, state.timerEndsAt, pushToast, socket.mode, socket.roomCode, socket.sendTimerSync]);

  // Client companion smooth local timer tick
  useEffect(() => {
    if (socket.mode !== 'client' || !clientSnapshot?.timerRunning || !clientSnapshot.timerEndsAt) return;
    const iv = window.setInterval(() => {
      setClientSnapshot((prev) => {
        if (!prev || !prev.timerRunning || !prev.timerEndsAt) return prev;
        const remain = Math.max(0, Math.ceil((prev.timerEndsAt - Date.now()) / 1000));
        return { ...prev, timerRemain: remain, timerRunning: remain > 0 };
      });
    }, 500);
    return () => window.clearInterval(iv);
  }, [socket.mode, clientSnapshot?.timerRunning, clientSnapshot?.timerEndsAt]);

  // Defense 30s/60s countdown timer
  useEffect(() => {
    if (!defenseRunning || !state.defenseState.active) return;
    const iv = window.setInterval(() => {
      setState((prev) => {
        if (!prev.defenseState.active) return prev;
        const nextRemain = Math.max(0, prev.defenseState.remain - 1);
        const endsAt = nextRemain > 0 ? Date.now() + nextRemain * 1000 : null;
        if (socket.mode === 'host' && socket.roomCode) {
          socket.sendDefenseSync({
            remain: nextRemain,
            duration: prev.defenseState.duration,
            endsAt,
            killCnt: prev.defenseState.killCnt,
            saveCnt: prev.defenseState.saveCnt,
          });
        }
        if (nextRemain <= 0) {
          setDefenseRunning(false);
          playSoundCue('timer_end', soundEnabled);
          speakVietnamese('Hết thời gian biện hộ! Mời cả làng biểu quyết sinh tử.');
        }
        return {
          ...prev,
          defenseState: { ...prev.defenseState, remain: nextRemain, endsAt },
        };
      });
    }, 1000);
    return () => window.clearInterval(iv);
  }, [defenseRunning, state.defenseState.active, soundEnabled, socket.mode, socket.roomCode, socket.sendDefenseSync]);

  // Helper to check win condition and finalize if ended
  const evaluateWinCondition = useCallback(
    (candidateState: GameState): GameState => {
      if (candidateState.pendingHunters.length > 0) return candidateState;
      const win = checkWinCondition(candidateState);
      if (!win) return candidateState;

      const endedState: GameState = {
        ...candidateState,
        phase: 'ended',
        timerRunning: false,
        timerEndsAt: null,
        winnerTitle: win.title,
        winnerSummary: win.body,
      };
      enqueueAnnouncement(win.title, win.body, win.speech, 'success');
      const rec = pushToast(win.title, win.body, 'success', {
        source: socket.roomCode ? 'broadcast' : 'local',
        cue: 'victory',
        browserPush: true,
      });
      if (socket.mode === 'host' && socket.roomCode) {
        socket.broadcastNotification(rec);
      }
      return endedState;
    },
    [enqueueAnnouncement, pushToast, socket],
  );

  // Send custom or preset notification from NotificationCenter
  const handleSendNotification = useCallback(
    (payload: { title: string; message: string; severity: NotificationSeverity; broadcast: boolean; speak: boolean }) => {
      const rec = pushToast(payload.title, payload.message, payload.severity, {
        source: payload.broadcast && socket.roomCode ? 'broadcast' : 'local',
        cue: payload.severity === 'danger' ? 'timer_warn' : 'alert',
        browserPush: true,
      });
      if (payload.speak) {
        speakVietnamese(`${payload.title}. ${payload.message}`);
      }
      if (payload.broadcast && socket.mode === 'host' && socket.roomCode) {
        socket.broadcastNotification(rec);
      }
    },
    [pushToast, socket],
  );

  const handleRunNotificationSelfTest = useCallback(() => {
    const channels: string[] = ['Toast giao diện'];
    const audioOk = playSoundCue('dawn', soundEnabled);
    if (audioOk) channels.push('Âm thanh Web Audio');
    const pushOk = dispatchBrowserNotification('Kiểm thử thông báo — Ma Sói', 'Hệ thống thông báo hoạt động ổn định.');
    if (pushOk) channels.push('Thông báo đẩy trình duyệt');

    const rec = pushToast(
      'Kiểm thử thông báo thành công',
      `Kênh hoạt động: ${channels.join(', ')}${socket.roomCode ? ` · Đang đẩy tới ${socket.onlineClients.length} máy` : ''}.`,
      'success',
      { source: socket.roomCode ? 'broadcast' : 'system' },
    );

    if (socket.mode === 'host' && socket.roomCode) {
      socket.broadcastNotification(rec);
    }
  }, [pushToast, soundEnabled, socket]);

  /* ================== SETUP HANDLERS ================== */
  const handleAddPlayers = (raw: string) => {
    const names = raw
      .split(',')
      .map((s) => Array.from(s.trim()).slice(0, 25).join(''))
      .filter(Boolean);
    if (!names.length) return;
    setState((prev) => {
      const existingLower = new Set(prev.players.map((p) => p.name.trim().toLowerCase()));
      const additions = names
        .filter((n) => !existingLower.has(n.toLowerCase()))
        .slice(0, Math.max(0, 68 - prev.players.length))
        .map((n) => createPlayer(n, allRoles));
      if (!additions.length) return prev;
      const players = [...prev.players, ...additions];
      const roleCounts = { ...prev.roleCounts };
      const totalRoles = getTotalDeckRoles(roleCounts);
      if (players.length > totalRoles) {
        roleCounts.danlang = (roleCounts.danlang || 0) + (players.length - totalRoles);
      }
      return { ...prev, players, roleCounts };
    });
  };

  const handleMovePlayer = (idx: number, delta: -1 | 1) => {
    setState((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.players.length) return prev;
      const players = [...prev.players];
      [players[idx], players[target]] = [players[target], players[idx]];
      return { ...prev, players };
    });
  };

  const handleRemovePlayer = (idx: number) => {
    setState((prev) => {
      const removed = prev.players[idx];
      if (removed) {
        const key = removed.name.trim().toLowerCase();
        const tk = authMapRef.current[key];
        if (tk) delete tokenToNameRef.current[tk];
        delete authMapRef.current[key];
      }
      return { ...prev, players: prev.players.filter((_, i) => i !== idx) };
    });
  };

  const handleRenamePlayer = (idx: number, newName: string) => {
    const clean = Array.from(newName.trim()).slice(0, 25).join('');
    if (!clean) return;
    setState((prev) => {
      const old = prev.players[idx];
      if (!old) return prev;
      const oldKey = old.name.trim().toLowerCase();
      const newKey = clean.toLowerCase();
      if (newKey !== oldKey && prev.players.some((p, i) => i !== idx && p.name.trim().toLowerCase() === newKey)) {
        pushToast('Trùng tên người chơi', `Tên "${clean}" đã tồn tại trong danh sách.`, 'warning');
        return prev;
      }
      const tk = authMapRef.current[oldKey];
      if (tk) {
        delete authMapRef.current[oldKey];
        authMapRef.current[newKey] = tk;
        tokenToNameRef.current[tk] = clean;
      }
      const players = prev.players.map((p, i) => (i === idx ? { ...p, name: clean } : p));
      return { ...prev, players };
    });
  };

  const handleFitRolesToPlayers = () => {
    setState((prev) => {
      const pCnt = prev.players.length;
      if (pCnt < 5) return { ...prev, roleCounts: autoBalanceDeckCounts(Math.max(5, pCnt || 8), allRoles) };
      const total = getTotalDeckRoles(prev.roleCounts);
      const diff = pCnt - total;
      const nextCounts = { ...prev.roleCounts };
      if (diff > 0) {
        nextCounts.danlang = (nextCounts.danlang || 0) + diff;
      } else if (diff < 0) {
        if ((nextCounts.danlang || 0) >= Math.abs(diff)) {
          nextCounts.danlang = (nextCounts.danlang || 0) + diff;
        } else {
          return { ...prev, roleCounts: autoBalanceDeckCounts(pCnt, allRoles) };
        }
      }
      return { ...prev, roleCounts: nextCounts };
    });
  };

  const executeStartGame = (dealModeOverride?: DealMode) => {
    const modeToUse = dealModeOverride || state.dealMode;
    const res = startGameState(state, modeToUse, allRoles);
    if (res.error) {
      pushToast('Không thể bắt đầu ván đấu', res.error, 'danger', { cue: 'alert' });
      return;
    }
    pushUndoSnapshot(state);
    setState(res.state);
    setActiveTab('night');
    playSoundCue('night', soundEnabled);
    if (modeToUse === 'auto') {
      setShuffleOpen(true);
    } else {
      setHybridOpen(true);
    }
    const rec = pushToast(
      'Bắt đầu ván đấu mới',
      `${res.state.players.length} người chơi · Đêm 1 bắt đầu.`,
      'success',
      { source: socket.roomCode ? 'broadcast' : 'local' },
    );
    if (socket.mode === 'host' && socket.roomCode) {
      socket.broadcastNotification(rec);
      syncAllPrivateCards(res.state, true);
    }
  };

  const handleStartGame = () => {
    if (state.phase === 'night' || state.phase === 'day') {
      setConfirmReq({
        title: 'Bắt đầu ván đấu mới?',
        message: 'Ván hiện tại đang diễn ra. Bắt đầu ván mới sẽ thay thế tiến trình hiện tại (vẫn có thể Hoàn tác).',
        confirmLabel: 'Bắt đầu ván mới',
        danger: true,
        onConfirm: () => {
          setConfirmReq(null);
          executeStartGame();
        },
      });
      return;
    }
    executeStartGame();
  };

  /* ================== NIGHT HANDLERS ================== */
  const handleAssignHybridRole = (playerIdx: number, roleId: string) => {
    const rObj = getRoleById(roleId, allRoles);
    const maxCnt = state.roleCounts[roleId] || 1;
    setState((prev) => {
      const players = prev.players.map((p) => ({ ...p }));
      const target = players[playerIdx];
      if (!target) return prev;
      if (target.role.id === roleId && target.assigned) {
        target.role = { ...getRoleById('danlang', allRoles) };
        target.assigned = false;
        target.mayor = false;
      } else {
        const currentHolders = players.filter((p, idx) => idx !== playerIdx && p.assigned && p.role.id === roleId);
        if (roleId !== 'danlang' && currentHolders.length >= maxCnt) {
          currentHolders[0].role = { ...getRoleById('danlang', allRoles) };
          currentHolders[0].assigned = false;
          currentHolders[0].mayor = false;
        }
        target.role = { ...rObj };
        target.assigned = true;
        target.mayor = roleId === 'thitruong';
      }
      return { ...prev, players };
    });
  };

  const executeResolveNight = () => {
    pushUndoSnapshot(state);
    const res = resolveNightPhase(state, allRoles);
    const evaluated = evaluateWinCondition(res.state);
    setState(evaluated);
    setActiveTab('board');
    enqueueAnnouncement(res.announcementTitle, res.announcementBody, res.announcementSpeech, 'info');
    const rec = pushToast(res.announcementTitle, res.announcementSpeech, 'info', {
      source: socket.roomCode ? 'broadcast' : 'local',
      cue: 'dawn',
      browserPush: true,
    });
    if (socket.mode === 'host' && socket.roomCode) {
      socket.broadcastNotification(rec);
    }
  };

  const handleResolveNight = () => {
    if (state.phase !== 'night') {
      setActiveTab('board');
      return;
    }
    const missing = getMissingNightRoles(state, allRoles);
    if (missing.length > 0) {
      setConfirmReq({
        title: `Còn ${missing.length} hành động chưa chọn`,
        message: `${missing.map((m) => `• ${m.reason}`).join('\n')}\n\nBạn vẫn muốn chuyển sang Trời sáng ngay?`,
        confirmLabel: 'Vẫn chuyển sang Trời sáng',
        onConfirm: () => {
          setConfirmReq(null);
          executeResolveNight();
        },
      });
      return;
    }
    executeResolveNight();
  };

  /* ================== DAY & DEFENSE HANDLERS ================== */
  const handleToggleTimer = () => {
    setState((prev) => {
      if (prev.timerRunning) {
        const next = { ...prev, timerRunning: false, timerEndsAt: null };
        socket.sendTimerSync({ remain: next.timerRemain, total: next.timerTotal, running: false, endsAt: null });
        return next;
      }
      const remain = prev.timerRemain <= 0 ? prev.timerTotal : prev.timerRemain;
      const endsAt = Date.now() + remain * 1000;
      socket.sendTimerSync({ remain, total: prev.timerTotal, running: true, endsAt });
      return { ...prev, timerRemain: remain, timerRunning: true, timerEndsAt: endsAt };
    });
  };

  const handleAdjustTimer = (delta: number) => {
    setState((prev) => {
      const remain = Math.max(0, prev.timerRemain + delta);
      const total = Math.max(prev.timerTotal, remain);
      const endsAt = prev.timerRunning ? Date.now() + remain * 1000 : null;
      socket.sendTimerSync({ remain, total, running: prev.timerRunning, endsAt });
      return { ...prev, timerRemain: remain, timerTotal: total, timerEndsAt: endsAt };
    });
  };

  const handleSetCustomTimer = (sec: number) => {
    const safe = Math.max(10, Math.min(900, Math.round(sec)));
    setState((prev) => {
      socket.sendTimerSync({ remain: safe, total: safe, running: false, endsAt: null });
      return { ...prev, timerTotal: safe, timerRemain: safe, timerRunning: false, timerEndsAt: null };
    });
  };

  const handleOpenDefense = (playerIdx: number) => {
    if (state.phase === 'ended') return;
    const p = state.players[playerIdx];
    if (!p || !p.alive) return;
    const sec = p.role.id === 'kecuopthoigian' ? 60 : 30;
    const endsAt = Date.now() + sec * 1000;
    setState((prev) => ({
      ...prev,
      verdictVoteMap: {},
      defenseState: {
        active: true,
        targetIdx: playerIdx,
        remain: sec,
        duration: sec,
        endsAt,
        killCnt: 0,
        saveCnt: 0,
        manualKill: 0,
        manualSave: 0,
      },
    }));
    setDefenseRunning(true);
    speakVietnamese(`Mời ${p.name} có ${sec} giây biện hộ.`);
    if (socket.mode === 'host' && socket.roomCode) {
      socket.sendDefenseSync({ remain: sec, duration: sec, endsAt, killCnt: 0, saveCnt: 0 });
      const rec = pushToast('Phiên biện hộ bắt đầu', `${p.name} có ${sec} giây bào chữa.`, 'warning', {
        source: 'broadcast',
      });
      socket.broadcastNotification(rec);
    }
  };

  const handleResolveDayVotes = () => {
    const aliveVoted = state.players
      .map((p, idx) => ({ p, idx }))
      .filter((x) => x.p.alive && x.p.votes > 0);
    if (aliveVoted.length === 0) {
      pushToast('Chưa có phiếu nghi ngờ', 'Hãy cộng phiếu (+) cạnh người chơi bị nghi ngờ trước.', 'warning');
      return;
    }
    const maxV = Math.max(...aliveVoted.map((x) => x.p.votes));
    const top = aliveVoted.filter((x) => x.p.votes === maxV);
    if (top.length > 1) {
      enqueueAnnouncement(
        'Hòa phiếu nghi ngờ',
        `Có ${top.length} người cùng nhận ${maxV} phiếu (${top.map((x) => x.p.name).join(', ')}). Hãy bấm Biện hộ trực tiếp trên thẻ từng người.`,
      );
      return;
    }
    if (maxV < 2) {
      setConfirmReq({
        title: 'Chưa đủ 2 phiếu nghi ngờ',
        message: `Theo luật chuẩn cần tối thiểu 2 phiếu để đưa lên giàn biện hộ. Vẫn đưa ${top[0].p.name} lên biện hộ?`,
        confirmLabel: 'Vẫn biện hộ',
        onConfirm: () => {
          setConfirmReq(null);
          handleOpenDefense(top[0].idx);
        },
      });
      return;
    }
    handleOpenDefense(top[0].idx);
  };

  const executeHangPlayer = (targetIdx: number, isMartyr = false) => {
    pushUndoSnapshot(state);
    setDefenseRunning(false);
    const res = hangPlayerState(state, targetIdx, isMartyr);
    const evaluated = res.tannerWon ? res.state : evaluateWinCondition(res.state);
    setState(evaluated);

    if (res.princeRevealed) {
      enqueueAnnouncement(
        'Hoàng tử lộ diện',
        `${state.players[targetIdx].name} lật bài là Hoàng tử và miễn treo cổ hôm nay.${res.vampireVictim ? ` Chạng vạng: ${res.vampireVictim} thiệt mạng do Ma cà rồng.` : ''}`,
      );
    } else if (res.tannerWon) {
      enqueueAnnouncement(
        'Chán đời chiến thắng',
        `${state.players[targetIdx].name} đã thắng ngay lập tức nhờ bị dân làng treo cổ.`,
        undefined,
        'success',
      );
      playSoundCue('victory', soundEnabled);
    } else {
      const rec = pushToast(
        'Kết quả treo cổ',
        res.notes[0] + (res.vampireVictim ? ` Chạng vạng: ${res.vampireVictim} thiệt mạng.` : ''),
        'danger',
        { source: socket.roomCode ? 'broadcast' : 'local', cue: 'alert' },
      );
      if (socket.mode === 'host' && socket.roomCode) {
        socket.broadcastNotification(rec);
      }
    }
  };

  const handleConfirmVerdict = () => {
    const def = state.defenseState;
    if (def.targetIdx === null) return;
    if (def.killCnt === 0 && def.saveCnt === 0) {
      pushToast('Chưa có phiếu sinh tử', 'Hãy ghi nhận ít nhất 1 phiếu Treo cổ hoặc Tha mạng trước khi chốt.', 'warning');
      return;
    }
    if (def.killCnt > def.saveCnt) {
      executeHangPlayer(def.targetIdx, false);
    } else {
      pushUndoSnapshot(state);
      setDefenseRunning(false);
      const spared = sparePlayerState(state, def.targetIdx, def.killCnt, def.saveCnt);
      const evaluated = evaluateWinCondition(spared.state);
      setState(evaluated);
      const targetName = state.players[def.targetIdx]?.name || 'Người chơi';
      enqueueAnnouncement(
        'Được tha mạng',
        `${targetName} được tha mạng (${def.saveCnt} Tha / ${def.killCnt} Treo).${spared.vampireVictim ? ` Chạng vạng: ${spared.vampireVictim} thiệt mạng do Ma cà rồng.` : ''}`,
      );
    }
  };

  const executeAdvanceNextNight = () => {
    pushUndoSnapshot(state);
    const res = advanceToNextNightState(state, allRoles);
    const evaluated = evaluateWinCondition(res.state);
    setState(evaluated);
    if (evaluated.phase !== 'ended') {
      setActiveTab('night');
      playSoundCue('night', soundEnabled);
      const rec = pushToast(`Chuyển sang Đêm ${evaluated.day}`, 'Cả ngôi làng nhắm mắt đi ngủ.', 'info', {
        source: socket.roomCode ? 'broadcast' : 'local',
      });
      if (socket.mode === 'host' && socket.roomCode) {
        socket.broadcastNotification(rec);
      }
    }
  };

  const handleStartNextNight = () => {
    if (state.pendingHunters.length > 0) {
      pushToast('Còn Thợ săn chưa nổ súng', 'Hãy hoàn tất lượt bắn của Thợ săn trước khi sang đêm.', 'warning');
      return;
    }
    if (!state.hungSomeoneToday && state.hangingsLeftToday > 0) {
      setConfirmReq({
        title: 'Chuyển sang đêm tiếp theo?',
        message: 'Hôm nay chưa có ai bị treo cổ. Chuyển ngay sang đêm tiếp theo (lưu ý: Chân to sẽ hóa Sói nếu có trong ván)?',
        confirmLabel: 'Sang đêm tiếp theo',
        onConfirm: () => {
          setConfirmReq(null);
          executeAdvanceNextNight();
        },
      });
      return;
    }
    executeAdvanceNextNight();
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setDefenseRunning(false);
    setState({ ...prev, timerRunning: false, timerEndsAt: null });
    setActiveTab(prev.phase === 'night' ? 'night' : prev.phase === 'day' ? 'board' : 'setup');
    pushToast('Đã hoàn tác', 'Khôi phục trạng thái ngay trước đó.', 'info');
  };

  const handleDrawEvent = () => {
    const ev = EVENTS_DB[Math.floor(Math.random() * EVENTS_DB.length)];
    const label = ev.kind === 'artifact' ? 'Cổ vật' : 'Sự kiện';
    setState((prev) => ({
      ...prev,
      logs: [
        {
          id: makeId('log'),
          timestamp: Date.now(),
          phase: prev.phase,
          day: prev.day,
          title: `${label}: ${ev.name}`,
          detail: ev.desc,
          publicText: `${label} ${ev.name}: ${ev.desc}`,
        },
        ...prev.logs,
      ],
    }));
    enqueueAnnouncement(`${label}: ${ev.name}`, ev.desc);
  };

  /* ================== RENDER CLIENT COMPANION SHELL ================== */
  if (socket.mode === 'client' && socket.roomCode && myClientName) {
    return (
      <>
        <ClientCompanionView
          roomCode={socket.roomCode}
          myName={myClientName}
          connected={socket.connected}
          snapshot={clientSnapshot}
          privateCard={clientPrivateCard}
          allRoles={allRoles}
          latestNotification={clientBannerNotif}
          onDismissNotification={() => setClientBannerNotif(null)}
          onRename={(newName) => socket.sendClientAction({ type: 'RENAME_PLAYER', newName })}
          onVotePlayer={(targetIdx) => socket.sendClientAction({ type: 'CLIENT_VOTE', targetIdx })}
          onVoteVerdict={(verdictType) => socket.sendClientAction({ type: 'CLIENT_VERDICT', verdictType })}
          onClaimHybridRole={(roleId) => socket.sendClientAction({ type: 'CLAIM_HYBRID_ROLE', roleId })}
          onOpenWiki={() => setWikiOpen(true)}
          onLeave={() => {
            socket.leaveClientRoom();
            setMyClientName('');
            setClientSnapshot(null);
            setClientPrivateCard(null);
            if (window.location.search.includes('room=')) {
              window.history.replaceState({}, '', window.location.pathname);
            }
          }}
        />
        <WikiModal open={wikiOpen} allRoles={allRoles} onClose={() => setWikiOpen(false)} />
        <ToastStack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
      </>
    );
  }

  /* ================== RENDER OFFLINE-FIRST GM WORKSPACE ================== */
  const linkedKeys = new Set(Object.keys(authMapRef.current));
  const activeHunterIdx = state.pendingHunters[0];
  const activeHunterName =
    announcementQueue.length === 0 && activeHunterIdx !== undefined
      ? state.players[activeHunterIdx]?.name || null
      : null;

  const primaryActionLabel =
    activeTab === 'setup' || state.phase === 'setup'
      ? 'Bắt đầu ván'
      : state.phase === 'night'
        ? 'Trời sáng'
        : state.phase === 'day'
          ? 'Đêm tiếp theo'
          : 'Ván mới';

  const handleHeaderPrimaryAction = () => {
    if (activeTab === 'setup' || state.phase === 'setup') {
      handleStartGame();
    } else if (state.phase === 'night') {
      handleResolveNight();
    } else if (state.phase === 'day') {
      handleStartNextNight();
    } else {
      setActiveTab('setup');
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <TopNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        phase={state.phase}
        day={state.day}
        primaryActionLabel={primaryActionLabel}
        onPrimaryAction={handleHeaderPrimaryAction}
        roomCode={socket.roomCode}
        onlineCount={socket.onlineClients.length}
        canUndo={undoStack.length > 0}
        onUndo={handleUndo}
        onOpenWiki={() => setWikiOpen(true)}
        onOpenRoom={() => setRoomModalState({ open: true, tab: 'host' })}
        onOpenNotifications={() => {
          setUnreadNotifications(0);
          setNotificationModalOpen(true);
        }}
        unreadNotifications={unreadNotifications}
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((d) => !d)}
      />

      <main className="max-w-6xl mx-auto px-4 md:px-6 pt-5 md:pt-7">
        {activeTab === 'setup' && (
          <SetupView
            state={state}
            allRoles={allRoles}
            myCombos={myCombos}
            linkedPlayerKeys={linkedKeys}
            onAddPlayers={handleAddPlayers}
            onMovePlayer={handleMovePlayer}
            onRemovePlayer={handleRemovePlayer}
            onRenamePlayer={handleRenamePlayer}
            onClearPlayers={() => {
              authMapRef.current = {};
              tokenToNameRef.current = {};
              setState((prev) => ({ ...prev, players: [] }));
            }}
            onChangeRoleCount={(roleId, delta) =>
              setState((prev) => ({
                ...prev,
                roleCounts: { ...prev.roleCounts, [roleId]: Math.max(0, (prev.roleCounts[roleId] || 0) + delta) },
              }))
            }
            onResetRoles={() =>
              setState((prev) => {
                const roleCounts: Record<string, number> = {};
                allRoles.forEach((r) => (roleCounts[r.id] = 0));
                return { ...prev, roleCounts };
              })
            }
            onAutoBalance={() =>
              setState((prev) => ({
                ...prev,
                roleCounts: autoBalanceDeckCounts(Math.max(5, prev.players.length || 8), allRoles),
              }))
            }
            onFitRolesToPlayers={handleFitRolesToPlayers}
            onApplyCombo={(combo) => {
              setState((prev) => {
                const roleCounts: Record<string, number> = {};
                allRoles.forEach((r) => (roleCounts[r.id] = combo.roles[r.id] || 0));
                return { ...prev, roleCounts };
              });
              pushToast('Đã áp dụng kịch bản', combo.name, 'success');
            }}
            onDeleteMyCombo={(id) => {
              const next = myCombos.filter((c) => c.id !== id);
              setMyCombos(next);
              try {
                localStorage.setItem(STORAGE_COMBOS_KEY, JSON.stringify(next));
              } catch {
                // ignore
              }
            }}
            onOpenSaveCombo={() => setSaveComboOpen(true)}
            onOpenCustomRole={() => setCustomRoleOpen(true)}
            onChangeDealMode={(dealMode) => setState((prev) => ({ ...prev, dealMode }))}
            onStartGame={handleStartGame}
            onOpenRoom={() => setRoomModalState({ open: true, tab: 'host' })}
            roomCode={socket.roomCode}
            onlineCount={socket.onlineClients.length}
          />
        )}

        {activeTab === 'night' && (
          <NightWizardView
            state={state}
            allRoles={allRoles}
            onStepChange={(idx) => setState((prev) => ({ ...prev, currentStepIdx: idx }))}
            onToggleStepMode={() => setState((prev) => ({ ...prev, stepByStepMode: !prev.stepByStepMode }))}
            onSpeak={speakVietnamese}
            onAssignHybridRole={handleAssignHybridRole}
            onAssignDrunkRole={(playerIdx, roleId) => {
              const rObj = getRoleById(roleId, allRoles);
              setState((prev) => ({
                ...prev,
                players: prev.players.map((p, i) => (i === playerIdx ? { ...p, role: { ...rObj } } : p)),
              }));
              pushToast('Say rượu đã nhận vai', `Chuyển thành ${rObj.name}.`, 'success');
            }}
            onToggleWolfBite={(playerIdx, maxBites) =>
              setState((prev) => {
                const cur = [...prev.nightActions.bitten];
                const pos = cur.indexOf(playerIdx);
                if (pos >= 0) cur.splice(pos, 1);
                else if (maxBites === 1) cur.splice(0, cur.length, playerIdx);
                else if (cur.length < maxBites) cur.push(playerIdx);
                const na = { ...prev.nightActions, bitten: cur };
                if (cur.length === 0) {
                  na.alphaConvert = false;
                  na.healed = false;
                  na.healedIdx = null;
                  na.redirectIdx = null;
                }
                return { ...prev, nightActions: na };
              })
            }
            onToggleAlphaConvert={() =>
              setState((prev) => ({
                ...prev,
                nightActions: { ...prev.nightActions, alphaConvert: !prev.nightActions.alphaConvert },
              }))
            }
            onSetNightAct={(key, playerIdx) =>
              setState((prev) => ({
                ...prev,
                nightActions: {
                  ...prev.nightActions,
                  [key]: prev.nightActions[key] === playerIdx ? null : playerIdx,
                },
              }))
            }
            onSetWitchHeal={(playerIdx) =>
              setState((prev) => {
                const same = prev.nightActions.healedIdx === playerIdx;
                return {
                  ...prev,
                  nightActions: {
                    ...prev.nightActions,
                    healedIdx: same ? null : playerIdx,
                    healed: !same,
                  },
                };
              })
            }
            onSetInspect={(roleId, playerIdx) =>
              setState((prev) => ({
                ...prev,
                nightActions: {
                  ...prev.nightActions,
                  inspectMap: {
                    ...prev.nightActions.inspectMap,
                    [roleId]: prev.nightActions.inspectMap[roleId] === playerIdx ? null : playerIdx,
                  },
                },
              }))
            }
            onToggleLover={(playerIdx) =>
              setState((prev) => {
                const arr = [...prev.nightActions.lovers];
                const pos = arr.indexOf(playerIdx);
                if (pos >= 0) arr.splice(pos, 1);
                else if (arr.length < 2) arr.push(playerIdx);
                const players = prev.players.map((p, i) => ({ ...p, lover: arr.includes(i) }));
                return { ...prev, players, nightActions: { ...prev.nightActions, lovers: arr } };
              })
            }
            onSetIdol={(roleId, playerIdx) =>
              setState((prev) => ({
                ...prev,
                idolMap: {
                  ...prev.idolMap,
                  [roleId]: prev.idolMap[roleId] === playerIdx ? null : playerIdx,
                },
              }))
            }
            onToggleHoodlumTarget={(playerIdx) =>
              setState((prev) => {
                const arr = [...prev.hoodlumTargets];
                const pos = arr.indexOf(playerIdx);
                if (pos >= 0) arr.splice(pos, 1);
                else if (arr.length < 2) arr.push(playerIdx);
                return { ...prev, hoodlumTargets: arr };
              })
            }
            onToggleMentalistPair={(playerIdx) =>
              setState((prev) => {
                const arr = [...prev.nightActions.mentalistPair];
                const pos = arr.indexOf(playerIdx);
                if (pos >= 0) arr.splice(pos, 1);
                else if (arr.length < 2) arr.push(playerIdx);
                return { ...prev, nightActions: { ...prev.nightActions, mentalistPair: arr } };
              })
            }
            onSetMute={(roleId, playerIdx) =>
              setState((prev) => ({
                ...prev,
                nightActions: {
                  ...prev.nightActions,
                  muteMap: {
                    ...prev.nightActions.muteMap,
                    [roleId]: prev.nightActions.muteMap[roleId] === playerIdx ? null : playerIdx,
                  },
                },
              }))
            }
            onToggleTrouble={() =>
              setState((prev) => ({
                ...prev,
                nightActions: { ...prev.nightActions, troubleTriggered: !prev.nightActions.troubleTriggered },
              }))
            }
            onSetCharm={(roleId, playerIdx) =>
              setState((prev) => ({
                ...prev,
                nightActions: {
                  ...prev.nightActions,
                  charmMap: {
                    ...prev.nightActions.charmMap,
                    [roleId]: prev.nightActions.charmMap[roleId] === playerIdx ? null : playerIdx,
                  },
                },
              }))
            }
            onSetKill={(roleId, playerIdx) =>
              setState((prev) => ({
                ...prev,
                nightActions: {
                  ...prev.nightActions,
                  killMap: {
                    ...prev.nightActions.killMap,
                    [roleId]: prev.nightActions.killMap[roleId] === playerIdx ? null : playerIdx,
                  },
                },
              }))
            }
            onOpenHybridModal={() => setHybridOpen(true)}
            onResolveNight={handleResolveNight}
          />
        )}

        {activeTab === 'board' && (
          <DayBoardView
            state={state}
            onToggleTimer={handleToggleTimer}
            onAdjustTimer={handleAdjustTimer}
            onSetCustomTimer={handleSetCustomTimer}
            onAutoTimerByAlive={() => {
              const aliveCnt = state.players.filter((p) => p.alive).length;
              handleSetCustomTimer(Math.min(300, Math.max(60, (aliveCnt || 6) * 20)));
            }}
            onAdjustVote={(playerIdx, delta) =>
              setState((prev) => {
                const players = prev.players.map((p, i) =>
                  i === playerIdx ? { ...p, manualVotes: Math.max(0, (p.manualVotes || 0) + delta) } : p,
                );
                return recalcDayVotes({ ...prev, players });
              })
            }
            onOpenDefense={handleOpenDefense}
            onResolveDayVotes={handleResolveDayVotes}
            onDirectHang={(playerIdx) => {
              const p = state.players[playerIdx];
              if (!p) return;
              setConfirmReq({
                title: `Treo cổ ${p.name}?`,
                message: `Xác nhận treo cổ trực tiếp ${p.name} (bỏ qua phiên biện hộ).`,
                confirmLabel: 'Xác nhận treo cổ',
                danger: true,
                onConfirm: () => {
                  setConfirmReq(null);
                  executeHangPlayer(playerIdx, false);
                },
              });
            }}
            onRevivePlayer={(playerIdx) => {
              pushUndoSnapshot(state);
              const name = state.players[playerIdx]?.name || '';
              setState((prev) => ({
                ...prev,
                phase: prev.phase === 'ended' ? 'day' : prev.phase,
                players: prev.players.map((p, i) => (i === playerIdx ? { ...p, alive: true } : p)),
              }));
              pushToast('Đã hồi sinh', `${name} đã quay trở lại ván đấu.`, 'success');
            }}
            onEditPlayer={(playerIdx) => setEditingPlayerIdx(playerIdx)}
            onStartNextNight={handleStartNextNight}
            onTogglePrivacy={() => setState((prev) => ({ ...prev, hideBoardRoles: !prev.hideBoardRoles }))}
            onOpenPassPlay={() => setPassPlayOpen(true)}
            onOpenHybridClaim={() => setHybridOpen(true)}
            onDrawEvent={handleDrawEvent}
            onOpenNotifications={() => {
              setUnreadNotifications(0);
              setNotificationModalOpen(true);
            }}
            onRestartGame={() => executeStartGame()}
          />
        )}

        {activeTab === 'log' && (
          <LogView
            logs={state.logs}
            notifications={notificationHistory}
            onSpeakLatest={() => {
              if (state.logs[0]) speakVietnamese(state.logs[0].publicText || state.logs[0].detail);
            }}
            onCopySummary={() => {
              const text = state.logs.map((l) => `[${l.title}] ${l.detail}`).join('\n');
              navigator.clipboard?.writeText(text);
              pushToast('Đã sao chép nhật ký', `${state.logs.length} dòng diễn biến đã được lưu vào clipboard.`, 'success');
            }}
          />
        )}
      </main>

      {/* MODALS */}
      <NotificationCenterModal
        open={notificationModalOpen}
        onClose={() => setNotificationModalOpen(false)}
        history={notificationHistory}
        onClearHistory={() => setNotificationHistory([])}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((v) => !v)}
        browserPermission={browserPerm}
        onRequestBrowserPermission={async () => {
          const perm = await requestBrowserNotificationPermission();
          setBrowserPerm(perm);
          pushToast(
            perm === 'granted' ? 'Đã bật thông báo đẩy' : 'Thông báo trình duyệt bị từ chối',
            perm === 'granted'
              ? 'Bạn sẽ nhận được cảnh báo kể cả khi chuyển sang thẻ trình duyệt khác.'
              : 'Ứng dụng vẫn hiển thị thông báo nổi và âm thanh ngay trên giao diện.',
            perm === 'granted' ? 'success' : 'warning',
          );
        }}
        roomCode={socket.roomCode}
        onlineCount={socket.onlineClients.length}
        onSendNotification={handleSendNotification}
        onRunSelfTest={handleRunNotificationSelfTest}
      />

      <ConfirmModal
        open={Boolean(confirmReq)}
        title={confirmReq?.title || ''}
        message={confirmReq?.message || ''}
        confirmLabel={confirmReq?.confirmLabel}
        danger={confirmReq?.danger}
        onConfirm={() => confirmReq?.onConfirm()}
        onCancel={() => setConfirmReq(null)}
      />

      <AnnouncementModal
        item={announcementQueue[0] || null}
        onSpeak={speakVietnamese}
        onClose={() => setAnnouncementQueue((q) => q.slice(1))}
      />

      <DefenseModal
        defense={state.defenseState}
        players={state.players}
        running={defenseRunning}
        onToggleTimer={() => setDefenseRunning((r) => !r)}
        onResetTimer={() => {
          setDefenseRunning(false);
          setState((prev) => ({
            ...prev,
            defenseState: { ...prev.defenseState, remain: prev.defenseState.duration, endsAt: null },
          }));
        }}
        onAdjustVerdict={(type, delta) =>
          setState((prev) => {
            const nextDef = {
              ...prev.defenseState,
              manualKill: type === 'kill' ? Math.max(0, prev.defenseState.manualKill + delta) : prev.defenseState.manualKill,
              manualSave: type === 'save' ? Math.max(0, prev.defenseState.manualSave + delta) : prev.defenseState.manualSave,
            };
            const next = { ...prev, defenseState: nextDef };
            const { killCnt, saveCnt } = recalcVerdictCounts(next);
            next.defenseState.killCnt = killCnt;
            next.defenseState.saveCnt = saveCnt;
            return next;
          })
        }
        onConfirmVerdict={handleConfirmVerdict}
        onMartyrSacrifice={() => {
          const martyrIdx = state.players.findIndex((p) => p.alive && p.role.id === 'ketudao');
          if (martyrIdx >= 0) executeHangPlayer(martyrIdx, true);
        }}
        onCancel={() => {
          setDefenseRunning(false);
          setState((prev) => ({ ...prev, defenseState: createEmptyDefenseState() }));
        }}
      />

      <HunterModal
        hunterName={activeHunterName}
        players={state.players}
        onShoot={(targetIdx) => {
          pushUndoSnapshot(state);
          const res = executeHunterShotState(state, targetIdx);
          const evaluated = evaluateWinCondition(res.state);
          setState(evaluated);
          pushToast('Thợ săn nổ súng', res.notes[0], targetIdx !== null ? 'danger' : 'info', { cue: 'alert' });
        }}
      />

      <ShuffleModal
        open={shuffleOpen}
        players={state.players}
        allRoles={allRoles}
        roleCounts={state.roleCounts}
        onOpenPassPlay={() => {
          setShuffleOpen(false);
          setPassPlayOpen(true);
        }}
        onStartNight={() => setShuffleOpen(false)}
      />

      <PassPlayModal open={passPlayOpen} players={state.players} onClose={() => setPassPlayOpen(false)} />

      <HybridClaimModal
        open={hybridOpen}
        state={state}
        allRoles={allRoles}
        onClaim={handleAssignHybridRole}
        onClose={() => setHybridOpen(false)}
      />

      <RoomModal
        open={roomModalState.open}
        initialTab={roomModalState.tab}
        roomCode={socket.roomCode}
        connected={socket.connected}
        onlineCount={socket.onlineClients.length}
        totalPlayers={state.players.length}
        onCreateRoom={() => {
          authMapRef.current = {};
          tokenToNameRef.current = {};
          socket.openHostRoom();
        }}
        onCloseRoom={() => {
          socket.closeHostRoom();
          authMapRef.current = {};
          tokenToNameRef.current = {};
          pushToast('Đã đóng phòng phụ trợ', 'Quản trò tiếp tục vận hành hoàn toàn offline.', 'info');
        }}
        onCopyLink={() => {
          if (!socket.roomCode) return;
          const url = `${window.location.origin}${window.location.pathname}?room=${socket.roomCode}`;
          navigator.clipboard?.writeText(url);
          pushToast('Đã sao chép đường dẫn', `Phòng #${socket.roomCode} sẵn sàng chia sẻ.`, 'success');
        }}
        onJoinRoom={(code, name) => socket.joinRoomAsClient(code, name)}
        onClose={() => setRoomModalState((s) => ({ ...s, open: false }))}
      />

      <WikiModal open={wikiOpen} allRoles={allRoles} onClose={() => setWikiOpen(false)} />

      <EditPlayerModal
        open={editingPlayerIdx !== null}
        player={editingPlayerIdx !== null ? state.players[editingPlayerIdx] || null : null}
        playerIdx={editingPlayerIdx}
        allRoles={allRoles}
        onSave={(idx, roleId, note) => {
          pushUndoSnapshot(state);
          const roleObj = getRoleById(roleId, allRoles);
          setState((prev) => ({
            ...prev,
            players: prev.players.map((p, i) =>
              i === idx
                ? { ...p, role: { ...roleObj }, assigned: true, mayor: roleId === 'thitruong', note: note.trim() }
                : p,
            ),
          }));
          setEditingPlayerIdx(null);
          pushToast('Đã cập nhật người chơi', `${state.players[idx]?.name} — ${roleObj.name}.`, 'success');
        }}
        onUnlinkDevice={(idx) => {
          const p = state.players[idx];
          if (!p) return;
          const key = p.name.trim().toLowerCase();
          const tk = authMapRef.current[key];
          if (tk) delete tokenToNameRef.current[tk];
          delete authMapRef.current[key];
          pushToast('Đã gỡ liên kết thiết bị', `Ghế ${p.name} có thể kết nối lại từ máy khác.`, 'info');
        }}
        onClose={() => setEditingPlayerIdx(null)}
      />

      <SaveComboModal
        open={saveComboOpen}
        onSave={(name, desc) => {
          const roles: Record<string, number> = {};
          Object.entries(state.roleCounts).forEach(([k, v]) => {
            if (v > 0) roles[k] = v;
          });
          if (Object.keys(roles).length === 0) {
            pushToast('Bộ bài trống', 'Hãy chọn ít nhất 1 vai trò trước khi lưu.', 'warning');
            return;
          }
          const combo: ComboDef = { id: makeId('my'), category: 'mine', name, desc, roles };
          const next = [combo, ...myCombos];
          setMyCombos(next);
          try {
            localStorage.setItem(STORAGE_COMBOS_KEY, JSON.stringify(next));
          } catch {
            // ignore
          }
          setSaveComboOpen(false);
          pushToast('Đã lưu kịch bản', name, 'success');
        }}
        onClose={() => setSaveComboOpen(false)}
      />

      <CustomRoleModal
        open={customRoleOpen}
        onCreate={(role) => {
          const nextCustom = [role, ...customRoles];
          setCustomRoles(nextCustom);
          try {
            localStorage.setItem(STORAGE_CUSTOM_ROLES_KEY, JSON.stringify(nextCustom));
          } catch {
            // ignore
          }
          setState((prev) => ({
            ...prev,
            roleCounts: { ...prev.roleCounts, [role.id]: 1 },
          }));
          setCustomRoleOpen(false);
          pushToast('Đã tạo vai trò mới', role.name, 'success');
        }}
        onClose={() => setCustomRoleOpen(false)}
      />

      <ToastStack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
    </div>
  );
}
