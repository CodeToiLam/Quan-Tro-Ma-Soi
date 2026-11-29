export type Faction = 'villager' | 'wolf' | 'third' | 'unknown';
export type RoleCategory = 'villager' | 'character' | 'wolf' | 'monster';
export type DealMode = 'auto' | 'physical';
export type GamePhase = 'setup' | 'night' | 'day' | 'ended';
export type HostTab = 'setup' | 'night' | 'board' | 'log';

export type RoleActType =
  | 'none'
  | 'passive'
  | 'ally'
  | 'cupid'
  | 'idol'
  | 'hoodlum'
  | 'minion'
  | 'beholder'
  | 'count'
  | 'cursed'
  | 'guard'
  | 'priest'
  | 'redirect'
  | 'seer'
  | 'apprentice'
  | 'aura'
  | 'mystic'
  | 'sorceress'
  | 'mentalist'
  | 'pi'
  | 'witch'
  | 'mute'
  | 'trouble'
  | 'charm'
  | 'insomniac'
  | 'wolf'
  | 'bigbad'
  | 'vampire'
  | 'shoot'
  | 'revealer'
  | 'chupa'
  | 'sk'
  | 'bloodymary'
  | 'target1';

export interface RoleDef {
  id: string;
  name: string;
  team: Faction;
  category: RoleCategory;
  defaultCount: number;
  order: number;
  act: RoleActType;
  score: number;
  desc: string;
  artKey: string;
}

export interface ComboDef {
  id: string;
  category: 'popular' | 'famous' | 'chaos' | 'mine';
  name: string;
  recPlayers?: string;
  desc: string;
  roles: Record<string, number>;
}

export interface EventCard {
  id: string;
  kind: 'artifact' | 'event';
  name: string;
  desc: string;
}

export interface Player {
  id: string;
  name: string;
  note: string;
  role: RoleDef;
  assigned: boolean;
  alive: boolean;
  lover: boolean;
  charmed: boolean;
  charmedBy: string[];
  muted: boolean;
  exiled: boolean;
  mayor: boolean;
  votes: number;
  manualVotes: number;
  elderLives: number;
}

export interface NightActions {
  protectedIdx: number | null;
  priestIdx: number | null;
  redirectIdx: number | null;
  bitten: number[];
  alphaConvert: boolean;
  healed: boolean;
  healedIdx: number | null;
  poisonedIdx: number | null;
  inspectMap: Record<string, number | null>;
  muteMap: Record<string, number | null>;
  troubleTriggered: boolean;
  killMap: Record<string, number | null>;
  charmMap: Record<string, number | null>;
  mentalistPair: number[];
  lovers: number[];
}

export interface DefenseState {
  active: boolean;
  targetIdx: number | null;
  remain: number;
  duration: number;
  endsAt: number | null;
  killCnt: number;
  saveCnt: number;
  manualKill: number;
  manualSave: number;
}

export interface LogEntry {
  id: string;
  timestamp: number;
  phase: GamePhase;
  day: number;
  title: string;
  detail: string;
  publicText: string;
  isSecret?: boolean;
}

export interface GameState {
  phase: GamePhase;
  day: number;
  dealMode: DealMode;
  stepByStepMode: boolean;
  currentStepIdx: number;
  hideBoardRoles: boolean;
  players: Player[];
  roleCounts: Record<string, number>;
  witchHealLeft: boolean;
  witchPoisonLeft: boolean;
  alphaCurseLeft: boolean;
  piUsed: boolean;
  priestBlessLeft: boolean;
  huntressArrowLeft: boolean;
  troublemakerLeft: boolean;
  doubleHangingToday: boolean;
  hangingsLeftToday: number;
  hungSomeoneToday: boolean;
  villageLostPowers: boolean;
  wolfCubDiedLastPhase: boolean;
  wolvesSickThisNight: boolean;
  anyWolfDiedYet: boolean;
  toughGuyDelayedIndices: number[];
  vampireVictimIdx: number | null;
  mummyLinkedIdx: number | null;
  lastProtectedIdx: number | null;
  idolMap: Record<string, number | null>;
  hoodlumTargets: number[];
  timerTotal: number;
  timerRemain: number;
  timerRunning: boolean;
  timerEndsAt: number | null;
  nightActions: NightActions;
  dayVoteMap: Record<string, number>;
  verdictVoteMap: Record<string, 'kill' | 'save'>;
  defenseState: DefenseState;
  pendingHunters: number[];
  winnerTitle: string | null;
  winnerSummary: string | null;
  logs: LogEntry[];
}

export interface NightMissingItem {
  roleKey: string;
  stepTitleMatch: string;
  reason: string;
}

export interface NightStepDef {
  id: string;
  roleId?: string;
  title: string;
  say: string;
  gesture: string;
  kind:
    | 'start'
    | 'drunk'
    | 'wolves'
    | 'role'
    | 'ghost_clue'
    | 'summary';
  deadWarning?: boolean;
  powerBlocked?: boolean;
  role?: RoleDef;
}

export interface WinCheckResult {
  ended: boolean;
  title: string;
  body: string;
  speech: string;
  faction: Faction | 'draw' | 'lovers';
}

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  speech: string;
  tone: 'info' | 'warning' | 'danger' | 'success';
}

export type NotificationSeverity = 'info' | 'success' | 'warning' | 'danger';

export interface NotificationRecord {
  id: string;
  title: string;
  message: string;
  severity: NotificationSeverity;
  timestamp: number;
  source: 'local' | 'broadcast' | 'system';
  deliveredCount?: number;
}

export interface SanitizedClientPlayer {
  id: string;
  name: string;
  assigned: boolean;
  alive: boolean;
  lover: boolean;
  charmed: boolean;
  charmedBy: string[];
  muted: boolean;
  exiled: boolean;
  mayor: boolean;
  votes: number;
  role: Pick<RoleDef, 'id' | 'name' | 'team' | 'artKey' | 'desc'>;
}

export interface ClientGameSnapshot {
  roomCode: string;
  phase: GamePhase;
  day: number;
  dealMode: DealMode;
  roleCounts: Record<string, number>;
  claimedRoleCounts: Record<string, number>;
  doubleHangingToday: boolean;
  hangingsLeftToday: number;
  timerTotal: number;
  timerRemain: number;
  timerRunning: boolean;
  timerEndsAt: number | null;
  defenseState: DefenseState;
  dayVoteMap: Record<string, number>;
  verdictVoteMap: Record<string, 'kill' | 'save'>;
  logs: Pick<LogEntry, 'id' | 'day' | 'phase' | 'publicText' | 'timestamp'>[];
  players: SanitizedClientPlayer[];
}

export interface ClientPrivateCard {
  playerName: string;
  assigned: boolean;
  role: RoleDef;
  lover: boolean;
  charmed: boolean;
  charmedBy: string[];
  secretIntel: string[];
}
