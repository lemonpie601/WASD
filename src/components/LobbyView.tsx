import React, { useState } from 'react';
import { KEY_ARROWS } from '../game/keys';
import { SUGGESTED_PUBLIC_TITLES, validatePublicText } from '../game/moderation';
import { STAGES } from '../game/stages';
import { GameMode, PlayerInfo, ShuffleMode } from '../game/types';
import { WORLD_THEMES } from '../game/worlds';
import { BanStatus, PublicRoomSummary } from '../net/publicRooms';
import {
  Copy,
  Check,
  Link2,
  Play,
  Shuffle,
  Users,
  Wifi,
  Monitor,
  Map,
  LogOut,
  Gauge,
  Globe,
  Lock,
  RefreshCw,
  Flag,
} from 'lucide-react';

interface LobbyViewProps {
  mode: GameMode;
  onModeChange: (mode: GameMode) => void;
  nickname: string;
  onNicknameChange: (name: string) => void;
  localCount: number;
  onLocalCountChange: (count: number) => void;
  players: PlayerInfo[];
  onRenameLocalPlayer: (idx: number, name: string) => void;
  isShuffling: boolean;
  onShuffleKeys: () => void;
  shuffleMode: ShuffleMode;
  onShuffleModeChange: (m: ShuffleMode) => void;
  speedMultiplier: number;
  onSpeedMultiplierChange: (v: number) => void;
  stageIdx: number;
  onOpenStageSelect: () => void;
  onStartGame: () => void;
  netRole: 'none' | 'host' | 'guest';
  netStatus: 'idle' | 'connecting' | 'connected' | 'error';
  netDetail: string;
  roomCode: string;
  isPublicRoom: boolean;
  createAsPublic: boolean;
  onCreateAsPublicChange: (v: boolean) => void;
  roomTitle: string;
  onRoomTitleChange: (v: string) => void;
  publicRooms: PublicRoomSummary[];
  loadingRooms: boolean;
  banStatus: BanStatus;
  onRefreshPublicRooms: () => void;
  onOpenReport: (code: string, label: string) => void;
  joinCodeInput: string;
  onJoinCodeInputChange: (v: string) => void;
  onHostRoom: () => void;
  onJoinRoom: (overrideCode?: string, isPublic?: boolean) => void;
  onLeaveRoom: () => void;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  mode,
  onModeChange,
  nickname,
  onNicknameChange,
  localCount,
  onLocalCountChange,
  players,
  onRenameLocalPlayer,
  isShuffling,
  onShuffleKeys,
  shuffleMode,
  onShuffleModeChange,
  speedMultiplier,
  onSpeedMultiplierChange,
  stageIdx,
  onOpenStageSelect,
  onStartGame,
  netRole,
  netStatus,
  netDetail,
  roomCode,
  isPublicRoom,
  createAsPublic,
  onCreateAsPublicChange,
  roomTitle,
  onRoomTitleChange,
  publicRooms,
  loadingRooms,
  banStatus,
  onRefreshPublicRooms,
  onOpenReport,
  joinCodeInput,
  onJoinCodeInputChange,
  onHostRoom,
  onJoinRoom,
  onLeaveRoom,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const stage = STAGES[stageIdx] ?? STAGES[0];
  const worldTheme = WORLD_THEMES[stage.world];

  const isGuest = mode === 'online' && netRole === 'guest';
  const canControl = mode === 'local' || netRole === 'host';
  const canStart =
    mode === 'local' || (netRole === 'host' && netStatus === 'connected');

