import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Search, Trash2, ArrowLeft, ArrowRight, Pencil } from 'lucide-react';
import { DEFAULT_COMBOS } from '../engine/rolesData';
import { calculateDeckBalance, getTotalDeckRoles } from '../engine/gameEngine';
import type { ComboDef, DealMode, GameState, RoleDef } from '../engine/types';
import { RolePortrait } from './RolePortrait';

interface SetupViewProps {
  state: GameState;
  allRoles: RoleDef[];
  myCombos: ComboDef[];
  linkedPlayerKeys: Set<string>;
  onAddPlayers: (raw: string) => void;
  onMovePlayer: (idx: number, delta: -1 | 1) => void;
  onRemovePlayer: (idx: number) => void;
  onRenamePlayer: (idx: number, newName: string) => void;
  onClearPlayers: () => void;
  onChangeRoleCount: (roleId: string, delta: number) => void;
  onResetRoles: () => void;
  onAutoBalance: () => void;
  onFitRolesToPlayers: () => void;
  onApplyCombo: (combo: ComboDef) => void;
  onDeleteMyCombo: (id: string) => void;
  onOpenSaveCombo: () => void;
  onOpenCustomRole: () => void;
  onChangeDealMode: (mode: DealMode) => void;
  onStartGame: () => void;
  onOpenRoom: () => void;
  roomCode: string | null;
  onlineCount: number;
}

const FACTION_LABEL: Record<string, string> = {
  villager: 'Phe Dân',
  wolf: 'Phe Sói',
  third: 'Phe Thứ 3',
  unknown: 'Ẩn',
};

