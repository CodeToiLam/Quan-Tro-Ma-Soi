import React, { useEffect, useState } from 'react';
import { Copy, Pause, Play, RotateCcw, Search, Volume2, X } from 'lucide-react';
import { formatClock } from '../engine/notifications';
import type {
  AnnouncementItem,
  DefenseState,
  Faction,
  GameState,
  Player,
  RoleDef,
} from '../engine/types';
import { RolePortrait } from './RolePortrait';

const ModalShell: React.FC<{
  open: boolean;
  onClose?: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidth = 'sm:max-w-lg', children }) => {
  useEffect(() => {
    if (!open || !onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (onClose && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} rounded-t-3xl sm:rounded-2xl bg-surface border border-hairline shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden`}
      >
        <div className="px-5 py-4 border-b border-hairline flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-ink truncate">{title}</h2>
            {subtitle && <p className="text-xs text-ink-muted mt-0.5">{subtitle}</p>}
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={`Đóng ${title}`}
              className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-muted shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
        <div className="p-5 overflow-y-auto thin-scroll">{children}</div>
      </div>
    </div>
  );
};

/* 1. Confirm Dialog (replaces window.confirm) */
export const ConfirmModal: React.FC<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  open,
  title,
  message,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  danger = false,
  onConfirm,
  onCancel,
}) => (
  <ModalShell open={open} onClose={onCancel} title={title} maxWidth="sm:max-w-md">
    <div className="space-y-5">
      <p className="text-sm text-ink-muted whitespace-pre-line leading-relaxed">{message}</p>
      <div className="flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[42px] px-4 py-2 rounded-xl border border-hairline text-xs font-semibold text-ink hover:bg-surface-muted"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`min-h-[42px] px-5 py-2 rounded-xl text-white text-xs font-bold ${
            danger ? 'bg-danger' : 'bg-accent'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  </ModalShell>
);

/* 2. Dawn / Phase Announcement Modal */
export const AnnouncementModal: React.FC<{
  item: AnnouncementItem | null;
  onSpeak: (text: string) => void;
  onClose: () => void;
}> = ({ item, onSpeak, onClose }) => (
  <ModalShell open={Boolean(item)} onClose={onClose} title={item?.title || 'Thông báo'} maxWidth="sm:max-w-md">
    {item && (
      <div className="space-y-5">
        <p className="text-sm text-ink leading-relaxed">{item.body}</p>
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => onSpeak(item.speech)}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-hairline bg-surface-elevated text-xs font-semibold text-ink"
          >
            <Volume2 className="w-4 h-4 text-accent" />
            <span>Đọc to</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-accent text-white text-xs font-bold"
          >
            Tiếp tục
          </button>
        </div>
      </div>
    )}
  </ModalShell>
);

/* 3. Defense & Verdict Modal */
export const DefenseModal: React.FC<{
  defense: DefenseState;
  players: Player[];
  running: boolean;
  onToggleTimer: () => void;
  onResetTimer: () => void;
  onAdjustVerdict: (type: 'kill' | 'save', delta: number) => void;
  onConfirmVerdict: () => void;
  onMartyrSacrifice: () => void;
  onCancel: () => void;
}> = ({
  defense,
  players,
  running,
  onToggleTimer,
  onResetTimer,
  onAdjustVerdict,
  onConfirmVerdict,
  onMartyrSacrifice,
  onCancel,
}) => {
  const target = defense.targetIdx !== null ? players[defense.targetIdx] : null;
  if (!defense.active || !target) return null;

  const hasMartyr = players.some((x, idx) => x.alive && x.role.id === 'ketudao' && idx !== defense.targetIdx);
  const specialReminders: string[] = [];
  players.forEach((x, idx) => {
    if (!x.alive || idx === defense.targetIdx) return;
    if (x.role.id === 'danngoc') specialReminders.push(`${x.name} (Thằng ngốc: bắt buộc bỏ phiếu Treo cổ)`);
    if (x.role.id === 'yeuhoabinh') specialReminders.push(`${x.name} (Yêu hòa bình: bắt buộc bỏ phiếu Tha mạng)`);
  });

  const pct = defense.duration > 0 ? Math.min(100, (defense.remain / defense.duration) * 100) : 0;

  return (
    <ModalShell
      open={defense.active}
      onClose={onCancel}
      title="Phiên biện hộ sinh tử"
      subtitle={
        target.role.id === 'kecuopthoigian'
          ? 'Kẻ cướp thời gian được 60 giây biện hộ'
          : 'Thời gian bào chữa tiêu chuẩn 30 giây'
      }
      maxWidth="sm:max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-surface-elevated border border-hairline">
          <RolePortrait role={target.role} size="lg" />
          <div className="min-w-0">
            <div className="font-display text-lg font-bold text-ink truncate">{target.name}</div>
            <div className="text-xs text-ink-muted">{target.role.name}</div>
          </div>
        </div>

        {specialReminders.length > 0 && (
          <div className="p-3 rounded-xl bg-accent-soft text-accent text-xs leading-relaxed">
            Nhắc Quản trò: {specialReminders.join(' · ')}
          </div>
        )}

        {/* Defense Countdown */}
        <div className="p-4 rounded-xl bg-surface-elevated border border-hairline text-center space-y-2.5">
          <div className="font-tabular text-4xl font-bold text-accent">{formatClock(defense.remain)}</div>
          <div className="w-full h-2 rounded-full bg-surface-muted overflow-hidden">
            <div className="h-full bg-accent transition-all duration-300" style={{ width: `${pct}%` }} />
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={onToggleTimer}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-white text-xs font-bold"
            >
              {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{running ? 'Tạm dừng' : 'Tiếp tục'}</span>
            </button>
            <button
              type="button"
              onClick={onResetTimer}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-hairline bg-surface text-xs font-semibold text-ink"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Đặt lại</span>
            </button>
          </div>
        </div>

        {/* Verdict Counters */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 rounded-xl border border-red-500/35 bg-danger-soft/50 text-center space-y-2">
            <div className="text-xs font-bold text-danger">Phiếu Treo cổ</div>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onAdjustVerdict('kill', -1)}
                aria-label="Giảm phiếu treo cổ"
                className="w-9 h-9 rounded-lg bg-surface border border-hairline font-bold text-ink"
              >
                −
              </button>
              <span className="w-8 font-tabular text-xl font-bold text-danger">{defense.killCnt}</span>
              <button
                type="button"
                onClick={() => onAdjustVerdict('kill', 1)}
                aria-label="Tăng phiếu treo cổ"
                className="w-9 h-9 rounded-lg bg-danger text-white font-bold"
              >
                +
              </button>
            </div>
          </div>

          <div className="p-3 rounded-xl border border-emerald-500/35 bg-safe-soft/50 text-center space-y-2">
            <div className="text-xs font-bold text-safe">Phiếu Tha mạng</div>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onAdjustVerdict('save', -1)}
                aria-label="Giảm phiếu tha mạng"
                className="w-9 h-9 rounded-lg bg-surface border border-hairline font-bold text-ink"
              >
                −
              </button>
              <span className="w-8 font-tabular text-xl font-bold text-safe">{defense.saveCnt}</span>
              <button
                type="button"
                onClick={() => onAdjustVerdict('save', 1)}
                aria-label="Tăng phiếu tha mạng"
                className="w-9 h-9 rounded-lg bg-safe text-white font-bold"
              >
                +
              </button>
            </div>
          </div>
        </div>

        {hasMartyr && (
          <button
            type="button"
            onClick={onMartyrSacrifice}
            className="w-full py-2.5 px-3 rounded-xl border border-violet-400/45 bg-arcane-soft text-arcane text-xs font-semibold"
          >
            Thiếu nữ đứng ra hy sinh chịu treo cổ thay thế
          </button>
        )}

        <button
          type="button"
          onClick={onConfirmVerdict}
          className="w-full min-h-[46px] rounded-xl bg-accent text-white text-sm font-bold"
        >
          Chốt phán quyết ({defense.killCnt > defense.saveCnt ? 'Treo cổ' : 'Tha mạng'})
        </button>
      </div>
    </ModalShell>
  );
};

/* 4. Hunter Shoot Modal */
export const HunterModal: React.FC<{
  hunterName: string | null;
  players: Player[];
  onShoot: (targetIdx: number | null) => void;
}> = ({ hunterName, players, onShoot }) => (
  <ModalShell
    open={Boolean(hunterName)}
    title="Thợ săn nổ súng"
    subtitle={hunterName ? `Thợ săn ${hunterName} vừa thiệt mạng — chọn 1 người bị bắn kéo theo.` : ''}
  >
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 max-h-72 overflow-y-auto thin-scroll pr-1">
        {players.map((p, idx) =>
          p.alive ? (
            <button
              key={p.id}
              type="button"
              onClick={() => onShoot(idx)}
              className="flex items-center gap-2.5 p-2.5 rounded-xl border border-red-500/35 bg-surface-elevated hover:bg-danger-soft text-left"
            >
              <RolePortrait role={p.role} size="xs" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-ink truncate">{p.name}</div>
                <div className="text-[11px] text-ink-muted truncate">{p.role.name}</div>
              </div>
            </button>
          ) : null,
        )}
      </div>
      <button
        type="button"
        onClick={() => onShoot(null)}
        className="w-full py-2.5 rounded-xl border border-hairline text-xs font-semibold text-ink-muted hover:text-ink"
      >
        Bắn lên trời (Không kéo theo ai)
      </button>
    </div>
  </ModalShell>
);

/* 5. Shuffle Deal Modal */
export const ShuffleModal: React.FC<{
  open: boolean;
  players: Player[];
  allRoles: RoleDef[];
  roleCounts: Record<string, number>;
  onOpenPassPlay: () => void;
  onStartNight: () => void;
}> = ({ open, players, allRoles, roleCounts, onOpenPassPlay, onStartNight }) => {
  const [step, setStep] = useState(0);
  const [previewRole, setPreviewRole] = useState<RoleDef>(allRoles[0]);

  useEffect(() => {
    if (!open) return;
    const pool = allRoles.filter((r) => (roleCounts[r.id] || 0) > 0);
    setStep(0);
    let cur = 0;
    const iv = window.setInterval(() => {
      cur += 1;
      setStep(cur);
      if (pool.length > 0) {
        setPreviewRole(pool[Math.floor(Math.random() * pool.length)]);
      }
      if (cur >= 16) {
        window.clearInterval(iv);
      }
    }, 75);
    return () => window.clearInterval(iv);
  }, [open, allRoles, roleCounts]);

  const done = step >= 16;

  return (
    <ModalShell open={open} onClose={done ? onStartNight : undefined} title="Đang chia bài ngẫu nhiên" maxWidth="sm:max-w-md">
      <div className="text-center space-y-5">
        <div
          className={`p-6 rounded-2xl bg-surface-elevated border border-hairline flex flex-col items-center gap-3 ${
            done ? '' : 'animate-shuffle'
          }`}
        >
          <RolePortrait role={previewRole} size="xl" />
          <div className="font-display text-lg font-bold text-ink">
            {done ? `Đã chia xong ${players.length} lá bài` : previewRole.name}
          </div>
          <p className="text-xs text-ink-muted">
            {done
              ? 'Mỗi người chơi đã được gán một vai trò ngẫu nhiên bí mật.'
              : `Đang phân bổ bài cho ${players[step % Math.max(1, players.length)]?.name || 'người chơi'}...`}
          </p>
        </div>

        <div className="w-full h-2 rounded-full bg-surface-muted overflow-hidden">
          <div
            className="h-full bg-accent transition-all duration-100"
            style={{ width: `${Math.min(100, Math.round((step / 16) * 100))}%` }}
          />
        </div>

        {done && (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenPassPlay}
              className="min-h-[44px] rounded-xl border border-hairline bg-surface-elevated text-xs font-semibold text-ink"
            >
              Chuyền máy xem bài
            </button>
            <button
              type="button"
              onClick={onStartNight}
              className="min-h-[44px] rounded-xl bg-accent text-white text-xs font-bold"
            >
              Vào Đêm 1 ngay
            </button>
          </div>
        )}
      </div>
    </ModalShell>
  );
};

/* 6. Pass & Play Modal */
export const PassPlayModal: React.FC<{
  open: boolean;
  players: Player[];
  onClose: () => void;
}> = ({ open, players, onClose }) => {
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (open) {
      setIdx(0);
      setRevealed(false);
    }
  }, [open]);

  if (!open || players.length === 0) return null;
  const current = players[idx % players.length];

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={`${current.name} (${idx + 1}/${players.length})`}
      subtitle="Đưa máy cho đúng người chơi rồi chạm Lật bài"
      maxWidth="sm:max-w-md"
    >
      <div className="text-center space-y-5">
        <div className="p-6 rounded-2xl bg-surface-elevated border border-hairline min-h-[220px] flex flex-col items-center justify-center gap-3">
          <RolePortrait
            role={revealed ? current.role : { id: 'hidden', name: 'Đang úp', team: 'unknown', artKey: 'hidden' }}
            size="xl"
          />
          <div className="font-display text-xl font-bold text-ink">
            {revealed ? current.role.name : 'Lá bài đang úp'}
          </div>
          <p className="text-xs text-ink-muted max-w-xs leading-relaxed">
            {revealed ? current.role.desc : 'Nhấn "Lật bài" để xem vai trò bí mật của bạn.'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setRevealed((v) => !v)}
            className="min-h-[46px] rounded-xl border border-amber-500/45 bg-accent-soft text-accent text-xs font-bold"
          >
            {revealed ? 'Úp bài lại' : 'Lật bài'}
          </button>
          <button
            type="button"
            onClick={() => {
              setRevealed(false);
              setIdx((v) => (v + 1) % players.length);
            }}
            className="min-h-[46px] rounded-xl bg-accent text-white text-xs font-bold"
          >
            Người tiếp theo
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

/* 7. Hybrid Physical Claim Modal */
export const HybridClaimModal: React.FC<{
  open: boolean;
  state: GameState;
  allRoles: RoleDef[];
  onClaim: (playerIdx: number, roleId: string) => void;
  onClose: () => void;
}> = ({ open, state, allRoles, onClaim, onClose }) => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  if (!open || state.players.length === 0) return null;

  const safeIdx = Math.min(selectedIdx, state.players.length - 1);
  const curP = state.players[safeIdx];
  const deckRoles = allRoles.filter((r) => (state.roleCounts[r.id] || 0) > 0 || r.id === 'danlang');
  const assignedCount = state.players.filter((p) => p.assigned).length;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Khai báo bài giấy thực tế"
      subtitle={`Tiến độ: ${assignedCount}/${state.players.length} người đã gán vai`}
      maxWidth="sm:max-w-xl"
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="hybrid-seat-select" className="text-xs font-semibold text-ink">
            1. Chọn ghế người chơi
          </label>
          <select
            id="hybrid-seat-select"
            value={safeIdx}
            onChange={(e) => setSelectedIdx(Number(e.target.value))}
            className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-hairline text-sm font-semibold text-ink"
          >
            {state.players.map((p, idx) => (
              <option key={p.id} value={idx}>
                #{idx + 1} {p.name} — {p.assigned ? p.role.name : 'Chưa gán'}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-ink">2. Chạm vào vai trò tương ứng</div>
          <div className="grid grid-cols-2 gap-2 max-h-72 overflow-y-auto thin-scroll pr-1">
            {deckRoles.map((r) => {
              const curCnt = state.players.filter((p) => p.assigned && p.role.id === r.id).length;
              const maxCnt = state.roleCounts[r.id] || 0;
              const isSelected = curP.assigned && curP.role.id === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onClaim(safeIdx, r.id)}
                  className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors ${
                    isSelected
                      ? 'border-amber-500 bg-accent-soft text-ink'
                      : 'border-hairline bg-surface-elevated text-ink hover:border-amber-500/40'
                  }`}
                >
                  <RolePortrait role={r} size="xs" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{r.name}</div>
                    <div className="text-[11px] text-ink-muted font-tabular">
                      Đã gán: {curCnt}/{maxCnt}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </ModalShell>
  );
};

/* 8. Room QR & Companion Modal */
export const RoomModal: React.FC<{
  open: boolean;
  initialTab?: 'host' | 'join';
  roomCode: string | null;
  connected: boolean;
  onlineCount: number;
  totalPlayers: number;
  onCreateRoom: () => void;
  onCloseRoom: () => void;
  onCopyLink: () => void;
  onJoinRoom: (code: string, name: string) => void;
  onClose: () => void;
}> = ({
  open,
  initialTab = 'host',
  roomCode,
  connected,
  onlineCount,
  totalPlayers,
  onCreateRoom,
  onCloseRoom,
  onCopyLink,
  onJoinRoom,
  onClose,
}) => {
  const [tab, setTab] = useState<'host' | 'join'>(initialTab);
  const [joinCode, setJoinCode] = useState('');
  const [joinName, setJoinName] = useState(() => {
    try {
      return localStorage.getItem('ww_v3_nickname') || '';
    } catch {
      return '';
    }
  });

  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!roomCode) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(roomCode)}`;
    import('qrcode')
      .then((mod) => {
        const api = mod.default || mod;
        return api.toString(url, {
          type: 'svg',
          width: 220,
          margin: 1,
          color: { dark: '#111827', light: '#ffffff' },
        });
      })
      .then((svg) => {
        if (!cancelled) {
          setQrDataUrl(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
        }
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [roomCode]);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim() || !joinName.trim()) return;
    try {
      localStorage.setItem('ww_v3_nickname', joinName.trim());
    } catch {
      // ignore
    }
    onJoinRoom(joinCode.trim().toUpperCase(), joinName.trim());
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Kết nối bàn chơi (Phụ trợ)"
      subtitle="Quản trò vận hành offline độc lập; chỉ mở phòng khi người chơi muốn xem bài hoặc bỏ phiếu trên máy riêng."
      maxWidth="sm:max-w-md"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-muted">
          <button
            type="button"
            onClick={() => setTab('host')}
            className={`py-2 rounded-lg text-xs font-semibold ${
              tab === 'host' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'
            }`}
          >
            Quản trò mở phòng
          </button>
          <button
            type="button"
            onClick={() => setTab('join')}
            className={`py-2 rounded-lg text-xs font-semibold ${
              tab === 'join' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'
            }`}
          >
            Người chơi vào bàn
          </button>
        </div>

        {tab === 'host' ? (
          <div className="p-4 rounded-2xl bg-surface-elevated border border-hairline text-center space-y-3">
            <div className="text-xs text-ink-muted">Mã phòng hiện tại</div>
            <div className="font-tabular text-4xl font-bold tracking-widest text-accent">
              {roomCode || '-----'}
            </div>

            {qrDataUrl && (
              <div className="flex justify-center py-1">
                <img
                  src={qrDataUrl}
                  alt={`Mã QR vào phòng ${roomCode}`}
                  referrerPolicy="no-referrer"
                  className="w-44 h-44 rounded-xl border-4 border-white bg-white"
                />
              </div>
            )}

            <div className="text-xs text-ink-muted">
              {roomCode
                ? connected
                  ? `Phòng #${roomCode} trực tuyến · ${onlineCount}/${Math.max(totalPlayers, onlineCount)} máy đã kết nối`
                  : 'Đang thiết lập kết nối WebSocket...'
                : 'Chưa mở phòng. Bấm Tạo mã phòng khi cần kết nối người chơi.'}
            </div>

            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={onCreateRoom}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-accent text-white text-xs font-bold"
              >
                {roomCode ? 'Tạo mã mới' : 'Mở phòng QR'}
              </button>
              {roomCode && (
                <>
                  <button
                    type="button"
                    onClick={onCopyLink}
                    className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-hairline bg-surface text-xs font-semibold text-ink"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Sao chép link</span>
                  </button>
                  <button
                    type="button"
                    onClick={onCloseRoom}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl border border-red-500/40 text-danger text-xs font-semibold"
                  >
                    Đóng phòng
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleJoin} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="join-name-input" className="text-xs font-semibold text-ink">
                Tên của bạn
              </label>
              <input
                id="join-name-input"
                type="text"
                maxLength={20}
                value={joinName}
                onChange={(e) => setJoinName(e.target.value)}
                placeholder="VD: Minh, Lan, Hùng..."
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-hairline text-sm text-ink"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="join-code-input" className="text-xs font-semibold text-ink">
                Mã phòng (5 chữ số)
              </label>
              <input
                id="join-code-input"
                type="text"
                maxLength={8}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="VD: 48291"
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-hairline text-center font-tabular text-lg font-bold tracking-widest text-ink"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[46px] rounded-xl bg-accent text-white text-sm font-bold"
            >
              Vào bàn chơi
            </button>
          </form>
        )}
      </div>
    </ModalShell>
  );
};

/* 9. Role Encyclopedia Wiki Modal */
export const WikiModal: React.FC<{
  open: boolean;
  allRoles: RoleDef[];
  onClose: () => void;
}> = ({ open, allRoles, onClose }) => {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const filtered = allRoles.filter(
    (r) => !query.trim() || r.name.toLowerCase().includes(query.toLowerCase()) || r.desc.toLowerCase().includes(query.toLowerCase()),
  );

  useEffect(() => {
    if (!open) setSelectedIdx(null);
  }, [open]);

  const activeRole = selectedIdx !== null && filtered[selectedIdx] ? filtered[selectedIdx] : null;

  return (
    <ModalShell open={open} onClose={onClose} title="Tra cứu vai trò & Bộ bài 2:3" maxWidth="sm:max-w-3xl">
      {activeRole ? (
        <div className="flex flex-col items-center text-center space-y-4">
          <div className="w-full flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSelectedIdx(null)}
              className="px-3 py-1.5 rounded-lg border border-hairline bg-surface-elevated text-xs font-semibold text-ink hover:border-amber-500/40"
            >
              ← Danh sách ({filtered.length})
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedIdx((i) => (i === null ? 0 : (i - 1 + filtered.length) % filtered.length))}
                className="px-3 py-1.5 rounded-lg border border-hairline bg-surface-elevated text-xs font-semibold text-ink hover:border-amber-500/40"
              >
                Trước
              </button>
              <button
                type="button"
                onClick={() => setSelectedIdx((i) => (i === null ? 0 : (i + 1) % filtered.length))}
                className="px-3 py-1.5 rounded-lg border border-hairline bg-surface-elevated text-xs font-semibold text-ink hover:border-amber-500/40"
              >
                Tiếp
              </button>
            </div>
          </div>

          <RolePortrait role={activeRole} size="card" />

          <div className="space-y-1.5 max-w-md">
            <div className="flex items-center justify-center gap-2">
              <h3 className="font-display text-xl font-bold text-ink">{activeRole.name}</h3>
              <span className="text-xs font-tabular text-accent font-semibold">
                {activeRole.score >= 0 ? `+${activeRole.score}` : activeRole.score}
              </span>
            </div>
            <p className="text-sm text-ink-muted leading-relaxed">{activeRole.desc}</p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên vai trò hoặc kỹ năng... (chạm vào thẻ để phóng to 2:3)"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-canvas border border-hairline text-sm text-ink"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto thin-scroll pr-1">
            {filtered.map((r, idx) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className="flex items-start gap-3 p-3 rounded-xl bg-surface-elevated border border-hairline hover:border-amber-500/45 text-left transition-colors"
              >
                <RolePortrait role={r} size="md" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <strong className="text-ink truncate">{r.name}</strong>
                    <span className="text-ink-muted font-tabular">
                      {r.score >= 0 ? `+${r.score}` : r.score}
                    </span>
                  </div>
                  <p className="text-xs text-ink-muted mt-1 leading-relaxed">{r.desc}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </ModalShell>
  );
};

/* 10. Edit Player Modal */
export const EditPlayerModal: React.FC<{
  open: boolean;
  player: Player | null;
  playerIdx: number | null;
  allRoles: RoleDef[];
  onSave: (idx: number, roleId: string, note: string) => void;
  onUnlinkDevice: (idx: number) => void;
  onClose: () => void;
}> = ({ open, player, playerIdx, allRoles, onSave, onUnlinkDevice, onClose }) => {
  const [roleId, setRoleId] = useState(player?.role.id || 'danlang');
  const [note, setNote] = useState(player?.note || '');

  useEffect(() => {
    if (player) {
      setRoleId(player.role.id);
      setNote(player.note || '');
    }
  }, [player]);

  if (!open || !player || playerIdx === null) return null;

  return (
    <ModalShell open={open} onClose={onClose} title={`Chỉnh sửa #${playerIdx + 1} ${player.name}`} maxWidth="sm:max-w-md">
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="edit-role-select" className="text-xs font-semibold text-ink">
            Vai trò hiện tại
          </label>
          <select
            id="edit-role-select"
            value={roleId}
            onChange={(e) => setRoleId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-hairline text-sm text-ink"
          >
            {allRoles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="edit-note-input" className="text-xs font-semibold text-ink">
            Ghi chú nhận diện (VD: Áo đen, ngồi góc bàn)
          </label>
          <input
            id="edit-note-input"
            type="text"
            maxLength={25}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Nhập ghi chú ngắn..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-hairline text-sm text-ink"
          />
        </div>
        <button
          type="button"
          onClick={() => onUnlinkDevice(playerIdx)}
          className="w-full py-2.5 rounded-xl border border-hairline text-xs font-semibold text-ink-muted hover:text-ink"
        >
          Gỡ thiết bị đang kết nối ghế này
        </button>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-ink-muted"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => onSave(playerIdx, roleId, note)}
            className="px-5 py-2 rounded-xl bg-accent text-white text-xs font-bold"
          >
            Lưu thay đổi
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

/* 11. Save Combo Modal */
export const SaveComboModal: React.FC<{
  open: boolean;
  onSave: (name: string, desc: string) => void;
  onClose: () => void;
}> = ({ open, onSave, onClose }) => {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave(name.trim(), desc.trim() || 'Bộ bài tùy chỉnh');
    setName('');
    setDesc('');
  };

  return (
    <ModalShell open={open} onClose={onClose} title="Lưu kịch bản cá nhân" maxWidth="sm:max-w-md">
      <form onSubmit={handleSubmit} className="space-y-3">
        <input
          type="text"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Đặt tên bộ bài..."
          required
          className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-hairline text-sm text-ink"
        />
        <input
          type="text"
          maxLength={100}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="Ghi chú ngắn..."
          className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-hairline text-sm text-ink"
        />
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-xs font-semibold text-ink-muted">
            Hủy
          </button>
          <button type="submit" className="px-5 py-2 rounded-xl bg-accent text-white text-xs font-bold">
            Lưu kịch bản
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

/* 12. Custom Role Modal */
export const CustomRoleModal: React.FC<{
  open: boolean;
  onCreate: (role: RoleDef) => void;
  onClose: () => void;
}> = ({ open, onCreate, onClose }) => {
  const [name, setName] = useState('');
  const [team, setTeam] = useState<Faction>('villager');
  const [desc, setDesc] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreate({
      id: `custom_${Date.now()}`,
      name: Array.from(name.trim()).slice(0, 30).join(''),
      team,
      category: 'monster',
      defaultCount: 0,
      order: 48,
      act: 'target1',
      score: 0,
      desc: Array.from((desc.trim() || 'Vai trò tùy chỉnh do Quản trò tạo.').slice(0, 140)).join(''),
      artKey: 'custom',
    });
    setName('');
    setDesc('');
  };

  return (
    <ModalShell open={open} onClose={onClose} title="Tạo vai trò tùy chỉnh" maxWidth="sm:max-w-md">
      <form onSubmit={handleSubmit} className="space-y-3">
        <input
          type="text"
          maxLength={30}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Tên nhân vật..."
          required
          className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-hairline text-sm text-ink"
        />
        <select
          aria-label="Phe của nhân vật"
          value={team}
          onChange={(e) => setTeam(e.target.value as Faction)}
          className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-hairline text-sm text-ink"
        >
          <option value="villager">Phe Dân làng</option>
          <option value="wolf">Phe Ma sói</option>
          <option value="third">Phe Thứ 3</option>
        </select>
        <textarea
          rows={3}
          maxLength={140}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="Mô tả kỹ năng ban đêm hoặc ban ngày..."
          className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-hairline text-sm text-ink"
        />
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-xs font-semibold text-ink-muted">
            Hủy
          </button>
          <button type="submit" className="px-5 py-2 rounded-xl bg-accent text-white text-xs font-bold">
            Thêm vào bộ bài
          </button>
        </div>
      </form>
    </ModalShell>
  );
};
