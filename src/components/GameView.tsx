import React, { useEffect, useRef } from 'react';
import { CANVAS_HEIGHT, CANVAS_WIDTH, GameEngine } from '../game/engine';
import { getKeyOwner, KEY_ARROWS } from '../game/keys';
import { renderGame } from '../game/renderer';
import { STAGES } from '../game/stages';
import { DirKey, EmoteBubble, GameMode, PlayerInfo } from '../game/types';
import { WORLD_THEMES } from '../game/worlds';
import {
  ArrowRight,
  Home,
  Map,
  Music,
  RotateCcw,
  Shuffle,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';

const QUICK_EMOTES = [
  { key: '1', text: '화이팅! 🔥' },
  { key: '2', text: '대각선! ↗️' },
  { key: '3', text: '죄송해요! 😅' },
  { key: '4', text: '나이스! ✨' },
];

interface GameViewProps {
  engineRef: React.MutableRefObject<GameEngine>;
  mode: GameMode;
  netRole: 'none' | 'host' | 'guest';
  roomCode: string;
  localPlayerId: string;
  players: PlayerInfo[];
  stageIdx: number;
  activeKeys: DirKey[];
  hudStats: {
    phase: string;
    coins: number;
    totalCoins: number;
    time: number;
    deaths: number;
    deathReason: string;
  };
  emotes: EmoteBubble[];
  shuffleToast: string | null;
  sfxMuted: boolean;
  bgmMuted: boolean;
  onToggleSfx: () => void;
  onToggleBgm: () => void;
  onRestart: () => void;
  onNextStage: () => void;
  onOpenStageSelect: () => void;
  onShuffleKeys: () => void;
  onBackToLobby: () => void;
  onSendEmote: (text: string) => void;
  onVirtualKey: (key: DirKey, down: boolean) => void;
  onTickFrame: (dt: number) => void;
}

export const GameView: React.FC<GameViewProps> = ({
  engineRef,
  mode,
  netRole,
  roomCode,
  localPlayerId,
  players,
  stageIdx,
  activeKeys,
  hudStats,
  emotes,
  shuffleToast,
  sfxMuted,
  bgmMuted,
  onToggleSfx,
  onToggleBgm,
  onRestart,
  onNextStage,
  onOpenStageSelect,
  onShuffleKeys,
  onBackToLobby,
  onSendEmote,
  onVirtualKey,
  onTickFrame,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tickRef = useRef(onTickFrame);
  const playersRef = useRef(players);

  useEffect(() => {
    tickRef.current = onTickFrame;
  }, [onTickFrame]);

  useEffect(() => {
    playersRef.current = players;
  }, [players]);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      tickRef.current(dt);

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderGame(ctx, engineRef.current, playersRef.current);
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [engineRef]);

  const stage = STAGES[stageIdx] ?? STAGES[0];
  const worldTheme = WORLD_THEMES[stage.world];
  const isHostOrLocal = mode === 'local' || netRole === 'host';

  const myPlayer =
    mode === 'online' ? players.find((p) => p.id === localPlayerId) : undefined;
  const myKeys = myPlayer?.assignedKeys ?? [];

  const activeSet = new Set(activeKeys);

  // Star preview for cleared modal
  const earnedStars =
    hudStats.deaths === 0 && hudStats.time <= stage.parTime * 1.2
      ? 3
      : hudStats.deaths <= 3 || hudStats.time <= stage.parTime * 1.4
        ? 2
        : 1;

  const renderLiveKey = (k: DirKey) => {
    const owner = getKeyOwner(players, k);
    const pressed = activeSet.has(k);
    const isMine = mode === 'local' || myKeys.includes(k);
    const bg = owner?.color ?? '#334155';

    return (
      <button
        key={k}
        type="button"
        className={`live-key ${pressed ? 'pressed' : ''} ${mode === 'online' && isMine ? 'mine' : ''}`}
        style={{ background: bg, opacity: mode === 'online' && !isMine ? 0.65 : 1 }}
        onPointerDown={(e) => {
          e.preventDefault();
          onVirtualKey(k, true);
        }}
        onPointerUp={() => onVirtualKey(k, false)}
        onPointerLeave={() => onVirtualKey(k, false)}
        onPointerCancel={() => onVirtualKey(k, false)}
      >
        <span style={{ fontSize: 16, lineHeight: 1 }}>
          {k} <span style={{ fontSize: 12 }}>{KEY_ARROWS[k]}</span>
        </span>
        <span className="live-key-owner">
          {owner ? `${owner.avatar}${owner.name}` : '-'}
        </span>
      </button>
    );
  };

  return (
    <div className="game-shell">
      {/* Top HUD Bar */}
      <div className="hud-top">
        <div className="hud-stage-info">
          <span className="world-pill" style={{ background: worldTheme.badgeColor }}>
            {stage.id} · {worldTheme.name}
          </span>
          <strong className="font-display" style={{ fontSize: 18 }}>
            {stage.name}
          </strong>
          {mode === 'online' && roomCode && (
            <span
              style={{
                fontSize: 12,
                fontWeight: 900,
                padding: '3px 9px',
                borderRadius: 8,
                background: 'rgba(56,189,248,0.18)',
                color: '#7dd3fc',
                letterSpacing: '0.1em',
              }}
            >
              방 {roomCode}
            </span>
          )}
        </div>

        <div className="hud-stats">
          <span className="stat-chip" style={{ color: '#FDE047' }}>
            🪙 {hudStats.coins}/{hudStats.totalCoins}
          </span>
          <span className="stat-chip" style={{ color: '#7DD3FC' }}>
            ⏱️ {hudStats.time.toFixed(1)}s
          </span>
          <span className="stat-chip" style={{ color: '#FCA5A5' }}>
            💀 {hudStats.deaths}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button className="btn-ghost" onClick={onRestart} title="재시작 (R)">
            <RotateCcw size={14} /> R
          </button>
          {isHostOrLocal && players.length >= 2 && (
            <button className="btn-ghost" onClick={onShuffleKeys} title="키 랜덤 재추첨">
              <Shuffle size={14} /> 키 재추첨
            </button>
          )}
          <button className="btn-ghost" onClick={onOpenStageSelect}>
            <Map size={14} /> 맵
          </button>
          <button className="btn-ghost" onClick={onToggleSfx} title="효과음 켜기/끄기">
            {sfxMuted ? <VolumeX size={14} color="#f87171" /> : <Volume2 size={14} color="#4ade80" />}
          </button>
          <button className="btn-ghost" onClick={onToggleBgm} title="배경음악 켜기/끄기">
            <Music size={14} color={bgmMuted ? '#94a3b8' : '#facc15'} />
          </button>
          <button className="btn-ghost" onClick={onBackToLobby}>
            <Home size={14} /> 로비
          </button>
        </div>
      </div>

      {/* Online personal key banner */}
      {mode === 'online' && myPlayer && (
        <div className="your-key-banner">
          <span>
            🎮 당신의 담당 키:{' '}
            {myKeys.map((k) => `[${k} ${KEY_ARROWS[k]}]`).join(' ')}
            {myKeys.length === 1
              ? '  (방향키 또는 스페이스바도 사용 가능!)'
              : '  (해당 방향키도 사용 가능!)'}
          </span>
          <span style={{ fontSize: 12, color: '#cbd5e1' }}>
            팀원과 동시에 누르면 대각선 이동!
          </span>
        </div>
      )}

      {/* Main Canvas Stage */}
      <div className="canvas-frame">
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          className="game-canvas"
        />

        {/* Shuffle notification toast */}
        {shuffleToast && (
          <div className="shuffle-toast">
            <Shuffle size={18} color="#FACC15" />
            <span className="font-display" style={{ fontSize: 16, color: '#FEF08A' }}>
              {shuffleToast}
            </span>
          </div>
        )}

        {/* Stage Clear Overlay */}
        {hudStats.phase === 'cleared' && (
          <div className="overlay-backdrop">
            <div className="clear-card">
              <div style={{ fontSize: 38, marginBottom: 4 }}>🎉</div>
              <h2 className="font-display" style={{ margin: 0, fontSize: 28, color: '#FDE047' }}>
                스테이지 {stage.id} 클리어!
              </h2>
              <p style={{ margin: '4px 0 14px', color: '#cbd5e1', fontSize: 14 }}>
                {stage.name} · 완벽한 협동이었어요!
              </p>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  gap: 8,
                  marginBottom: 16,
                }}
              >
                {[1, 2, 3].map((s) => (
                  <Star
                    key={s}
                    size={34}
                    fill={earnedStars >= s ? '#FACC15' : 'none'}
                    color={earnedStars >= s ? '#FACC15' : '#475569'}
                  />
                ))}
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 10,
                  marginBottom: 18,
                }}
              >
                <div className="stat-chip" style={{ justifyContent: 'center', padding: 10 }}>
                  ⏱️ 기록: {hudStats.time.toFixed(2)}s
                </div>
                <div className="stat-chip" style={{ justifyContent: 'center', padding: 10 }}>
                  💀 사망: {hudStats.deaths}회
                </div>
              </div>

              {isHostOrLocal ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {stageIdx < STAGES.length - 1 ? (
                    <button
                      className="btn-primary"
                      onClick={onNextStage}
                      style={{ width: '100%' }}
                    >
                      다음 스테이지 ({STAGES[stageIdx + 1].id}) <ArrowRight size={18} />
                    </button>
                  ) : (
                    <div
                      className="font-display"
                      style={{
                        padding: 12,
                        borderRadius: 12,
                        background: 'rgba(250, 204, 21, 0.2)',
                        color: '#FDE047',
                        fontSize: 18,
                      }}
                    >
                      🏆 모든 25개 스테이지 완전 정복!! 🏆
                    </div>
                  )}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <button className="btn-ghost" onClick={onRestart}>
                      <RotateCcw size={14} /> 다시 도전
                    </button>
                    <button className="btn-ghost" onClick={onOpenStageSelect}>
                      <Map size={14} /> 스테이지 선택
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ color: '#bae6fd', fontWeight: 800, fontSize: 14 }}>
                  ⏳ 방장이 다음 스테이지로 이동하는 중...
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Live WASD + Team Roster + Emotes */}
      <div className="hud-bottom">
        {/* Live WASD Cluster */}
        <div className="live-wasd-pad">
          <div />
          {renderLiveKey('W')}
          <div />
          {renderLiveKey('A')}
          {renderLiveKey('S')}
          {renderLiveKey('D')}
        </div>

        {/* Team Roster with floating emotes */}
        <div className="players-strip">
          {players.map((p) => {
            const latestEmote = [...emotes]
              .reverse()
              .find((em) => em.playerId === p.id);
            return (
              <div
                key={p.id}
                className="player-chip"
                style={{ borderColor: `${p.color}66` }}
              >
                {latestEmote && (
                  <div className="emote-bubble">{latestEmote.text}</div>
                )}
                <span style={{ fontSize: 18 }}>{p.avatar}</span>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 900, color: '#fff' }}>
                    {p.name}
                  </div>
                  <div style={{ display: 'flex', gap: 4, marginTop: 2 }}>
                    {p.assignedKeys.map((k) => (
                      <span
                        key={k}
                        style={{
                          fontSize: 10,
                          fontWeight: 900,
                          padding: '1px 5px',
                          borderRadius: 5,
                          background: activeSet.has(k) ? '#FFFFFF' : p.color,
                          color: activeSet.has(k) ? '#0F172A' : '#FFFFFF',
                        }}
                      >
                        {k}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Quick Emote Buttons */}
        <div className="emote-bar">
          {QUICK_EMOTES.map((em) => (
            <button
              key={em.key}
              className="emote-btn"
              onClick={() => onSendEmote(em.text)}
              title={`단축키 ${em.key}`}
            >
              <span style={{ opacity: 0.55, marginRight: 4 }}>{em.key}</span>
              {em.text}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
