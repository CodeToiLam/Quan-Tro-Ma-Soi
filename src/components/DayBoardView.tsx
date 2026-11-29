import React, { useState } from 'react';
import {
  Bell,
  Eye,
  EyeOff,
  Gavel,
  Moon,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { isRealWolf } from '../engine/gameEngine';
import { formatClock } from '../engine/notifications';
import type { GameState } from '../engine/types';
import { RolePortrait } from './RolePortrait';

interface DayBoardViewProps {
  state: GameState;
  onToggleTimer: () => void;
  onAdjustTimer: (deltaSec: number) => void;
  onSetCustomTimer: (sec: number) => void;
  onAutoTimerByAlive: () => void;
  onAdjustVote: (playerIdx: number, delta: number) => void;
  onOpenDefense: (playerIdx: number) => void;
  onResolveDayVotes: () => void;
  onDirectHang: (playerIdx: number) => void;
  onRevivePlayer: (playerIdx: number) => void;
  onEditPlayer: (playerIdx: number) => void;
  onStartNextNight: () => void;
  onTogglePrivacy: () => void;
  onOpenPassPlay: () => void;
  onOpenHybridClaim: () => void;
  onDrawEvent: () => void;
  onOpenNotifications: () => void;
  onRestartGame: () => void;
}

export const DayBoardView: React.FC<DayBoardViewProps> = ({
  state,
  onToggleTimer,
  onAdjustTimer,
  onSetCustomTimer,
  onAutoTimerByAlive,
  onAdjustVote,
  onOpenDefense,
  onResolveDayVotes,
  onDirectHang,
  onRevivePlayer,
  onEditPlayer,
  onStartNextNight,
  onTogglePrivacy,
  onOpenPassPlay,
  onOpenHybridClaim,
  onDrawEvent,
  onOpenNotifications,
  onRestartGame,
}) => {
  const [customSec, setCustomSec] = useState(String(state.timerTotal));

  const aliveCount = state.players.filter((p) => p.alive).length;
  const wolvesAlive = state.players.filter((p) => p.alive && isRealWolf(p)).length;
  const maxVotes = Math.max(0, ...state.players.filter((p) => p.alive).map((p) => p.votes));
  const timerPct = state.timerTotal > 0 ? Math.min(100, Math.max(0, (state.timerRemain / state.timerTotal) * 100)) : 0;

  let guideText = 'Đọc kết quả đêm qua, sau đó bắt đầu đồng hồ thảo luận cho cả làng.';
  if (state.phase === 'ended') {
    guideText = `${state.winnerTitle || 'Ván đấu đã kết thúc'}. Bấm Ván mới để chia lại bộ bài.`;
  } else if (state.phase === 'night') {
    guideText = 'Hiện đang ở giai đoạn Ban đêm. Chuyển sang mục Ban đêm để tiếp tục điều phối.';
  } else if (state.hangingsLeftToday <= 0) {
    guideText = 'Đã hoàn tất lượt treo cổ hôm nay. Chuyển sang Đêm tiếp theo để cả làng đi ngủ.';
  } else if (maxVotes >= 2) {
    guideText = 'Đã có người đủ phiếu nghi ngờ — bấm Đưa lên biện hộ để bắt đầu 30 giây bào chữa.';
  } else if (state.timerRunning) {
    guideText = 'Đang thảo luận: bấm (+) trên thẻ người chơi bị nghi ngờ để ghi nhận phiếu bầu.';
  }

  if (state.players.length === 0) {
    return (
      <div className="rounded-2xl bg-surface border border-hairline p-8 text-center space-y-2">
        <h2 className="font-display text-xl font-bold text-ink">Bàn chơi chưa được khởi tạo</h2>
        <p className="text-sm text-ink-muted">Hãy thiết lập bộ bài và bắt đầu ván đấu ở mục Thiết lập.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20 md:pb-8">
      {/* Top Bar: Day Title + Core Stats */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-ink">
            {state.phase === 'ended' ? 'Tổng kết ván đấu' : `Bàn chơi — Ngày ${state.day}`}
          </h1>
          <p className="text-sm text-ink-muted mt-1">{guideText}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-ink-muted font-tabular">
          <span>
            Còn sống: <strong className="text-safe">{aliveCount}</strong> / {state.players.length}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Ma sói: <strong className="text-danger">{wolvesAlive}</strong>
          </span>
          {state.doubleHangingToday && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-danger font-semibold">
                Treo cổ 2 lượt (còn {state.hangingsLeftToday})
              </span>
            </>
          )}
        </div>
      </div>

      {/* Desktop 2-Column Layout: Left Controls & Timer, Right Player Grid */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left Control Panel */}
        <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-24">
          {/* Discussion Timer Card */}
          <section className="rounded-2xl bg-surface border border-hairline p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink-muted">Đồng hồ thảo luận</span>
              <span className="text-xs text-ink-muted">
                {state.timerRunning ? 'Đang chạy' : state.timerRemain <= 0 ? 'Hết giờ' : 'Tạm dừng'}
              </span>
            </div>

            <div
              className={`font-tabular text-4xl sm:text-5xl font-bold tracking-tight ${
                state.timerRemain <= 30 ? 'text-danger' : 'text-accent'
              }`}
            >
              {formatClock(state.timerRemain)}
            </div>

            <div className="w-full h-2 rounded-full bg-surface-muted overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  state.timerRemain <= 30 ? 'bg-danger' : 'bg-accent'
                }`}
                style={{ width: `${timerPct}%` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={onToggleTimer}
                className="col-span-3 sm:col-span-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent text-white text-xs font-bold hover:opacity-95"
              >
                {state.timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{state.timerRunning ? 'Dừng' : 'Chạy'}</span>
              </button>
              <button
                type="button"
                onClick={() => onAdjustTimer(-30)}
                className="min-h-[44px] rounded-xl border border-hairline bg-surface-elevated text-xs font-semibold text-ink hover:border-amber-500/40 font-tabular"
              >
                −30s
              </button>
              <button
                type="button"
                onClick={() => onAdjustTimer(30)}
                className="min-h-[44px] rounded-xl border border-hairline bg-surface-elevated text-xs font-semibold text-ink hover:border-amber-500/40 font-tabular"
              >
                +30s
              </button>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="number"
                aria-label="Số giây thảo luận tùy chỉnh"
                value={customSec}
                min={10}
                step={10}
                onChange={(e) => setCustomSec(e.target.value)}
                className="w-20 px-2.5 py-2 rounded-xl bg-canvas border border-hairline text-xs font-tabular text-center text-ink"
              />
              <button
                type="button"
                onClick={() => onSetCustomTimer(Number(customSec) || 120)}
                className="px-3 py-2 rounded-xl border border-hairline bg-surface-elevated text-xs font-semibold text-ink hover:border-amber-500/40"
              >
                Đặt giây
              </button>
              <button
                type="button"
                onClick={onAutoTimerByAlive}
                className="flex-1 px-2.5 py-2 rounded-xl text-xs font-semibold text-accent bg-accent-soft hover:opacity-90 truncate"
              >
                Theo người sống
              </button>
            </div>
          </section>

          {/* Primary Phase Actions */}
          <section className="rounded-2xl bg-surface border border-hairline p-4 space-y-2.5">
            <button
              type="button"
              disabled={state.phase !== 'day'}
              onClick={onResolveDayVotes}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-danger text-white text-sm font-bold disabled:opacity-35 hover:opacity-95"
            >
              <Gavel className="w-4 h-4" />
              <span>Đưa lên biện hộ</span>
            </button>
            <button
              type="button"
              disabled={state.phase === 'ended'}
              onClick={onStartNextNight}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-white text-sm font-bold disabled:opacity-35 hover:opacity-95"
            >
              <Moon className="w-4 h-4" />
              <span>Vào Đêm tiếp theo</span>
            </button>
          </section>

          {/* GM Secondary Utilities */}
          <section className="rounded-2xl bg-surface border border-hairline p-4 space-y-2.5">
            <div className="text-xs font-semibold text-ink-muted">Tiện ích Quản trò</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onTogglePrivacy}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-hairline bg-surface-elevated text-xs font-semibold text-ink hover:border-amber-500/40"
              >
                {state.hideBoardRoles ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{state.hideBoardRoles ? 'Hiện vai' : 'Ẩn vai'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenNotifications}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-hairline bg-surface-elevated text-xs font-semibold text-ink hover:border-amber-500/40"
              >
                <Bell className="w-3.5 h-3.5 text-accent" />
                <span>Gửi thông báo</span>
              </button>
              <button
                type="button"
                onClick={onOpenPassPlay}
                className="min-h-[42px] px-3 py-2 rounded-xl border border-hairline bg-surface-elevated text-xs font-semibold text-ink hover:border-amber-500/40"
              >
                Chuyền máy
              </button>
              <button
                type="button"
                onClick={onOpenHybridClaim}
                className="min-h-[42px] px-3 py-2 rounded-xl border border-hairline bg-surface-elevated text-xs font-semibold text-ink hover:border-amber-500/40"
              >
                Nhập bài giấy
              </button>
              <button
                type="button"
                onClick={onDrawEvent}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-hairline bg-surface-elevated text-xs font-semibold text-ink hover:border-amber-500/40"
              >
                <Sparkles className="w-3.5 h-3.5 text-accent" />
                <span>Rút cổ vật</span>
              </button>
              <button
                type="button"
                onClick={onRestartGame}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-hairline bg-surface-elevated text-xs font-semibold text-safe hover:border-emerald-500/40"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Ván mới</span>
              </button>
            </div>
          </section>
        </aside>

        {/* Right Player Cards Grid */}
        <div className="lg:col-span-8 grid sm:grid-cols-2 gap-3">
          {state.players.map((p, idx) => {
            const seatLabel = p.name.startsWith('Ghế ') ? p.name : `#${idx + 1} ${p.name}`;
            const statusBits: string[] = [];
            if (p.mayor) statusBits.push('Thị trưởng ×2');
            if (p.lover) statusBits.push('Cặp đôi');
            if (p.exiled) statusBits.push('Rời làng');
            if (p.muted) statusBits.push('Bị câm');
            if (state.mummyLinkedIdx === idx) statusBits.push('Theo Xác ướp');
            if (p.charmedBy.includes('dracula')) statusBits.push('Vợ Dracula');
            if (p.charmedBy.includes('theblob')) statusBits.push('Chất nhầy');
            if (p.charmedBy.includes('kethoisao')) statusBits.push('Giáo phái');
            if (p.charmedBy.includes('zombie')) statusBits.push('Mất não');

            return (
              <div
                key={p.id}
                className={`rounded-2xl bg-surface border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                  !p.alive
                    ? 'border-hairline opacity-60'
                    : p.votes > 0
                      ? 'border-red-500/50'
                      : 'border-hairline'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <RolePortrait
                      role={p.role}
                      size="md"
                      dead={!p.alive}
                      blurred={p.alive && state.hideBoardRoles}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-ink truncate">{seatLabel}</div>
                      <div
                        className={`text-xs text-ink-muted truncate ${
                          p.alive && state.hideBoardRoles ? 'privacy-blur' : ''
                        }`}
                      >
                        {p.role.name}
                        {p.note ? ` · ${p.note}` : ''}
                      </div>
                      {statusBits.length > 0 && (
                        <div className="text-[11px] text-accent font-medium mt-0.5 truncate">
                          {statusBits.join(' · ')}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditPlayer(idx)}
                      aria-label={`Chỉnh sửa ${p.name}`}
                      className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-muted"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {p.alive ? (
                      <span
                        className={`text-xs font-bold font-tabular px-2 py-1 rounded-lg ${
                          p.votes > 0 ? 'bg-danger-soft text-danger' : 'text-ink-muted'
                        }`}
                      >
                        {p.votes} phiếu
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onRevivePlayer(idx)}
                        className="px-2.5 py-1 rounded-lg border border-emerald-500/40 text-safe text-xs font-semibold hover:bg-safe-soft"
                      >
                        Hồi sinh
                      </button>
                    )}
                  </div>
                </div>

                {p.alive && (
                  <div className="flex items-center gap-2 pt-1 border-t border-hairline">
                    <div className="flex items-center rounded-xl border border-hairline bg-surface-elevated overflow-hidden">
                      <button
                        type="button"
                        onClick={() => onAdjustVote(idx, -1)}
                        aria-label={`Giảm phiếu cho ${p.name}`}
                        className="w-9 h-10 flex items-center justify-center text-sm font-bold text-ink hover:bg-surface-muted"
                      >
                        −
                      </button>
                      <span className="w-8 text-center text-xs font-bold font-tabular text-ink">{p.votes}</span>
                      <button
                        type="button"
                        onClick={() => onAdjustVote(idx, 1)}
                        aria-label={`Tăng phiếu cho ${p.name}`}
                        className="w-9 h-10 flex items-center justify-center text-sm font-bold text-ink hover:bg-surface-muted"
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenDefense(idx)}
                      className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-accent-soft text-accent text-xs font-semibold hover:opacity-90"
                    >
                      Biện hộ
                    </button>

                    <button
                      type="button"
                      onClick={() => onDirectHang(idx)}
                      className="min-h-[40px] px-3 py-2 rounded-xl border border-red-500/35 text-danger text-xs font-semibold hover:bg-danger-soft"
                    >
                      Treo cổ
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
