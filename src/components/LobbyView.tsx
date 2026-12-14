import React, { useState } from 'react';
import { KEY_ARROWS } from '../game/keys';
import { STAGES } from '../game/stages';
import { GameMode, PlayerInfo, ShuffleMode } from '../game/types';
import { WORLD_THEMES } from '../game/worlds';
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
  // Online state
  netRole: 'none' | 'host' | 'guest';
  netStatus: 'idle' | 'connecting' | 'connected' | 'error';
  netDetail: string;
  roomCode: string;
  joinCodeInput: string;
  onJoinCodeInputChange: (v: string) => void;
  onHostRoom: () => void;
  onJoinRoom: () => void;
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

  return (
    <div className="lobby-container">
      {/* Hero Banner */}
      <div className="hero-header">
        <div className="hero-brand">
          <div className="tori-logo-badge">
            <img
              src="/assets/tori.png"
              alt="토리"
              style={{ width: 52, height: 56, objectFit: 'contain' }}
            />
          </div>
          <div>
            <h1 className="hero-title font-display">WASD : 토리의 모험</h1>
            <p className="hero-sub">
              2~4인이 W·A·S·D를 나눠 맡아 멈추지 않는 토리를 조종하는 8방향 극악 협동 아케이드!
            </p>
          </div>
        </div>

        <div className="mini-wasd-hero" aria-hidden="true">
          <div />
          <div className="hero-keycap" style={{ background: '#FF5E6C' }}>
            W
          </div>
          <div />
          <div className="hero-keycap" style={{ background: '#3B9EFF' }}>
            A
          </div>
          <div className="hero-keycap" style={{ background: '#2AC769' }}>
            S
          </div>
          <div className="hero-keycap" style={{ background: '#FFAF24' }}>
            D
          </div>
        </div>
      </div>

      {/* Main Two-Column Lobby Grid */}
      <div className="lobby-grid">
        {/* Left Card: Mode & Connection Setup */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="mode-tabs">
            <button
              className={`mode-tab ${mode === 'online' ? 'active' : ''}`}
              onClick={() => onModeChange('online')}
            >
              <Wifi size={16} /> 온라인 초대 멀티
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
                <label className="field-label">내 닉네임</label>
                <input
                  className="text-input"
                  value={nickname}
                  maxLength={12}
                  disabled={netRole !== 'none'}
                  placeholder="예: 토리대장"
                  onChange={(e) => onNicknameChange(e.target.value)}
                />
              </div>

              {netRole === 'none' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <button className="btn-primary" onClick={onHostRoom} style={{ width: '100%' }}>
                    <Wifi size={18} /> 새 멀티플레이 방 만들기 (초대 코드 생성)
                  </button>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      color: '#64748b',
                      fontSize: 12,
                      fontWeight: 800,
                    }}
                  >
                    <div style={{ flex: 1, height: 1, background: 'rgba(148,163,184,0.2)' }} />
                    <span>또는 친구의 초대 코드로 참가</span>
                    <div style={{ flex: 1, height: 1, background: 'rgba(148,163,184,0.2)' }} />
                  </div>

                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="text-input"
                      style={{
                        textTransform: 'uppercase',
                        letterSpacing: '0.16em',
                        textAlign: 'center',
                        fontSize: 18,
                      }}
                      placeholder="코드 입력 (예: K7M9P)"
                      maxLength={8}
                      value={joinCodeInput}
                      onChange={(e) => onJoinCodeInputChange(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') onJoinRoom();
                      }}
                    />
                    <button className="btn-blue" onClick={onJoinRoom} style={{ flexShrink: 0 }}>
                      참가하기
                    </button>
                  </div>
                </div>
              ) : (
                <div className="invite-box">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 13,
                      fontWeight: 800,
                    }}
                  >
                    <span style={{ color: '#7dd3fc' }}>
                      {netRole === 'host' ? '👑 방장 (Host)' : '🎮 참가자 (Guest)'} · 초대 코드
                    </span>
                    <button className="btn-danger" onClick={onLeaveRoom} style={{ padding: '4px 10px' }}>
                      <LogOut size={13} /> 나가기
                    </button>
                  </div>
                  <div className="invite-code-big">{roomCode}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <button className="btn-ghost" onClick={copyCode}>
                      {copiedCode ? <Check size={14} color="#4ADE80" /> : <Copy size={14} />}
                      {copiedCode ? '코드 복사됨!' : '코드 복사'}
                    </button>
                    <button className="btn-blue" onClick={copyInviteLink}>
                      {copiedLink ? <Check size={14} /> : <Link2 size={14} />}
                      {copiedLink ? '초대 링크 복사됨!' : '초대 링크 복사'}
                    </button>
                  </div>
                  <div style={{ fontSize: 12, color: '#cbd5e1', textAlign: 'center' }}>
                    친구에게 코드나 링크를 보내면 최대 4명까지 함께 플레이할 수 있어요!
                  </div>
                </div>
              )}

              {netDetail && (
                <div
                  style={{
                    padding: '9px 12px',
                    borderRadius: 12,
                    fontSize: 13,
                    fontWeight: 700,
                    background:
                      netStatus === 'error'
                        ? 'rgba(239, 68, 68, 0.2)'
                        : netStatus === 'connected'
                          ? 'rgba(34, 197, 94, 0.16)'
                          : 'rgba(56, 189, 248, 0.16)',
                    color:
                      netStatus === 'error'
                        ? '#fca5a5'
                        : netStatus === 'connected'
                          ? '#86efac'
                          : '#bae6fd',
                  }}
                >
                  {netDetail}
                </div>
              )}
            </>
          ) : (
            <>
              <div>
                <label className="field-label">로컬 협동 인원 (한 키보드 공유)</label>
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
                  background: 'rgba(15, 23, 42, 0.65)',
                  border: '1px solid rgba(148,163,184,0.18)',
                  fontSize: 13,
                  color: '#cbd5e1',
                  lineHeight: 1.55,
                }}
              >
                <div style={{ fontWeight: 900, color: '#fde047', marginBottom: 4 }}>
                  🎯 플레이 규칙
                </div>
                • 출발하면 <b>절대 멈출 수 없습니다!</b> 오직 방향 전환만 가능해요.
                <br />• 두 플레이어가 동시에 누르면 <b>8방향 대각선</b> 이동이 됩니다!
                <br />• <b>벽에 살짝만 스쳐도 즉시 사망!</b> 모든 코인을 모아 골인하세요.
              </div>
            </>
          )}

          {/* Game Rules & Speed */}
          <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              <label className="field-label">키 랜덤 재추첨 규칙</label>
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
                <Gauge size={13} /> 이동 속도 배율
              </label>
              <div className="rules-bar">
                {[
                  [0.85, '0.85x 여유'],
                  [1.0, '1.0x 표준'],
                  [1.2, '1.2x 고속 🔥'],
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
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 className="card-title font-display" style={{ margin: 0 }}>
              <Users size={20} color="#38BDF8" /> 참가자 & 랜덤 WASD 배정 ({players.length}/4)
            </h2>
            <button
              className="btn-amber"
              disabled={!canControl || players.length < 2 || isShuffling}
              onClick={onShuffleKeys}
              style={{ padding: '7px 12px', fontSize: 13 }}
            >
              <Shuffle size={14} /> 키 추첨!
            </button>
          </div>

          <div className="roster-list">
            {[0, 1, 2, 3].map((slotIdx) => {
              const p = players[slotIdx];
              if (!p) {
                return (
                  <div key={slotIdx} className="player-row empty">
                    <div className="player-info-left">
                      <div className="player-avatar" style={{ background: 'rgba(148,163,184,0.15)' }}>
                        ＋
                      </div>
                      <span style={{ fontSize: 13, color: '#94a3b8' }}>
                        {mode === 'online' ? '초대 코드로 친구 대기 중...' : '빈 슬롯'}
                      </span>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={p.id}
                  className="player-row"
                  style={{ borderColor: `${p.color}55` }}
                >
                  <div className="player-info-left">
                    <div
                      className="player-avatar"
                      style={{ background: `${p.color}30`, border: `2px solid ${p.color}` }}
                    >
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
                            borderBottom: '1px dashed rgba(255,255,255,0.2)',
                            color: '#fff',
                            fontWeight: 800,
                            fontSize: 14,
                            width: 110,
                            outline: 'none',
                          }}
                        />
                      ) : (
                        <div style={{ fontWeight: 800, fontSize: 14, color: '#fff' }}>
                          {p.name} {p.isHost && <span style={{ color: '#FACC15' }}>👑</span>}
                        </div>
                      )}
                      <div style={{ fontSize: 11, color: p.color, fontWeight: 800 }}>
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

          {/* Selected Stage Card */}
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 16,
              background: `linear-gradient(135deg, ${worldTheme.bgGradient[0]}, ${worldTheme.bgGradient[1]})`,
              border: '1px solid rgba(255,255,255,0.16)',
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
                <span style={{ fontWeight: 900, fontSize: 15 }}>{stage.name}</span>
              </div>
              <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 4 }}>
                {worldTheme.name} · 총 {STAGES.length}개 스테이지 수록
              </div>
            </div>

            <button className="btn-ghost" onClick={onOpenStageSelect}>
              <Map size={15} /> 맵 선택
            </button>
          </div>

          {isGuest ? (
            <div
              style={{
                padding: '14px',
                borderRadius: 14,
                background: 'rgba(56, 189, 248, 0.14)',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                textAlign: 'center',
                fontWeight: 800,
                color: '#bae6fd',
              }}
            >
              ⏳ 방장이 게임을 시작할 때까지 기다리는 중...
            </div>
          ) : (
            <button
              className="btn-primary"
              disabled={!canStart}
              onClick={onStartGame}
              style={{ width: '100%', padding: '15px', fontSize: 18 }}
            >
              <Play size={20} fill="#ffffff" /> 모험 시작하기! ({stage.id} {stage.name})
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