  const copyCode = () => {
    if (!roomCode) return;
    navigator.clipboard.writeText(roomCode).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const copyInviteLink = () => {
    if (!roomCode) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    navigator.clipboard.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const titleValidation = createAsPublic ? validatePublicText(roomTitle) : { ok: true };
  const nameValidation = createAsPublic ? validatePublicText(nickname) : { ok: true };
  const publicInputBlocked =
    createAsPublic && (banStatus.banned || !titleValidation.ok || !nameValidation.ok);

  const pickRandomTitle = () => {
    const others = SUGGESTED_PUBLIC_TITLES.filter((t) => t !== roomTitle);
    const chosen = others[Math.floor(Math.random() * others.length)] ?? SUGGESTED_PUBLIC_TITLES[0];
    onRoomTitleChange(chosen);
  };

  return (
    <div className="lobby-container">
      {/* Notebook Hero Banner */}
      <div className="hero-header">
        <div className="hero-brand">
          <div className="soli-logo-badge">
            <img
              src="/assets/soli.png"
              alt="솔이"
              style={{ width: 50, height: 54, objectFit: 'contain' }}
            />
          </div>
          <div>
            <h1 className="hero-title font-display">✏️ WASD : 솔이의 산책 일기</h1>
            <p className="hero-sub">
              2~4인이 W·A·S·D를 나눠 맡아 멈추지 않는 솔이와 떠나는 8방향 힐링 협동 산책!
            </p>
          </div>
        </div>

        <div className="mini-wasd-hero" aria-hidden="true">
          <div />
          <div className="hero-keycap" style={{ background: '#E67A73' }}>
            W
          </div>
          <div />
          <div className="hero-keycap" style={{ background: '#64A8D8' }}>
            A
          </div>
          <div className="hero-keycap" style={{ background: '#6DBB7C' }}>
            S
          </div>
          <div className="hero-keycap" style={{ background: '#E8B14F' }}>
            D
          </div>
        </div>
      </div>

      {/* Main Two-Column Sketchbook Grid */}
      <div className="lobby-grid">
        {/* Left Card: Mode, Public Rooms & Connection Setup */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
          <div className="mode-tabs">
            <button
              className={`mode-tab ${mode === 'online' ? 'active' : ''}`}
              onClick={() => onModeChange('online')}
            >
              <Wifi size={16} /> 온라인 멀티
            </button>
            <button
              className={`mode-tab ${mode === 'local' ? 'active' : ''}`}
              onClick={() => onModeChange('local')}
            >
              <Monitor size={16} /> 로컬 한 키보드
            </button>
          </div>

          {mode === 'online' ? (
            <>
              <div>
                <label className="field-label">✏️ 내 이름</label>
                <input
                  className="text-input"
                  value={nickname}
                  maxLength={12}
                  disabled={netRole !== 'none'}
                  placeholder="예: 솔이"
                  onChange={(e) => onNicknameChange(e.target.value)}
                />
              </div>

              {banStatus.banned && (
                <div
                  style={{
                    padding: '8px 11px',
                    borderRadius: 11,
                    background: 'var(--paper-peach)',
                    border: '2px solid #DC2626',
                    color: '#991B1B',
                    fontSize: 14,
                    fontWeight: 700,
                  }}
                >
                  🚫 신고 누적으로 공개방 이용이 일시 제한되었습니다. (남은 시간: 약{' '}
                  {banStatus.remainingMinutes ?? 180}분)
                </div>
              )}

              {netRole === 'none' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {/* Public vs Private toggle */}
                  <div className="privacy-row">
                    <button
                      type="button"
                      className={`rule-btn ${!createAsPublic ? 'active' : ''}`}
                      onClick={() => onCreateAsPublicChange(false)}
                    >
                      <Lock size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                      비공개방 (초대코드)
                    </button>
                    <button
                      type="button"
                      className={`rule-btn ${createAsPublic ? 'active' : ''}`}
                      onClick={() => onCreateAsPublicChange(true)}
                    >
                      <Globe size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                      공개방 (누구나 입장)
                    </button>
                  </div>

                  {createAsPublic && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <input
                          className="text-input"
                          style={{
                            fontSize: 16,
                            padding: '6px 11px',
                            borderColor: !titleValidation.ok ? '#DC2626' : undefined,
                          }}
                          maxLength={22}
                          value={roomTitle}
                          placeholder="공개방 제목 (예: 같이 산책해요!)"
                          onChange={(e) => onRoomTitleChange(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn-ghost"
                          style={{ flexShrink: 0, fontSize: 14, padding: '5px 9px' }}
                          onClick={pickRandomTitle}
                          title="힐링 공개방 제목 랜덤 추천"
                        >
                          🎲 추천
                        </button>
                      </div>
                      {publicInputBlocked && (
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 700,
                            color: '#B91C1C',
                            background: 'var(--paper-peach)',
                            border: '1.5px solid #DC2626',
                            borderRadius: 9,
                            padding: '4px 9px',
                          }}
                        >
                          ⚠️ {!titleValidation.ok ? titleValidation.reason : `닉네임: ${nameValidation.reason}`}
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    className="btn-primary"
                    disabled={publicInputBlocked}
                    onClick={onHostRoom}
                    style={{ width: '100%', padding: '10px 14px', fontSize: 18 }}
                  >
                    {createAsPublic ? <Globe size={17} /> : <Lock size={17} />}
                    {createAsPublic ? '공개방 만들기 (매너 말풍선 전용)' : '비공개방 만들기 (초대 코드 생성)'}
                  </button>

                  {/* Join by invite code */}
                  <div style={{ display: 'flex', gap: 7 }}>
                    <input
                      className="text-input"
                      style={{
                        textTransform: 'uppercase',
                        letterSpacing: '0.14em',
                        textAlign: 'center',
                        fontSize: 17,
                        padding: '7px 10px',
                      }}
                      placeholder="초대 코드 (예: K7M9P)"
                      maxLength={8}
                      value={joinCodeInput}
                      onChange={(e) => onJoinCodeInputChange(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') onJoinRoom(joinCodeInput, false);
                      }}
                    />
                    <button
                      className="btn-blue"
                      onClick={() => onJoinRoom(joinCodeInput, false)}
                      style={{ flexShrink: 0 }}
                    >
                      참가
                    </button>
                  </div>

                  {/* Live Public Room List */}
                  <div className="public-rooms-box">
                    <div className="public-rooms-header">
                      <span>🌍 열린 공개방 ({publicRooms.length})</span>
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ padding: '2px 8px', fontSize: 13 }}
                        onClick={onRefreshPublicRooms}
                      >
                        <RefreshCw size={12} className={loadingRooms ? 'spin-icon' : ''} /> 새로고침
                      </button>
                    </div>

                    {publicRooms.length === 0 ? (
                      <div className="public-rooms-empty">
                        현재 열린 공개방이 없어요. 위에서 공개방을 만들어 보세요!
                      </div>
                    ) : (
                      <div className="public-rooms-list">
                        {publicRooms.map((r) => (
                          <div key={r.code} className="public-room-item">
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div className="public-room-title">
                                {r.title}
                              </div>
                              <div className="public-room-meta">
                                👑 {r.hostName} · {r.stageId} {r.stageName} ·{' '}
                                <b>
                                  {r.playerCount}/{r.maxPlayers}명
                                </b>
                                {r.started ? ' (진행중)' : ' (대기중)'}
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                              <button
                                type="button"
                                className="btn-ghost"
                                title="이 공개방 신고하기"
                                style={{ padding: '4px 7px', fontSize: 13 }}
                                onClick={() => onOpenReport(r.code, r.title)}
                              >
                                <Flag size={13} color="#DC2626" />
                              </button>
                              <button
                                type="button"
                                className="btn-blue"
                                disabled={banStatus.banned || r.playerCount >= r.maxPlayers}
                                style={{ padding: '4px 10px', fontSize: 14 }}
                                onClick={() => onJoinRoom(r.code, true)}
                              >
                                {r.playerCount >= r.maxPlayers ? '만석' : '입장'}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="invite-box">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 15,
                      fontWeight: 700,
                      gap: 6,
                    }}
                  >
                    <span>
                      {isPublicRoom ? '🌍 공개방' : '🔒 비공개방'} ·{' '}
                      {netRole === 'host' ? '👑 방장' : '🌿 참가자'}
                    </span>
                    <div style={{ display: 'flex', gap: 5 }}>
                      {isPublicRoom && netRole === 'guest' && (
                        <button
                          className="btn-ghost"
                          onClick={() => onOpenReport(roomCode, roomTitle || `공개방 ${roomCode}`)}
                          style={{ padding: '3px 8px', fontSize: 13 }}
                          title="이 공개방 신고하기"
                        >
                          <Flag size={13} color="#DC2626" /> 신고
                        </button>
                      )}
                      <button className="btn-danger" onClick={onLeaveRoom} style={{ padding: '3px 9px', fontSize: 14 }}>
                        <LogOut size={13} /> 나가기
                      </button>
                    </div>
                  </div>
                  <div className="invite-code-big">{roomCode}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <button className="btn-ghost" onClick={copyCode}>
                      {copiedCode ? <Check size={15} color="#2E7D32" /> : <Copy size={15} />}
                      {copiedCode ? '복사 완료!' : '코드 복사'}
                    </button>
                    <button className="btn-blue" onClick={copyInviteLink}>
                      {copiedLink ? <Check size={15} /> : <Link2 size={15} />}
                      {copiedLink ? '링크 복사됨!' : '초대 링크 복사'}
                    </button>
                  </div>
                  <div style={{ fontSize: 14, color: 'var(--ink-muted)', textAlign: 'center' }}>
                    {isPublicRoom
                      ? '🌿 공개방에서는 도발 말풍선이 차단되며 누구나 목록에서 입장할 수 있어요!'
                      : '친구에게 링크를 보내면 클릭만으로 바로 입장할 수 있어요!'}
                  </div>
                </div>
              )}

              {netDetail && (
                <div
                  style={{
                    padding: '7px 11px',
                    borderRadius: 11,
                    fontSize: 15,
                    fontWeight: 700,
                    border: '2px solid var(--ink)',
                    background:
                      netStatus === 'error'
                        ? 'var(--paper-peach)'
                        : netStatus === 'connected'
                          ? 'var(--paper-mint)'
                          : 'var(--paper-sky)',
                    color: 'var(--ink)',
                  }}
                >
                  {netDetail}
                </div>
              )}
            </>
          ) : (
            <>
              <div>
                <label className="field-label">🌿 로컬 협동 인원 (한 키보드 공유)</label>
                <div className="count-pills">
                  {[1, 2, 3, 4].map((n) => (
                    <button
                      key={n}
                      className={`pill-btn ${localCount === n ? 'active' : ''}`}
                      onClick={() => onLocalCountChange(n)}
                    >
                      {n}인 {n === 1 ? '(연습)' : ''}
                    </button>
                  ))}
                </div>
              </div>

              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 14,
                  background: 'var(--paper-yellow)',
                  border: '2px dashed var(--ink)',
                  fontSize: 16,
                  color: 'var(--ink)',
                  lineHeight: 1.5,
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: 4 }}>📒 솔이 산책 수칙</div>
                • 출발하면 <b>절대 멈출 수 없어요!</b> 방향 전환만 가능합니다.
                <br />• 두 사람이 동시에 누르면 <b>8방향 대각선</b> 이동!
                <br />• <b>길 밖 지형이나 장애물에 스치면 즉사!</b> 코인을 다 모아 골인하세요.
              </div>
            </>
          )}

          {/* Game Rules & Speed */}
          <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div>
              <label className="field-label">🎲 키 랜덤 재추첨 규칙</label>
              <div className="rules-bar">
                {(
                  [
                    ['fixed', '고정 유지'],
                    ['per-stage', '스테이지마다'],
                    ['per-death', '사망마다 🔥'],
                  ] as Array<[ShuffleMode, string]>
                ).map(([val, label]) => (
                  <button
                    key={val}
                    disabled={!canControl}
                    className={`rule-btn ${shuffleMode === val ? 'active' : ''}`}
                    onClick={() => onShuffleModeChange(val)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="field-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Gauge size={14} /> 난이도 & 이동 속도
              </label>
              <div className="rules-bar rules-bar-4">
                {[
                  [0.85, '0.85x 연습'],
                  [1.0, '1.0x 하드'],
                  [1.25, '1.25x 극악 🔥'],
                  [1.5, '1.5x 지옥 💀'],
                ].map(([val, label]) => (
                  <button
                    key={String(val)}
                    disabled={!canControl}
                    className={`rule-btn ${speedMultiplier === val ? 'active' : ''}`}
                    onClick={() => onSpeedMultiplierChange(val as number)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right Card: Player Roster & Random Key Roulette + Stage Launch */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 className="card-title font-display" style={{ margin: 0 }}>
              <Users size={20} /> 참가자 & WASD 뽑기 ({players.length}/4)
            </h2>
            <button
              className="btn-amber"
              disabled={!canControl || players.length < 2 || isShuffling}
              onClick={onShuffleKeys}
              style={{ padding: '6px 12px', fontSize: 16 }}
            >
              <Shuffle size={15} /> 키 추첨!
            </button>
          </div>

          <div className="roster-list">
            {[0, 1, 2, 3].map((slotIdx) => {
              const p = players[slotIdx];
              if (!p) {
                return (
                  <div key={slotIdx} className="player-row empty">
                    <div className="player-info-left">
                      <div className="player-avatar" style={{ background: 'var(--paper-soft)' }}>
                        ＋
                      </div>
                      <span style={{ fontSize: 16, color: 'var(--ink-muted)' }}>
                        {mode === 'online' ? '친구 기다리는 중...' : '빈 자리'}
                      </span>
                    </div>
                  </div>
                );
              }

              return (
                <div key={p.id} className="player-row">
                  <div className="player-info-left">
                    <div className="player-avatar" style={{ background: p.accent }}>
                      {p.avatar}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      {mode === 'local' ? (
                        <input
                          value={p.name}
                          maxLength={10}
                          onChange={(e) => onRenameLocalPlayer(slotIdx, e.target.value)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            borderBottom: '2px dashed rgba(74,59,50,0.35)',
                            color: 'var(--ink)',
                            fontWeight: 700,
                            fontSize: 18,
                            width: 115,
                            outline: 'none',
                          }}
                        />
                      ) : (
                        <div style={{ fontWeight: 700, fontSize: 18, color: 'var(--ink)' }}>
                          {p.name} {p.isHost && <span>👑</span>}
                        </div>
                      )}
                      <div style={{ fontSize: 14, color: 'var(--ink-muted)', fontWeight: 700 }}>
                        담당 키 {p.assignedKeys.length}개
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 6 }}>
                    {p.assignedKeys.map((k) => (
                      <span
                        key={k}
                        className={`keycap-badge ${isShuffling ? 'shuffling' : ''}`}
                        style={{ background: p.color }}
                      >
                        {k} {KEY_ARROWS[k]}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Selected Stage Notebook Card */}
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 16,
              background: 'var(--paper-mint)',
              border: '2px solid var(--ink)',
              boxShadow: '3px 3px 0px var(--shadow-paper)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              marginTop: 'auto',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="world-pill" style={{ background: worldTheme.badgeColor }}>
                  W{worldTheme.index} · {stage.id}
                </span>
                <span style={{ fontWeight: 700, fontSize: 19, color: 'var(--ink)' }}>
                  {stage.name}
                </span>
              </div>
              <div style={{ fontSize: 15, color: 'var(--ink-muted)', marginTop: 3 }}>
                {worldTheme.name} · 대형 꼬인 코스 총 {STAGES.length}개 수록
              </div>
            </div>

            <button className="btn-ghost" onClick={onOpenStageSelect}>
              <Map size={15} /> 맵 고르기
            </button>
          </div>

          {isGuest ? (
            <div
              style={{
                padding: '12px',
                borderRadius: 14,
                background: 'var(--paper-sky)',
                border: '2px dashed var(--ink)',
                textAlign: 'center',
                fontWeight: 700,
                color: 'var(--ink)',
                fontSize: 18,
              }}
            >
              ☕ 방장이 출발 버튼을 누를 때까지 잠시 기다려 주세요...
            </div>
          ) : (
            <button
              className="btn-primary"
              disabled={!canStart}
              onClick={onStartGame}
              style={{ width: '100%', padding: '13px', fontSize: 22 }}
            >
              <Play size={20} fill="#273b22" /> 모험 출발하기! ({stage.id} {stage.name})
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
