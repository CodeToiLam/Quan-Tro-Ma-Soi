import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock, Search, Sun, Unlock, Volume2 } from 'lucide-react';
import {
  appearsAsWolf,
  buildNightSteps,
  didPlayerWakeTonight,
  getAliveCircleNeighbor,
  getMaxWolfBites,
  getMissingNightRoles,
  getNightPreview,
  isRealWolf,
} from '../engine/gameEngine';
import { getRoleById } from '../engine/rolesData';
import type { GameState, NightStepDef, Player, RoleDef } from '../engine/types';
import { RolePortrait } from './RolePortrait';

interface NightWizardViewProps {
  state: GameState;
  allRoles: RoleDef[];
  onStepChange: (idx: number) => void;
  onToggleStepMode: () => void;
  onSpeak: (text: string) => void;
  onAssignHybridRole: (playerIdx: number, roleId: string) => void;
  onAssignDrunkRole: (playerIdx: number, roleId: string) => void;
  onToggleWolfBite: (playerIdx: number, maxBites: number) => void;
  onToggleAlphaConvert: () => void;
  onSetNightAct: (key: 'protectedIdx' | 'priestIdx' | 'redirectIdx' | 'poisonedIdx', playerIdx: number) => void;
  onSetWitchHeal: (playerIdx: number) => void;
  onSetInspect: (roleId: string, playerIdx: number) => void;
  onToggleLover: (playerIdx: number) => void;
  onSetIdol: (roleId: string, playerIdx: number) => void;
  onToggleHoodlumTarget: (playerIdx: number) => void;
  onToggleMentalistPair: (playerIdx: number) => void;
  onSetMute: (roleId: string, playerIdx: number) => void;
  onToggleTrouble: () => void;
  onSetCharm: (roleId: string, playerIdx: number) => void;
  onSetKill: (roleId: string, playerIdx: number) => void;
  onOpenHybridModal: () => void;
  onResolveNight: () => void;
}

