import React, { useState } from 'react';
import { BookOpen, Eye, LogOut, Pencil } from 'lucide-react';
import { formatClock } from '../engine/notifications';
import type { ClientGameSnapshot, ClientPrivateCard, NotificationRecord, RoleDef } from '../engine/types';
import { RolePortrait } from './RolePortrait';

interface ClientCompanionViewProps {
  roomCode: string;
  myName: string;
  connected: boolean;
  snapshot: ClientGameSnapshot | null;
  privateCard: ClientPrivateCard | null;
  allRoles: RoleDef[];
  latestNotification: NotificationRecord | null;
  onDismissNotification: () => void;
  onRename: (newName: string) => void;
  onVotePlayer: (targetIdx: number) => void;
  onVoteVerdict: (verdict: 'kill' | 'save') => void;
  onClaimHybridRole: (roleId: string) => void;
  onOpenWiki: () => void;
  onLeave: () => void;
}

export const ClientCompanionView: React.FC<ClientCompanionViewProps> = ({
  roomCode,
  myName,
  connected,
  snapshot,
  privateCard,
  allRoles,
  latestNotification,
  onDismissNotification,
  onRename,
  onVotePlayer,
  onVoteVerdict,
  onClaimHybridRole,
  onOpenWiki,
  onLeave,
}) => {
  const [peeking, setPeeking] = useState(false);
  const [subTab, setSubTab] = useState<'vote' | 'log'>('vote');
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(myName);
  const [showHybridSheet, setShowHybridSheet] = useState(false);

  const phase = snapshot?.phase || 'setup';
  const myKey = myName.trim().toLowerCase();
  const me = snapshot?.players.find((p) => p.name.trim().toLowerCase() === myKey);
  const myDayVoteIdx = snapshot?.dayVoteMap?.[myKey] ?? null;
  const myVerdict = snapshot?.verdictVoteMap?.[myKey] ?? null;
  const canVote = phase === 'day' && Boolean(me?.alive && !me.exiled && !me.charmedBy.includes('zombie'));

  const isNightOLED = phase === 'night';

  const commitName = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftName.trim()) onRename(draftName.trim());
    setEditingName(false);
  };

  return (
    <div className={`min-h-screen flex flex-col ${isNightOLED ? 'bg-black text-neutral-300' : 'bg-canvas text-ink'}`}>
      {/* Compact Header */}
      <header
        className={`sticky top-0 z-30 border-b px-4 h-12 flex items-center justify-between gap-2 ${
          isNightOLED ? 'bg-black/95 border-white/10' : 'bg-surface/95 border-hairline backdrop-blur-md'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display font-bold text-sm whitespace-nowrap">Ma Sói</span>
          <span className="text-xs font-tabular text-accent">#{roomCode}</span>
          <span className="text-xs text-ink-muted truncate">· {myName}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setDraftName(myName);
              setEditingName(true);
            }}
            aria-label="Đổi tên của bạn"
            className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center hover:bg-white/10"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenWiki}
            aria-label="Tra cứu luật"
            className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center hover:bg-white/10"
          >
            <BookOpen className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onLeave}
            aria-label="Rời phòng"
            className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-danger hover:bg-danger-soft"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Incoming Broadcast Notification Banner */}
      {latestNotification && (
        <div className="px-4 pt-3 max-w-xl w-full mx-auto">
          <div className="rounded-2xl border border-amber-500/45 bg-surface p-3.5 shadow-lg flex items-start justify-between gap-3 text-ink">
            <div className="min-w-0">
              <div className="text-xs font-bold text-accent">{latestNotification.title}</div>
              {latestNotification.message && (
                <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">{latestNotification.message}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onDismissNotification}
              className="text-xs font-semibold text-ink-muted hover:text-ink shrink-0"
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {!connected && (
        <div className="px-4 pt-2 max-w-xl w-full mx-auto text-xs text-accent text-center">
          Đang kết nối lại với bàn Quản trò...
        </div>
      )}

      <main className="flex-1 w-full max-w-xl mx-auto p-4 flex flex-col gap-4">
        {/* SETUP LOBBY */}
        {phase === 'setup' && (
          <div className="my-auto space-y-4">
            <div className="rounded-2xl bg-surface border border-hairline p-6 text-center space-y-2">
              <h1 className="font-display text-xl font-bold text-ink">Đã ngồi vào bàn #{roomCode}</h1>
              <p className="text-xs text-ink-muted leading-relaxed">
                Đang chờ Quản trò hoàn tất chọn bộ bài và chia vai.
              </p>
            </div>
            <div className="rounded-2xl bg-surface border border-hairline p-4 space-y-3">
              <div className="text-xs font-semibold text-ink-muted">
                Người đang ngồi tại bàn ({snapshot?.players.length || 0})
              </div>
              <div className="flex flex-wrap gap-2 text-xs text-ink">
                {(snapshot?.players || []).map((p, idx) => (
                  <span key={p.id} className="px-2.5 py-1 rounded-lg bg-surface-elevated border border-hairline">
                    #{idx + 1} {p.name}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* OLED NIGHT SCREEN */}
        {phase === 'night' && (
          <div className="flex-1 flex flex-col items-center justify-center text-center space-y-6 py-8">
            <div className="space-y-2">
              <h1 className="font-display text-2xl font-bold text-neutral-100">
                Đêm thứ {snapshot?.day || 1}
              </h1>
              <p className="text-xs text-neutral-400 max-w-xs mx-auto leading-relaxed">
                Màn hình tối giữ kín ánh sáng trong phòng. Nhắm mắt và lắng nghe Quản trò điều phối.
              </p>
            </div>

            {peeking && privateCard && (
              <div className="w-full max-w-sm rounded-2xl bg-neutral-950 border border-amber-500/45 p-5 space-y-3 text-center">
                <div className="flex justify-center">
                  <RolePortrait role={privateCard.role} size="xl" />
                </div>
                <div className="font-display text-lg font-bold text-white">{privateCard.role.name}</div>
                <p className="text-xs text-neutral-300 leading-relaxed">{privateCard.role.desc}</p>
                {privateCard.secretIntel.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-300 text-xs font-semibold">
                    {privateCard.secretIntel.join(' · ')}
                  </div>
                )}
              </div>
            )}

            <div className="w-full max-w-xs space-y-2.5">
              <button
                type="button"
                onPointerDown={() => setPeeking(true)}
                onPointerUp={() => setPeeking(false)}
                onPointerLeave={() => setPeeking(false)}
                onPointerCancel={() => setPeeking(false)}
                onContextMenu={(e) => e.preventDefault()}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 text-neutral-200 text-sm font-semibold no-select-hold"
              >
                <Eye className="w-4 h-4" />
                <span>Nhấn giữ để soi lại vai</span>
              </button>
              {snapshot?.dealMode === 'physical' && (
                <button
                  type="button"
                  onClick={() => setShowHybridSheet(true)}
                  className="w-full min-h-[44px] rounded-xl border border-amber-500/40 text-amber-300 text-xs font-semibold"
                >
                  Khai báo vai bài giấy
                </button>
              )}
            </div>
          </div>
        )}

        {/* DAY & ENDED VIEW */}
        {(phase === 'day' || phase === 'ended') && snapshot && (
          <div className="space-y-4">
            {phase === 'day' && (
              <div className="rounded-2xl bg-surface border border-hairline p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink-muted">Ngày thứ {snapshot.day}</span>
                  <span className="font-tabular text-2xl font-bold text-accent">
                    {formatClock(snapshot.timerRemain)}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-surface-muted overflow-hidden">
                  <div
                    className="h-full bg-accent transition-all duration-300"
                    style={{
                      width: `${snapshot.timerTotal > 0 ? Math.min(100, (snapshot.timerRemain / snapshot.timerTotal) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Secret Card Hold-to-Peek */}
            <div className="rounded-2xl bg-surface border border-hairline p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-ink">Lá bài bí mật của bạn</span>
                <span className={me?.alive ? 'text-safe font-semibold' : 'text-danger font-semibold'}>
                  {me?.alive ? 'Đang sống' : 'Đã bị loại'}
                </span>
              </div>

              {peeking && privateCard && (
                <div className="p-4 rounded-xl bg-surface-elevated border border-amber-500/40 flex flex-col items-center text-center gap-2">
                  <RolePortrait role={privateCard.role} size="lg" />
                  <div className="font-display text-base font-bold text-ink">{privateCard.role.name}</div>
                  <p className="text-xs text-ink-muted leading-relaxed">{privateCard.role.desc}</p>
                  {privateCard.secretIntel.length > 0 && (
                    <div className="text-xs font-semibold text-accent pt-1">
                      {privateCard.secretIntel.join(' · ')}
                    </div>
                  )}
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onPointerDown={() => setPeeking(true)}
                  onPointerUp={() => setPeeking(false)}
                  onPointerLeave={() => setPeeking(false)}
                  onPointerCancel={() => setPeeking(false)}
                  onContextMenu={(e) => e.preventDefault()}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-accent text-white text-xs font-bold no-select-hold"
                >
                  <Eye className="w-4 h-4" />
                  <span>Nhấn giữ để xem vai</span>
                </button>
                {snapshot.dealMode === 'physical' && (
                  <button
                    type="button"
                    onClick={() => setShowHybridSheet(true)}
                    className="min-h-[44px] px-3.5 rounded-xl border border-hairline text-xs font-semibold text-ink"
                  >
                    Nhập vai
                  </button>
                )}
              </div>
            </div>

            {/* Active Defense Verdict Card */}
            {snapshot.defenseState.active && snapshot.defenseState.targetIdx !== null && (
              <div className="rounded-2xl bg-surface border border-red-500/45 p-4 space-y-3 text-center">
                <div className="text-xs font-bold text-danger">Phiên biện hộ sinh tử</div>
                <div className="font-display text-lg font-bold text-ink">
                  {snapshot.players[snapshot.defenseState.targetIdx]?.name}
                </div>
                <div className="font-tabular text-3xl font-bold text-accent">
                  {formatClock(snapshot.defenseState.remain)}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={!canVote}
                    onClick={() => onVoteVerdict('kill')}
                    className={`min-h-[46px] rounded-xl border text-xs font-bold transition-colors disabled:opacity-40 ${
                      myVerdict === 'kill'
                        ? 'border-red-500 bg-danger text-white'
                        : 'border-red-500/40 bg-danger-soft text-danger'
                    }`}
                  >
                    Treo cổ ({snapshot.defenseState.killCnt})
                  </button>
                  <button
                    type="button"
                    disabled={!canVote}
                    onClick={() => onVoteVerdict('save')}
                    className={`min-h-[46px] rounded-xl border text-xs font-bold transition-colors disabled:opacity-40 ${
                      myVerdict === 'save'
                        ? 'border-emerald-500 bg-safe text-white'
                        : 'border-emerald-500/40 bg-safe-soft text-safe'
                    }`}
                  >
                    Tha mạng ({snapshot.defenseState.saveCnt})
                  </button>
                </div>
              </div>
            )}

            {/* Sub-tabs: Vote / Log */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-muted">
              <button
                type="button"
                onClick={() => setSubTab('vote')}
                className={`py-2 rounded-lg text-xs font-semibold ${
                  subTab === 'vote' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'
                }`}
              >
                Bỏ phiếu nghi ngờ
              </button>
              <button
                type="button"
                onClick={() => setSubTab('log')}
                className={`py-2 rounded-lg text-xs font-semibold ${
                  subTab === 'log' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'
                }`}
              >
                Diễn biến ({snapshot.logs.length})
              </button>
            </div>

            {subTab === 'vote' ? (
              <div className="space-y-2">
                {snapshot.players.map((p, idx) => {
                  const isMyPick = myDayVoteIdx === idx;
                  const showRole = !p.alive || phase === 'ended';
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between gap-3 p-3 rounded-xl bg-surface border ${
                        isMyPick ? 'border-red-500/60' : 'border-hairline'
                      } ${!p.alive ? 'opacity-55' : ''}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <RolePortrait role={p.role} size="sm" dead={!p.alive} />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-ink truncate">
                            #{idx + 1} {p.name}
                          </div>
                          {showRole && <div className="text-xs text-ink-muted truncate">{p.role.name}</div>}
                        </div>
                      </div>

                      {p.alive && phase === 'day' ? (
                        <button
                          type="button"
                          disabled={!canVote}
                          onClick={() => onVotePlayer(idx)}
                          className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold font-tabular disabled:opacity-40 ${
                            isMyPick
                              ? 'bg-danger text-white'
                              : 'border border-hairline bg-surface-elevated text-ink'
                          }`}
                        >
                          {isMyPick ? `Đã chọn (${p.votes})` : `Chọn (${p.votes})`}
                        </button>
                      ) : (
                        <span className="text-xs text-ink-muted">{p.alive ? 'Sống' : 'Đã loại'}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2">
                {snapshot.logs.map((l) => (
                  <div key={l.id} className="p-3.5 rounded-xl bg-surface border border-hairline text-xs text-ink-muted">
                    {l.publicText}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Rename Modal */}
      {editingName && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={commitName}
            className="w-full max-w-sm rounded-2xl bg-surface border border-hairline p-5 space-y-3 text-ink"
          >
            <h2 className="font-display text-lg font-bold">Đổi tên hiển thị</h2>
            <input
              autoFocus
              type="text"
              maxLength={20}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-hairline text-sm text-ink"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingName(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-ink-muted"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-accent text-white text-xs font-bold"
              >
                Lưu tên
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Hybrid Physical Card Claim Modal */}
      {showHybridSheet && snapshot && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-surface border border-hairline p-5 space-y-3 text-ink max-h-[85dvh] flex flex-col">
            <h2 className="font-display text-lg font-bold">Chọn lá bài giấy bạn vừa bốc</h2>
            <div className="grid grid-cols-2 gap-2 overflow-y-auto thin-scroll pr-1">
              {allRoles
                .filter((r) => (snapshot.roleCounts[r.id] || 0) > 0 || r.id === 'danlang')
                .map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      onClaimHybridRole(r.id);
                      setShowHybridSheet(false);
                    }}
                    className="flex items-center gap-2.5 p-2.5 rounded-xl border border-hairline bg-surface-elevated text-left hover:border-amber-500/50"
                  >
                    <RolePortrait role={r} size="xs" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{r.name}</div>
                      <div className="text-[11px] text-ink-muted font-tabular">
                        {snapshot.claimedRoleCounts[r.id] || 0}/{snapshot.roleCounts[r.id] || 0}
                      </div>
                    </div>
                  </button>
                ))}
            </div>
            <button
              type="button"
              onClick={() => setShowHybridSheet(false)}
              className="w-full py-2.5 rounded-xl bg-surface-muted text-xs font-semibold text-ink"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