export const SetupView: React.FC<SetupViewProps> = ({
  state,
  allRoles,
  myCombos,
  linkedPlayerKeys,
  onAddPlayers,
  onMovePlayer,
  onRemovePlayer,
  onRenamePlayer,
  onClearPlayers,
  onChangeRoleCount,
  onResetRoles,
  onAutoBalance,
  onFitRolesToPlayers,
  onApplyCombo,
  onDeleteMyCombo,
  onOpenSaveCombo,
  onOpenCustomRole,
  onChangeDealMode,
  onStartGame,
  onOpenRoom,
  roomCode,
  onlineCount,
}) => {
  const [comboTab, setComboTab] = useState<'popular' | 'famous' | 'chaos' | 'mine'>('popular');
  const [roleFilter, setRoleFilter] = useState<'selected' | 'all' | 'villager' | 'character' | 'wolf' | 'monster'>('all');
  const [roleSearch, setRoleSearch] = useState('');
  const [playerDraft, setPlayerDraft] = useState('');
  const [editingSeatIdx, setEditingSeatIdx] = useState<number | null>(null);
  const [editingSeatName, setEditingSeatName] = useState('');
  const [showDeckGrid, setShowDeckGrid] = useState(true);
  const [previewRole, setPreviewRole] = useState<RoleDef | null>(null);

  useEffect(() => {
    if (!previewRole) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewRole(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewRole]);

  const totalRoles = useMemo(() => getTotalDeckRoles(state.roleCounts), [state.roleCounts]);
  const balanceScore = useMemo(() => calculateDeckBalance(state.roleCounts, allRoles), [state.roleCounts, allRoles]);

  const combosToShow = useMemo(
    () => (comboTab === 'mine' ? myCombos : DEFAULT_COMBOS.filter((c) => c.category === comboTab)),
    [comboTab, myCombos],
  );

  const filteredRoles = useMemo(() => {
    const q = roleSearch.trim().toLowerCase();
    const list = allRoles.filter((r) => {
      const catOk =
        roleFilter === 'all'
          ? true
          : roleFilter === 'selected'
            ? (state.roleCounts[r.id] || 0) > 0
            : r.category === roleFilter;
      const qOk = !q || r.name.toLowerCase().includes(q) || r.desc.toLowerCase().includes(q);
      return catOk && qOk;
    });
    if (roleFilter === 'all' && !q) {
      return [...list].sort((a, b) => {
        const aSel = (state.roleCounts[a.id] || 0) > 0 ? 1 : 0;
        const bSel = (state.roleCounts[b.id] || 0) > 0 ? 1 : 0;
        if (aSel !== bSel) return bSel - aSel;
        const aArt = a.id === 'soi' || a.id === 'tientri' || a.id === 'baove' || a.id === 'phuthuy' || a.id === 'thosan' || a.id === 'macarong' ? 1 : 0;
        const bArt = b.id === 'soi' || b.id === 'tientri' || b.id === 'baove' || b.id === 'phuthuy' || b.id === 'thosan' || b.id === 'macarong' ? 1 : 0;
        return bArt - aArt;
      });
    }
    return list;
  }, [allRoles, roleFilter, roleSearch, state.roleCounts]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerDraft.trim()) return;
    onAddPlayers(playerDraft);
    setPlayerDraft('');
  };

  const commitRename = (idx: number) => {
    if (editingSeatName.trim()) {
      onRenamePlayer(idx, editingSeatName.trim());
    }
    setEditingSeatIdx(null);
    setEditingSeatName('');
  };

  const mismatch = state.players.length >= 5 && totalRoles !== state.players.length;
  const balanceText =
    balanceScore > 0
      ? `+${balanceScore} (Lợi Dân)`
      : balanceScore < 0
        ? `${balanceScore} (Lợi Sói)`
        : '0 (Cân bằng)';

  return (
    <div className="space-y-6 pb-20 md:pb-8">
      {/* Intro Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-ink">Thiết lập ván đấu</h1>
          <p className="text-sm text-ink-muted mt-1">
            Chọn kịch bản, tinh chỉnh bộ bài và sắp xếp vòng tròn chỗ ngồi cho Quản trò.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-ink-muted font-tabular">
          <span>
            Người chơi: <strong className="text-ink">{state.players.length || totalRoles}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Lá bài: <strong className="text-ink">{totalRoles}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span className={Math.abs(balanceScore) <= 3 ? 'text-safe font-semibold' : 'text-accent font-semibold'}>
            Cân bằng {balanceText}
          </span>
        </div>
      </div>

      {/* Desktop 2-Column Split */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Illustrated Role Deck Builder first (above the fold), then Scenarios */}
        <div className="lg:col-span-7 space-y-6">
          {/* Section 1: Role Deck Builder with Illustrated Portraits */}
          <section className="rounded-2xl bg-surface border border-hairline p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowDeckGrid((v) => !v)}
                className="flex items-center gap-2 text-left"
              >
                <h2 className="font-display text-lg font-bold text-ink">1. Bộ bài & Vai trò ({totalRoles})</h2>
                {showDeckGrid ? (
                  <ChevronUp className="w-4 h-4 text-ink-muted" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-ink-muted" />
                )}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onAutoBalance}
                  className="px-2.5 py-1.5 rounded-lg bg-accent-soft text-accent text-xs font-semibold hover:opacity-90 transition-opacity"
                >
                  Tự cân bằng
                </button>
                <button
                  type="button"
                  onClick={onOpenCustomRole}
                  className="px-2.5 py-1.5 rounded-lg border border-hairline text-xs font-semibold text-ink-muted hover:text-ink transition-colors"
                >
                  Tạo vai mới
                </button>
                <button
                  type="button"
                  onClick={onResetRoles}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-danger hover:bg-danger-soft transition-colors"
                >
                  Đặt về 0
                </button>
              </div>
            </div>

            {showDeckGrid && (
              <>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={roleSearch}
                      onChange={(e) => setRoleSearch(e.target.value)}
                      placeholder="Tìm theo tên hoặc kỹ năng vai trò..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-canvas border border-hairline text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['selected', 'Đang chọn'],
                      ['all', 'Tất cả'],
                      ['villager', 'Phe Dân'],
                      ['character', 'Dân Mở rộng'],
                      ['wolf', 'Phe Sói'],
                      ['monster', 'Phe 3 & Đổi phe'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setRoleFilter(id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        roleFilter === id
                          ? 'bg-accent text-white'
                          : 'bg-surface-muted text-ink-muted hover:text-ink'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="grid sm:grid-cols-2 gap-2.5 max-h-[430px] overflow-y-auto thin-scroll pr-1">
                  {filteredRoles.map((role) => {
                    const cnt = state.roleCounts[role.id] || 0;
                    const scoreStr = role.score > 0 ? `+${role.score}` : `${role.score}`;
                    return (
                      <div
                        key={role.id}
                        className={`flex items-center justify-between gap-2.5 p-2.5 rounded-xl border transition-colors ${
                          cnt > 0
                            ? 'border-amber-500/45 bg-accent-soft/50'
                            : 'border-hairline bg-surface-elevated'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setPreviewRole(role)}
                          aria-label={`Xem lá bài ${role.name}`}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left group"
                        >
                          <RolePortrait role={role} size="md" className="group-hover:brightness-110 transition-all" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-ink truncate group-hover:text-accent transition-colors">
                              {role.name}
                            </div>
                            <div className="text-[11px] text-ink-muted flex items-center gap-1.5">
                              <span>{FACTION_LABEL[role.team]}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-tabular">{scoreStr}</span>
                            </div>
                            <p className="text-[11px] text-ink-muted line-clamp-1 mt-0.5">{role.desc}</p>
                          </div>
                        </button>

                        <div className="flex items-center shrink-0 rounded-lg border border-hairline bg-surface overflow-hidden">
                          <button
                            type="button"
                            onClick={() => onChangeRoleCount(role.id, -1)}
                            aria-label={`Giảm số lượng ${role.name}`}
                            className="w-8 h-9 flex items-center justify-center text-sm font-bold text-ink hover:bg-surface-muted"
                          >
                            −
                          </button>
                          <span className="w-7 text-center text-xs font-bold font-tabular text-ink">{cnt}</span>
                          <button
                            type="button"
                            onClick={() => onChangeRoleCount(role.id, 1)}
                            aria-label={`Tăng số lượng ${role.name}`}
                            className="w-8 h-9 flex items-center justify-center text-sm font-bold text-ink hover:bg-surface-muted"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>

          {/* Section 2: Scenarios */}
          <section className="rounded-2xl bg-surface border border-hairline p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">2. Kịch bản gợi ý</h2>
                <p className="text-xs text-ink-muted">Áp dụng nhanh bộ bài tiêu chuẩn với điểm cân bằng gần 0.</p>
              </div>
              <button
                type="button"
                onClick={onOpenSaveCombo}
                className="px-3 py-1.5 rounded-lg border border-hairline bg-surface-elevated text-xs font-semibold text-ink hover:border-amber-500/40 transition-colors"
              >
                Lưu bộ bài hiện tại
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-surface-muted">
              {(
                [
                  ['popular', 'Cơ bản'],
                  ['famous', 'Tiêu chuẩn'],
                  ['chaos', 'Đa phe'],
                  ['mine', `Của tôi (${myCombos.length})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setComboTab(id)}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold whitespace-nowrap truncate transition-colors ${
                    comboTab === id
                      ? 'bg-surface text-ink shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {combosToShow.length === 0 ? (
              <div className="p-6 rounded-xl bg-surface-elevated text-center text-xs text-ink-muted">
                Chưa có kịch bản cá nhân. Tinh chỉnh các vai ở trên rồi bấm "Lưu bộ bài hiện tại".
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {combosToShow.map((c) => {
                  const roleList = Object.entries(c.roles)
                    .filter(([, cnt]) => cnt > 0)
                    .map(([rid, cnt]) => {
                      const r = allRoles.find((x) => x.id === rid);
                      return r ? `${r.name}${cnt > 1 ? ` ×${cnt}` : ''}` : '';
                    })
                    .filter(Boolean);
                  return (
                    <div
                      key={c.id}
                      className="rounded-xl border border-hairline bg-surface-elevated p-3.5 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-bold text-ink leading-snug">{c.name}</h3>
                          {comboTab === 'mine' ? (
                            <button
                              type="button"
                              onClick={() => onDeleteMyCombo(c.id)}
                              aria-label={`Xóa kịch bản ${c.name}`}
                              className="p-1 text-ink-muted hover:text-danger transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <span className="text-[11px] text-ink-muted whitespace-nowrap font-tabular">
                              {c.recPlayers}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-ink-muted leading-relaxed">{c.desc}</p>
                        <p className="text-[11px] text-ink-muted/90 leading-relaxed pt-1 border-t border-hairline">
                          {roleList.join(' · ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onApplyCombo(c)}
                        className="w-full py-2 px-3 rounded-lg bg-surface border border-hairline hover:border-amber-500/50 text-xs font-semibold text-ink transition-colors"
                      >
                        Áp dụng kịch bản
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Seating Order, Deal Mode, Primary Start CTA */}
        <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-24">
          {/* Section 3: Players Seating Ring */}
          <section className="rounded-2xl bg-surface border border-hairline p-4 sm:p-5 space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">
                  3. Danh sách chỗ ngồi ({state.players.length})
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Xếp theo vòng tròn thực tế để Thám tử, Mất ngủ, Yêu tinh và Kẻ đánh bom tính chính xác hai người cạnh bên.
                </p>
              </div>
              {state.players.length > 0 && (
                <button
                  type="button"
                  onClick={onClearPlayers}
                  className="text-xs font-semibold text-danger hover:underline shrink-0"
                >
                  Xóa hết
                </button>
              )}
            </div>

            <form onSubmit={handleAddSubmit} className="flex gap-2">
              <input
                type="text"
                value={playerDraft}
                onChange={(e) => setPlayerDraft(e.target.value)}
                placeholder="Nhập tên, ngăn cách dấu phẩy (VD: An, Bình, Chi)"
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-canvas border border-hairline text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl bg-accent text-white text-xs font-semibold hover:opacity-95 transition-opacity shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm</span>
              </button>
            </form>

            {state.players.length === 0 ? (
              <p className="text-xs text-ink-muted py-3 px-3.5 rounded-xl bg-surface-elevated">
                Trống — Khi bắt đầu, hệ thống tự tạo nhanh Ghế 1..N khớp với bộ bài đã chọn.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-60 overflow-y-auto thin-scroll pr-1">
                {state.players.map((p, idx) => {
                  const linked = linkedPlayerKeys.has(p.name.trim().toLowerCase());
                  const isEditing = editingSeatIdx === idx;
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface-elevated border border-hairline"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="text-xs font-tabular text-ink-muted w-6 shrink-0">#{idx + 1}</span>
                        {isEditing ? (
                          <input
                            autoFocus
                            type="text"
                            value={editingSeatName}
                            maxLength={25}
                            onChange={(e) => setEditingSeatName(e.target.value)}
                            onBlur={() => commitRename(idx)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename(idx);
                              if (e.key === 'Escape') setEditingSeatIdx(null);
                            }}
                            className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-canvas border border-amber-500 text-xs text-ink"
                          />
                        ) : (
                          <div className="min-w-0 flex items-center gap-2">
                            <span className="text-sm font-semibold text-ink truncate">{p.name}</span>
                            {linked && <span className="text-[11px] text-safe shrink-0">Đã nối máy</span>}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onMovePlayer(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Đưa ${p.name} lên trước`}
                          className="p-1.5 rounded-lg text-ink-muted hover:text-ink disabled:opacity-25"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMovePlayer(idx, 1)}
                          disabled={idx === state.players.length - 1}
                          aria-label={`Đưa ${p.name} xuống sau`}
                          className="p-1.5 rounded-lg text-ink-muted hover:text-ink disabled:opacity-25"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSeatIdx(idx);
                            setEditingSeatName(p.name);
                          }}
                          aria-label={`Đổi tên ${p.name}`}
                          className="p-1.5 rounded-lg text-ink-muted hover:text-ink"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemovePlayer(idx)}
                          aria-label={`Xóa ${p.name}`}
                          className="p-1.5 rounded-lg text-ink-muted hover:text-danger"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 4: Deal Mode & Primary CTA */}
          <section className="rounded-2xl bg-surface border border-hairline p-4 sm:p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-ink">4. Chế độ chia bài</h2>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onChangeDealMode('auto')}
                className={`text-left p-3.5 rounded-xl border transition-colors ${
                  state.dealMode === 'auto'
                    ? 'border-amber-500 bg-accent-soft/50'
                    : 'border-hairline bg-surface-elevated hover:border-amber-500/35'
                }`}
              >
                <div className="text-sm font-bold text-ink">Máy chia tự động</div>
                <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                  Xáo ngẫu nhiên, chuyền máy xem bài hoặc phát bí mật qua phòng QR.
                </p>
              </button>

              <button
                type="button"
                onClick={() => onChangeDealMode('physical')}
                className={`text-left p-3.5 rounded-xl border transition-colors ${
                  state.dealMode === 'physical'
                    ? 'border-amber-500 bg-accent-soft/50'
                    : 'border-hairline bg-surface-elevated hover:border-amber-500/35'
                }`}
              >
                <div className="text-sm font-bold text-ink">Bài giấy thực tế</div>
                <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                  Người chơi bốc bài thật; Quản trò gán vai ngay lúc gọi đêm 1.
                </p>
              </button>
            </div>

            {mismatch && (
              <div className="p-3 rounded-xl bg-danger-soft text-danger text-xs flex items-center justify-between gap-2">
                <span>
                  Lệch số lượng: {totalRoles} lá bài / {state.players.length} người chơi.
                </span>
                <button
                  type="button"
                  onClick={onFitRolesToPlayers}
                  className="px-2.5 py-1 rounded-lg bg-danger text-white font-semibold shrink-0"
                >
                  Tự khớp
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onStartGame}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-accent text-white font-bold text-sm hover:opacity-95 active:scale-[0.99] transition-all shadow-md"
            >
              Bắt đầu ván đấu ({Math.max(totalRoles, state.players.length)} người)
            </button>

            <div className="pt-3 border-t border-hairline flex items-center justify-between gap-3 text-xs text-ink-muted">
              <span>
                {roomCode
                  ? `Phòng phụ trợ #${roomCode} đang bật (${onlineCount} máy)`
                  : 'Mở phòng QR phụ trợ (tùy chọn cho người chơi)'}
              </span>
              <button
                type="button"
                onClick={onOpenRoom}
                className="font-semibold text-accent hover:underline shrink-0"
              >
                {roomCode ? 'Xem mã QR' : 'Tạo phòng'}
              </button>
            </div>
          </section>
        </div>
      </div>
      {previewRole && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Lá bài ${previewRole.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewRole(null);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl bg-surface border border-hairline shadow-2xl p-5 flex flex-col items-center text-center space-y-4">
            <RolePortrait role={previewRole} size="card" />
            <div className="space-y-1">
              <div className="flex items-center justify-center gap-2">
                <h3 className="font-display text-xl font-bold text-ink">{previewRole.name}</h3>
                <span className="text-xs font-tabular font-semibold text-accent">
                  {previewRole.score > 0 ? `+${previewRole.score}` : previewRole.score}
                </span>
              </div>
              <div className="text-xs text-ink-muted">{FACTION_LABEL[previewRole.team]}</div>
              <p className="text-xs text-ink-muted leading-relaxed pt-1">{previewRole.desc}</p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewRole(null)}
              className="w-full min-h-[42px] rounded-xl border border-hairline bg-surface-elevated text-xs font-semibold text-ink hover:border-amber-500/45"
            >
              Đóng lá bài
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