export const NightWizardView: React.FC<NightWizardViewProps> = ({
  state,
  allRoles,
  onStepChange,
  onToggleStepMode,
  onSpeak,
  onAssignHybridRole,
  onAssignDrunkRole,
  onToggleWolfBite,
  onToggleAlphaConvert,
  onSetNightAct,
  onSetWitchHeal,
  onSetInspect,
  onToggleLover,
  onSetIdol,
  onToggleHoodlumTarget,
  onToggleMentalistPair,
  onSetMute,
  onToggleTrouble,
  onSetCharm,
  onSetKill,
  onOpenHybridModal,
  onResolveNight,
}) => {
  const [quickFilter, setQuickFilter] = useState('');
  const [unlockedDeadSteps, setUnlockedDeadSteps] = useState<Record<string, boolean>>({});

  const steps = useMemo(() => buildNightSteps(state, allRoles), [state, allRoles]);
  const missing = useMemo(() => getMissingNightRoles(state, allRoles), [state, allRoles]);
  const preview = useMemo(() => getNightPreview(state), [state]);

  const safeIdx = Math.max(0, Math.min(state.currentStepIdx, steps.length - 1));
  const alivePlayers = useMemo(
    () => state.players.map((p, idx) => ({ p, idx })).filter((x) => x.p.alive),
    [state.players],
  );

  const filteredAlive = useMemo(() => {
    const q = quickFilter.trim().toLowerCase();
    if (!q) return alivePlayers;
    return alivePlayers.filter(
      (x) =>
        x.p.name.toLowerCase().includes(q) ||
        x.p.role.name.toLowerCase().includes(q) ||
        String(x.idx + 1) === q,
    );
  }, [alivePlayers, quickFilter]);

  const maxBites = getMaxWolfBites(state);
  const aliveRealWolves = alivePlayers.filter((x) => isRealWolf(x.p));
  const onlyVegWolf = aliveRealWolves.length > 0 && aliveRealWolves.every((x) => x.p.role.id === 'soianchay');

  const formatSeat = (p: Player, idx: number) =>
    p.name.startsWith('Ghế ') ? p.name : `#${idx + 1} ${p.name}`;

  const renderHybridAssign = (roleId: string) => {
    const role = getRoleById(roleId, allRoles);
    const maxCnt = state.roleCounts[roleId] || 1;
    const holders = state.players
      .map((p, idx) => ({ p, idx }))
      .filter((x) => x.p.role.id === roleId);

    if (state.dealMode === 'auto' || (state.day > 1 && holders.length >= maxCnt)) {
      return (
        <div className="px-3.5 py-2.5 rounded-xl bg-surface-elevated border border-hairline text-xs text-ink-muted flex flex-wrap items-center gap-2">
          <span>Người giữ vai {role.name}:</span>
          <span className="font-semibold text-ink">
            {holders.length
              ? holders.map((h) => `${formatSeat(h.p, h.idx)}${!h.p.alive ? ' (Đã chết)' : ''}`).join(', ')
              : 'Chưa có người gán'}
          </span>
        </div>
      );
    }

    return (
      <div className="p-3.5 rounded-xl bg-surface-elevated border border-hairline space-y-2.5">
        <div className="text-xs font-semibold text-ink">
          Gán người cầm lá bài giấy {role.name} ({holders.length}/{maxCnt})
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {state.players.map((p, idx) => {
            const isThis = p.role.id === roleId;
            const other = !isThis && p.role.id !== 'danlang';
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onAssignHybridRole(idx, roleId)}
                className={`min-h-[42px] px-3 py-2 rounded-xl border text-left text-xs font-semibold transition-colors ${
                  isThis
                    ? 'border-amber-500 bg-accent-soft text-ink'
                    : other
                      ? 'border-hairline bg-canvas text-ink-muted opacity-60'
                      : 'border-hairline bg-surface text-ink hover:border-amber-500/40'
                }`}
              >
                <div className="truncate">{formatSeat(p, idx)}</div>
                {other && <div className="text-[10px] text-ink-muted truncate">{p.role.name}</div>}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderPlayerButton = (
    p: Player,
    idx: number,
    selected: boolean,
    onClick: () => void,
    options?: { disabled?: boolean; tone?: 'accent' | 'danger' | 'safe' | 'arcane'; subtitle?: string },
  ) => {
    const tone = options?.tone || 'accent';
    const activeStyles = {
      accent: 'border-amber-500 bg-accent-soft text-ink',
      danger: 'border-red-500 bg-danger-soft text-ink',
      safe: 'border-emerald-500 bg-safe-soft text-ink',
      arcane: 'border-violet-400 bg-arcane-soft text-ink',
    };

    return (
      <button
        key={p.id}
        type="button"
        disabled={options?.disabled}
        onClick={onClick}
        className={`flex items-center gap-2.5 min-h-[52px] p-2.5 rounded-xl border text-left transition-colors disabled:opacity-35 disabled:pointer-events-none ${
          selected
            ? activeStyles[tone]
            : 'border-hairline bg-surface-elevated hover:border-amber-500/40 text-ink'
        }`}
      >
        <RolePortrait role={p.role} size="xs" dead={!p.alive} />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold truncate">{formatSeat(p, idx)}</div>
          <div className="text-[11px] text-ink-muted truncate">
            {options?.subtitle || p.role.name}
            {p.note ? ` · ${p.note}` : ''}
          </div>
        </div>
      </button>
    );
  };

  const renderStepControls = (step: NightStepDef) => {
    const na = state.nightActions;

    if (step.kind === 'start') {
      return null;
    }

    if (step.kind === 'drunk') {
      const drunkIdx = state.players.findIndex((p) => p.role.id === 'sayruou' && p.alive);
      if (drunkIdx < 0) return null;
      return (
        <div className="space-y-2">
          <label htmlFor="drunk-role-select" className="block text-xs font-semibold text-ink">
            Chọn vai trò thật cho {state.players[drunkIdx].name}
          </label>
          <select
            id="drunk-role-select"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) onAssignDrunkRole(drunkIdx, e.target.value);
            }}
            className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-hairline text-sm text-ink"
          >
            <option value="">-- Chọn vai trò thực sự --</option>
            {allRoles
              .filter((r) => r.id !== 'sayruou')
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
          </select>
        </div>
      );
    }

    if (step.kind === 'wolves') {
      const wolfRoleIds = allRoles
        .filter(
          (r) =>
            (r.act === 'wolf' || r.id === 'soitrum' || r.id === 'soidaukho' || (r.id === 'soichiembao' && state.anyWolfDiedYet)) &&
            ((state.roleCounts[r.id] || 0) > 0 || state.players.some((p) => p.role.id === r.id)),
        )
        .map((r) => r.id);

      const disableBite = state.wolvesSickThisNight || onlyVegWolf;
      const hasAlpha =
        (state.roleCounts.soidaudan || 0) > 0 || state.players.some((p) => p.role.id === 'soidaudan');

      return (
        <div className="space-y-3">
          {wolfRoleIds.map((wid) => (
            <React.Fragment key={wid}>{renderHybridAssign(wid)}</React.Fragment>
          ))}
          {!disableBite && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {filteredAlive.map(({ p, idx }) =>
                  renderPlayerButton(
                    p,
                    idx,
                    na.bitten.includes(idx),
                    () => onToggleWolfBite(idx, maxBites),
                    { tone: 'danger' },
                  ),
                )}
              </div>
              {hasAlpha && (
                <button
                  type="button"
                  disabled={!state.alphaCurseLeft || na.bitten.length === 0}
                  onClick={onToggleAlphaConvert}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-40 ${
                    na.alphaConvert
                      ? 'border-violet-400 bg-arcane-soft text-arcane'
                      : 'border-hairline bg-surface-elevated text-ink'
                  }`}
                >
                  {na.alphaConvert
                    ? 'Đang kích hoạt: Sói Alpha hóa Sói nạn nhân đầu tiên'
                    : 'Sói Alpha: Hóa Sói nạn nhân đầu tiên (1 lần mỗi ván)'}
                </button>
              )}
            </>
          )}
        </div>
      );
    }

    if (step.kind === 'ghost_clue') {
      return renderHybridAssign('honma');
    }

    if (step.kind === 'summary') {
      const summaryLines: string[] = [];
      if (na.bitten.length) {
        summaryLines.push(
          `Ma sói cắn: ${na.bitten.map((i) => state.players[i]?.name).filter(Boolean).join(', ')}${na.alphaConvert ? ' (Sói Alpha hóa Sói)' : ''}`,
        );
      }
      if (na.redirectIdx !== null && na.bitten.length) {
        summaryLines.push(`Yêu tinh chuyển hướng sang: ${state.players[na.redirectIdx]?.name}`);
      }
      if (na.protectedIdx !== null) {
        summaryLines.push(`Bảo vệ che chắn: ${state.players[na.protectedIdx]?.name}`);
      }
      if (na.priestIdx !== null) {
        summaryLines.push(`Thầy tu ban phước: ${state.players[na.priestIdx]?.name}`);
      }
      if (na.healed) {
        summaryLines.push(
          `Phù thủy dùng bình cứu: ${na.healedIdx !== null ? state.players[na.healedIdx]?.name : 'Nạn nhân bị cắn'}`,
        );
      }
      if (na.poisonedIdx !== null) {
        summaryLines.push(`Phù thủy dùng bình độc: ${state.players[na.poisonedIdx]?.name}`);
      }
      if (na.troubleTriggered) {
        summaryLines.push('Kẻ phá rối kích hoạt 2 lượt treo cổ vào ngày mai.');
      }
      if (preview.wolverineClosest) {
        summaryLines.push('Lưu ý Wolverine: ngồi gần nạn nhân nhất — phát tiếng kim loại sáng nay.');
      }

      return (
        <div className="space-y-3">
          {missing.length > 0 ? (
            <div className="p-3.5 rounded-xl bg-danger-soft border border-red-500/30 space-y-2">
              <div className="text-xs font-bold text-danger">
                Còn {missing.length} hành động bắt buộc chưa hoàn tất
              </div>
              <div className="space-y-1.5">
                {missing.map((m) => (
                  <div key={m.roleKey} className="flex items-center justify-between gap-2 text-xs text-ink">
                    <span>{m.reason}</span>
                    <button
                      type="button"
                      onClick={() => {
                        const targetStep = steps.findIndex((st) =>
                          st.title.toLowerCase().includes(m.stepTitleMatch.toLowerCase()),
                        );
                        if (targetStep >= 0) onStepChange(targetStep);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-surface border border-hairline text-xs font-semibold text-danger shrink-0"
                    >
                      Đi tới bước
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-safe-soft text-safe text-xs font-semibold">
              Toàn bộ vai trò bắt buộc đêm nay đã được ghi nhận đầy đủ.
            </div>
          )}

          <div className="p-4 rounded-xl bg-surface-elevated border border-hairline space-y-1.5 text-xs text-ink">
            {summaryLines.length > 0 ? (
              summaryLines.map((line, i) => <div key={i}>{line}</div>)
            ) : (
              <div className="text-ink-muted">Chưa có hành động sát thương hoặc bảo vệ nào được chọn.</div>
            )}
          </div>
        </div>
      );
    }

    // Individual Role Controls
    const r = step.role;
    if (!r) return null;
    const assignBox = renderHybridAssign(r.id);
    if (step.powerBlocked) return assignBox;

    const picked = na.inspectMap[r.id] ?? null;
    const pickedObj = picked !== null ? state.players[picked] : null;

    switch (r.act) {
      case 'passive':
      case 'ally':
        return assignBox;

      case 'minion':
      case 'beholder': {
        const targets =
          r.act === 'minion'
            ? state.players.filter((p) => isRealWolf(p))
            : state.players.filter((p) => p.role.id === 'tientri');
        return (
          <div className="space-y-2.5">
            {assignBox}
            <div className="p-3.5 rounded-xl bg-surface-elevated border border-hairline text-xs">
              <span className="text-ink-muted">Danh sách nhận diện: </span>
              <strong className="text-ink">
                {targets.length ? targets.map((t) => t.name).join(', ') : 'Không có trong ván'}
              </strong>
            </div>
          </div>
        );
      }

      case 'count': {
        const mid = Math.ceil(state.players.length / 2);
        const half1 = state.players.slice(0, mid).filter((p) => p.alive && isRealWolf(p)).length;
        const half2 = state.players.slice(mid).filter((p) => p.alive && isRealWolf(p)).length;
        return (
          <div className="space-y-2.5">
            {assignBox}
            <div className="p-3.5 rounded-xl bg-surface-elevated border border-hairline text-xs text-ink font-tabular">
              Ghế #1–#{mid}: <strong>{half1} Ma sói</strong> · Ghế #{mid + 1}–#{state.players.length}:{' '}
              <strong>{half2} Ma sói</strong>
            </div>
          </div>
        );
      }

      case 'cupid':
        return (
          <div className="space-y-2.5">
            {assignBox}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {filteredAlive.map(({ p, idx }) =>
                renderPlayerButton(p, idx, na.lovers.includes(idx), () => onToggleLover(idx), {
                  tone: 'arcane',
                }),
              )}
            </div>
          </div>
        );

      case 'idol': {
        const targetIdx = state.idolMap[r.id] ?? null;
        const targetObj = targetIdx !== null ? state.players[targetIdx] : null;
        return (
          <div className="space-y-2.5">
            {assignBox}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {filteredAlive.map(({ p, idx }) =>
                renderPlayerButton(p, idx, targetIdx === idx, () => onSetIdol(r.id, idx), {
                  disabled: p.role.id === r.id,
                  tone: 'accent',
                }),
              )}
            </div>
            {r.id === 'nostradamus' && targetObj && (
              <div className="p-3 rounded-xl bg-accent-soft text-xs font-semibold text-ink">
                Phe của {targetObj.name}:{' '}
                {targetObj.role.team === 'wolf'
                  ? 'Phe Ma sói'
                  : targetObj.role.team === 'third'
                    ? 'Phe Thứ 3'
                    : 'Phe Dân làng'}
              </div>
            )}
          </div>
        );
      }

      case 'hoodlum':
        return (
          <div className="space-y-2.5">
            {assignBox}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {filteredAlive.map(({ p, idx }) =>
                renderPlayerButton(
                  p,
                  idx,
                  state.hoodlumTargets.includes(idx),
                  () => onToggleHoodlumTarget(idx),
                  { disabled: p.role.id === 'ducon', tone: 'danger' },
                ),
              )}
            </div>
          </div>
        );

      case 'cursed': {
        const turned =
          state.players.some((p) => p.role.name.includes('Kẻ bị nguyền') && (p.role.team === 'wolf' || p.role.id === 'macarong')) ||
          preview.effectiveBitten.some(
            (idx) => state.players[idx]?.role.id === 'kebinguyen' && !preview.isProtected(idx),
          );
        return (
          <div className="space-y-2.5">
            {assignBox}
            <div className="p-3.5 rounded-xl bg-surface-elevated border border-hairline text-xs font-semibold text-ink">
              Trạng thái hiện tại:{' '}
              <span className={turned ? 'text-danger' : 'text-safe'}>
                {turned ? 'Đã hóa Ma sói (Gật đầu)' : 'Vẫn là Người tốt (Lắc đầu)'}
              </span>
            </div>
          </div>
        );
      }

      case 'guard':
      case 'priest': {
        const key = r.act === 'guard' ? 'protectedIdx' : 'priestIdx';
        return (
          <div className="space-y-2.5">
            {assignBox}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {filteredAlive.map(({ p, idx }) =>
                renderPlayerButton(p, idx, na[key] === idx, () => onSetNightAct(key, idx), {
                  disabled:
                    (r.act === 'guard' && state.lastProtectedIdx === idx) ||
                    (r.act === 'priest' && !state.priestBlessLeft),
                  tone: 'safe',
                  subtitle:
                    r.act === 'guard' && state.lastProtectedIdx === idx
                      ? 'Đã bảo vệ đêm trước'
                      : p.role.name,
                }),
              )}
            </div>
          </div>
        );
      }

      case 'redirect': {
        const victimIdx = na.bitten[0];
        if (victimIdx === undefined || !state.players[victimIdx]) {
          return (
            <div className="space-y-2.5">
              {assignBox}
              <p className="text-xs text-ink-muted">Đêm nay đàn Ma sói chưa chọn nạn nhân.</p>
            </div>
          );
        }
        const left = getAliveCircleNeighbor(state.players, victimIdx, -1);
        const right = getAliveCircleNeighbor(state.players, victimIdx, 1);
        const cands = Array.from(new Set([left, right].filter((x): x is number => x !== null && x !== victimIdx)));
        return (
          <div className="space-y-2.5">
            {assignBox}
            <div className="text-xs text-ink-muted">
              Nạn nhân hiện tại của Sói: <strong className="text-danger">{state.players[victimIdx].name}</strong>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {cands.map((j) =>
                renderPlayerButton(
                  state.players[j],
                  j,
                  na.redirectIdx === j,
                  () => onSetNightAct('redirectIdx', j),
                  { tone: 'safe' },
                ),
              )}
            </div>
          </div>
        );
      }

      case 'seer':
      case 'apprentice':
      case 'aura':
      case 'mystic':
      case 'sorceress': {
        const blocked = r.act === 'apprentice' && state.players.some((p) => p.role.id === 'tientri' && p.alive);
        let resultText = '';
        let resultTone = 'text-safe';

        if (picked !== null && pickedObj) {
          if (r.act === 'mystic') {
            resultText = `Chức năng chính xác của ${pickedObj.name}: ${pickedObj.role.name}.`;
            resultTone = 'text-accent';
          } else if (r.act === 'aura') {
            const hasAura = !['danlang', 'soi', 'nguoilaisoi', 'kebinguyen'].includes(pickedObj.role.id);
            resultText = hasAura
              ? `${pickedObj.name}: GẬT ĐẦU (Có chức năng đặc biệt).`
              : `${pickedObj.name}: LẮC ĐẦU (Dân thường hoặc Sói thường).`;
            resultTone = hasAura ? 'text-accent' : 'text-safe';
          } else if (r.act === 'sorceress') {
            const isSeer = pickedObj.role.id.startsWith('tientri');
            resultText = isSeer
              ? `${pickedObj.name}: GẬT ĐẦU (Chính là Tiên tri).`
              : `${pickedObj.name}: LẮC ĐẦU (Không phải Tiên tri).`;
            resultTone = isSeer ? 'text-danger' : 'text-safe';
          } else {
            const scan = appearsAsWolf(state, picked, preview);
            if (scan.isWolf) {
              resultText = `${pickedObj.name}: GẬT ĐẦU (Là Ma sói).`;
              resultTone = 'text-danger';
            } else if (scan.isVampire) {
              resultText = `${pickedObj.name}: LẮC ĐẦU (Ma cà rồng — không tính là Ma sói).`;
              resultTone = 'text-accent';
            } else {
              resultText = `${pickedObj.name}: LẮC ĐẦU (Người bình thường).`;
              resultTone = 'text-safe';
            }
          }
        }

        return (
          <div className="space-y-2.5">
            {assignBox}
            {blocked ? (
              <p className="text-xs text-ink-muted">Tiên tri chính vẫn còn sống — Tiên tri tập sự chưa kích hoạt.</p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {filteredAlive.map(({ p, idx }) =>
                    renderPlayerButton(p, idx, picked === idx, () => onSetInspect(r.id, idx), {
                      tone: 'accent',
                    }),
                  )}
                </div>
                {resultText && (
                  <div className={`p-3 rounded-xl bg-surface-elevated border border-hairline text-xs font-bold ${resultTone}`}>
                    {resultText}
                  </div>
                )}
              </>
            )}
          </div>
        );
      }

      case 'mentalist': {
        const pair = na.mentalistPair;
        let sameMsg = '';
        if (pair.length === 2) {
          const p1 = state.players[pair[0]];
          const p2 = state.players[pair[1]];
          const same = p1.role.team === p2.role.team && (p1.role.team !== 'third' || p1.role.id === p2.role.id);
          sameMsg = `${p1.name} và ${p2.name}: ${same ? 'GẬT ĐẦU (Cùng phe)' : 'LẮC ĐẦU (Khác phe)'}`;
        }
        return (
          <div className="space-y-2.5">
            {assignBox}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {filteredAlive.map(({ p, idx }) =>
                renderPlayerButton(p, idx, pair.includes(idx), () => onToggleMentalistPair(idx), {
                  tone: 'accent',
                }),
              )}
            </div>
            {sameMsg && (
              <div className="p-3 rounded-xl bg-surface-elevated border border-hairline text-xs font-bold text-ink">
                {sameMsg}
              </div>
            )}
          </div>
        );
      }

      case 'pi': {
        const centerIdx = picked;
        let trio: number[] = [];
        let hasWolf = false;
        if (centerIdx !== null && state.players[centerIdx]) {
          const l = getAliveCircleNeighbor(state.players, centerIdx, -1);
          const rt = getAliveCircleNeighbor(state.players, centerIdx, 1);
          trio = Array.from(new Set([l, centerIdx, rt].filter((x): x is number => x !== null)));
          hasWolf = trio.some((i) => appearsAsWolf(state, i, preview).isWolf);
        }
        return (
          <div className="space-y-2.5">
            {assignBox}
            {state.piUsed ? (
              <p className="text-xs text-accent font-medium">Thám tử đã sử dụng quyền năng duy nhất trong ván này.</p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {filteredAlive.map(({ p, idx }) =>
                    renderPlayerButton(p, idx, centerIdx === idx || trio.includes(idx), () => onSetInspect(r.id, idx), {
                      tone: centerIdx === idx ? 'accent' : 'arcane',
                    }),
                  )}
                </div>
                {trio.length > 0 && (
                  <div className="p-3 rounded-xl bg-surface-elevated border border-hairline text-xs space-y-1">
                    <div className="text-ink-muted">
                      Nhóm 3 người theo vòng tròn: <strong className="text-ink">{trio.map((i) => state.players[i].name).join(' · ')}</strong>
                    </div>
                    <div className={`font-bold ${hasWolf ? 'text-danger' : 'text-safe'}`}>
                      {hasWolf ? 'GẬT ĐẦU — Có ít nhất 1 Ma sói trong nhóm 3 người này.' : 'LẮC ĐẦU — Cả 3 người đều không phải Ma sói.'}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        );
      }

      case 'witch':
        return (
          <div className="space-y-3">
            {assignBox}
            <div className="p-3.5 rounded-xl bg-surface-elevated border border-hairline space-y-2">
              <div className="text-xs font-semibold text-ink">
                Bình cứu (Chỉ tay im lặng vào nạn nhân bị Sói cắn):
              </div>
              {!state.witchHealLeft ? (
                <div className="text-xs text-ink-muted">Đã sử dụng hết bình cứu.</div>
              ) : preview.effectiveBitten.length === 0 ? (
                <div className="text-xs text-ink-muted">Đêm nay không có ai bị Sói cắn.</div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {preview.effectiveBitten.map((bIdx) => {
                    const isH = na.healedIdx === bIdx || (na.healed && na.healedIdx === null && bIdx === preview.effectiveBitten[0]);
                    return (
                      <button
                        key={bIdx}
                        type="button"
                        onClick={() => onSetWitchHeal(bIdx)}
                        className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                          isH ? 'border-emerald-500 bg-safe-soft text-safe' : 'border-hairline bg-surface text-ink'
                        }`}
                      >
                        {isH ? `Đang cứu: ${state.players[bIdx]?.name}` : `Cứu ${state.players[bIdx]?.name}`}
                        {preview.isProtected(bIdx) ? ' (Đã được bảo vệ)' : ''}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-ink">
                Bình độc {state.witchPoisonLeft ? '(Chọn 1 người để loại bỏ)' : '(Đã hết bình độc)'}
              </div>
              {state.witchPoisonLeft && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {filteredAlive.map(({ p, idx }) =>
                    renderPlayerButton(
                      p,
                      idx,
                      na.poisonedIdx === idx,
                      () => onSetNightAct('poisonedIdx', idx),
                      { tone: 'danger' },
                    ),
                  )}
                </div>
              )}
            </div>
          </div>
        );

      case 'mute': {
        const mPick = na.muteMap[r.id] ?? null;
        return (
          <div className="space-y-2.5">
            {assignBox}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {filteredAlive.map(({ p, idx }) =>
                renderPlayerButton(p, idx, mPick === idx, () => onSetMute(r.id, idx), { tone: 'arcane' }),
              )}
            </div>
          </div>
        );
      }

      case 'trouble':
        return (
          <div className="space-y-2.5">
            {assignBox}
            {state.troublemakerLeft ? (
              <button
                type="button"
                onClick={onToggleTrouble}
                className={`px-4 py-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                  na.troubleTriggered
                    ? 'border-red-500 bg-danger-soft text-danger'
                    : 'border-hairline bg-surface-elevated text-ink'
                }`}
              >
                {na.troubleTriggered
                  ? 'Đang bật: Ngày mai cả làng treo cổ 2 lượt'
                  : 'Kích hoạt Treo cổ 2 lượt vào ngày mai (1 lần mỗi ván)'}
              </button>
            ) : (
              <p className="text-xs text-ink-muted">Kẻ phá rối đã dùng hết quyền năng trong ván này.</p>
            )}
          </div>
        );

      case 'charm': {
        const cPick = na.charmMap[r.id] ?? null;
        if (r.id === 'theblob') {
          const blobIdx = state.players.findIndex((p) => p.alive && p.role.id === 'theblob');
          let nextRightIdx: number | null = null;
          if (blobIdx >= 0) {
            const n = state.players.length;
            for (let k = 1; k < n; k++) {
              const j = (blobIdx + k) % n;
              if (state.players[j].alive && !state.players[j].charmedBy.includes('theblob')) {
                nextRightIdx = j;
                break;
              }
            }
          }
          return (
            <div className="space-y-2.5">
              {assignBox}
              {nextRightIdx !== null ? (
                <button
                  type="button"
                  onClick={() => onSetCharm('theblob', nextRightIdx!)}
                  className={`w-full px-4 py-3 rounded-xl border text-xs font-semibold text-left ${
                    cPick === nextRightIdx
                      ? 'border-violet-400 bg-arcane-soft text-ink'
                      : 'border-hairline bg-surface-elevated text-ink'
                  }`}
                >
                  Hợp nhất người sống kế tiếp bên phải: {formatSeat(state.players[nextRightIdx], nextRightIdx)}
                </button>
              ) : (
                <p className="text-xs text-ink-muted">Chưa xác định được mục tiêu hợp lệ bên phải.</p>
              )}
            </div>
          );
        }

        return (
          <div className="space-y-2.5">
            {assignBox}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {filteredAlive
                .filter(({ p }) => p.role.id !== r.id)
                .map(({ p, idx }) =>
                  renderPlayerButton(p, idx, cPick === idx, () => onSetCharm(r.id, idx), {
                    tone: 'arcane',
                    subtitle: p.charmedBy.includes(r.id) ? 'Đã thu phục' : p.role.name,
                  }),
                )}
            </div>
          </div>
        );
      }

      case 'insomniac': {
        const insIdx = state.players.findIndex((p) => p.role.id === 'kematngu' && p.alive);
        let msg = 'Chưa xác định người giữ vai Mất ngủ.';
        if (insIdx >= 0) {
          const lIdx = getAliveCircleNeighbor(state.players, insIdx, -1);
          const rIdx = getAliveCircleNeighbor(state.players, insIdx, 1);
          const lP = lIdx !== null ? state.players[lIdx] : null;
          const rP = rIdx !== null ? state.players[rIdx] : null;
          const woke = didPlayerWakeTonight(state, lP) || didPlayerWakeTonight(state, rP);
          msg = `Hai người sát bên (${lP?.name || '?'} & ${rP?.name || '?'}): ${
            woke ? 'GẬT ĐẦU — Có ít nhất 1 người thức dậy đêm nay.' : 'LẮC ĐẦU — Cả hai đều ngủ yên.'
          }`;
        }
        return (
          <div className="space-y-2.5">
            {assignBox}
            <div className="p-3.5 rounded-xl bg-surface-elevated border border-hairline text-xs font-semibold text-ink">
              {msg}
            </div>
          </div>
        );
      }

      default: {
        const pool =
          r.id === 'frankenstein'
            ? state.players
                .map((p, idx) => ({ p, idx }))
                .filter((x) => !x.p.alive && x.p.role.id !== 'danlang')
            : filteredAlive;

        return (
          <div className="space-y-2.5">
            {assignBox}
            {r.id === 'nuthosan' && !state.huntressArrowLeft ? (
              <p className="text-xs text-ink-muted">Nữ thợ săn đã dùng hết mũi tên duy nhất.</p>
            ) : pool.length === 0 ? (
              <p className="text-xs text-ink-muted">Hiện chưa có mục tiêu hợp lệ.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {pool.map(({ p, idx }) =>
                  renderPlayerButton(p, idx, na.killMap[r.id] === idx, () => onSetKill(r.id, idx), {
                    tone: 'danger',
                  }),
                )}
              </div>
            )}
          </div>
        );
      }
    }
  };

  const renderStepCard = (step: NightStepDef, stepNum: number) => {
    const roleForPortrait = step.roleId ? getRoleById(step.roleId, allRoles) : null;
    const isLocked = Boolean(step.deadWarning && state.dealMode === 'auto' && !unlockedDeadSteps[step.id]);

    return (
      <article key={step.id} className="rounded-2xl bg-surface border border-hairline p-4 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {roleForPortrait && <RolePortrait role={roleForPortrait} size="md" dead={step.deadWarning} />}
            <div className="min-w-0">
              <div className="text-xs text-ink-muted font-tabular">
                Bước {stepNum} / {steps.length}
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-ink truncate">{step.title}</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSpeak(step.say)}
            aria-label="Đọc to lời dẫn Quản trò"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-hairline bg-surface-elevated text-xs font-semibold text-ink hover:border-amber-500/45 shrink-0"
          >
            <Volume2 className="w-3.5 h-3.5 text-accent" />
            <span>Đọc lời dẫn</span>
          </button>
        </div>

        {/* Script to read aloud (clean hairline card, no thick left bar cliché) */}
        <div className="p-4 rounded-xl bg-accent-soft/50 border border-amber-500/25 space-y-1">
          <div className="text-[11px] font-semibold text-accent">Lời dẫn đọc to cho cả bàn</div>
          <p className="text-sm sm:text-base font-semibold text-ink leading-relaxed">“{step.say}”</p>
        </div>

        {/* Private GM Note */}
        <div className="p-3.5 rounded-xl bg-surface-elevated border border-hairline space-y-1">
          <div className="text-[11px] font-semibold text-ink-muted">Ghi chú riêng cho Quản trò</div>
          <p className="text-xs text-ink leading-relaxed">{step.gesture}</p>
        </div>

        {step.deadWarning && state.dealMode === 'auto' && (
          <div className="p-3 rounded-xl bg-danger-soft text-danger text-xs flex items-center justify-between gap-2">
            <span>Vai trò này đã bị loại — hãy giả vờ gọi 3–5 giây để giữ bí mật rồi sang bước tiếp.</span>
            <button
              type="button"
              onClick={() => setUnlockedDeadSteps((prev) => ({ ...prev, [step.id]: !prev[step.id] }))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface text-ink border border-hairline shrink-0"
            >
              {isLocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
              <span>{isLocked ? 'Mở khóa' : 'Khóa lại'}</span>
            </button>
          </div>
        )}

        <div className={isLocked ? 'opacity-40 pointer-events-none select-none' : ''}>
          {renderStepControls(step)}
        </div>
      </article>
    );
  };

  if (state.phase === 'setup') {
    return (
      <div className="rounded-2xl bg-surface border border-hairline p-8 text-center space-y-2">
        <h2 className="font-display text-xl font-bold text-ink">Chưa bắt đầu ván đấu</h2>
        <p className="text-sm text-ink-muted">Hãy chọn bộ bài và bấm Bắt đầu ở mục Thiết lập để vào Đêm 1.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-32 md:pb-8">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">Điều phối Đêm {state.day}</h1>
          <p className="text-xs text-ink-muted mt-0.5">
            {missing.length > 0
              ? `Còn ${missing.length} vai trò bắt buộc chưa chọn mục tiêu`
              : 'Toàn bộ vai trò bắt buộc đã sẵn sàng cho trời sáng'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {state.dealMode === 'physical' && (
            <button
              type="button"
              onClick={onOpenHybridModal}
              className="px-3 py-2 rounded-xl border border-hairline bg-surface text-xs font-semibold text-ink hover:border-amber-500/40"
            >
              Nhập bài giấy
            </button>
          )}
          <button
            type="button"
            onClick={onToggleStepMode}
            className="px-3 py-2 rounded-xl border border-hairline bg-surface text-xs font-semibold text-ink hover:border-amber-500/40"
          >
            {state.stepByStepMode ? 'Xem toàn bộ' : 'Xem từng bước'}
          </button>
          <button
            type="button"
            onClick={onResolveNight}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-white text-xs font-bold hover:opacity-95"
          >
            <Sun className="w-3.5 h-3.5" />
            <span>Trời sáng</span>
          </button>
        </div>
      </div>

      {/* Quick Filter when > 10 alive */}
      {alivePlayers.length > 10 && (
        <div className="relative">
          <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={quickFilter}
            onChange={(e) => setQuickFilter(e.target.value)}
            placeholder="Lọc nhanh theo tên, vai trò hoặc số ghế..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-surface border border-hairline text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-amber-500"
          />
        </div>
      )}

      {/* 2-Column Desktop Step Rail + Active Panel */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Step Timeline Rail (Desktop) */}
        <aside className="hidden lg:block lg:col-span-4 rounded-2xl bg-surface border border-hairline p-3 space-y-1 sticky top-24 max-h-[74vh] overflow-y-auto thin-scroll">
          <div className="px-2.5 py-1.5 text-xs font-semibold text-ink-muted">
            Thứ tự thức dậy ({steps.length} bước)
          </div>
          {steps.map((st, idx) => {
            const active = state.stepByStepMode && idx === safeIdx;
            const roleMissing = missing.some((m) =>
              st.title.toLowerCase().includes(m.stepTitleMatch.toLowerCase()),
            );
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onStepChange(idx)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs transition-colors ${
                  active
                    ? 'bg-accent-soft text-accent font-bold'
                    : 'text-ink-muted hover:text-ink hover:bg-surface-muted'
                }`}
              >
                <span className="truncate">
                  <span className="font-tabular mr-2 opacity-70">{String(idx + 1).padStart(2, '0')}</span>
                  {st.title}
                </span>
                {roleMissing && <span className="text-[10px] text-danger font-semibold shrink-0">Chờ</span>}
              </button>
            );
          })}
        </aside>

        {/* Main Active Step(s) */}
        <div className="lg:col-span-8 space-y-4">
          {state.stepByStepMode ? (
            <>
              {renderStepCard(steps[safeIdx], safeIdx + 1)}

              {/* Desktop inline Prev/Next */}
              <div className="hidden md:flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  disabled={safeIdx === 0}
                  onClick={() => onStepChange(safeIdx - 1)}
                  className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl border border-hairline bg-surface text-sm font-semibold text-ink disabled:opacity-35 hover:border-amber-500/40"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Bước trước</span>
                </button>
                <button
                  type="button"
                  onClick={() => (safeIdx < steps.length - 1 ? onStepChange(safeIdx + 1) : onResolveNight())}
                  className="inline-flex items-center gap-1.5 px-6 py-3 rounded-xl bg-accent text-white text-sm font-bold hover:opacity-95"
                >
                  <span>{safeIdx === steps.length - 1 ? 'Chuyển sang Trời sáng' : 'Bước tiếp theo'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <>
              {steps.map((s, i) => renderStepCard(s, i + 1))}
              <button
                type="button"
                onClick={onResolveNight}
                className="w-full min-h-[48px] py-3 rounded-xl bg-accent text-white font-bold text-sm shadow-md"
              >
                Kết thúc Đêm {state.day} — Trời sáng
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mobile Compact Step Bar right above bottom tab bar */}
      {state.stepByStepMode && (
        <div className="md:hidden fixed left-3 right-3 bottom-16 pb-safe z-30">
          <div className="flex items-center gap-2 p-2 rounded-2xl bg-surface/95 backdrop-blur-md border border-hairline shadow-xl">
            <button
              type="button"
              disabled={safeIdx === 0}
              onClick={() => onStepChange(safeIdx - 1)}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1 rounded-xl bg-surface-muted text-xs font-semibold text-ink disabled:opacity-35"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Trước</span>
            </button>
            <button
              type="button"
              onClick={() => (safeIdx < steps.length - 1 ? onStepChange(safeIdx + 1) : onResolveNight())}
              className="flex-[1.3] min-h-[44px] inline-flex items-center justify-center gap-1 rounded-xl bg-accent text-white text-xs font-bold"
            >
              <span>{safeIdx === steps.length - 1 ? 'Trời sáng' : `Tiếp (${safeIdx + 1}/${steps.length})`}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
