import React, { useEffect, useRef } from 'react';
import { EMOTE_LIST } from '../game/emotes';
import { CANVAS_HEIGHT, CANVAS_WIDTH, GameEngine } from '../game/engine';
import { getKeyOwner, KEY_ARROWS } from '../game/keys';
import { renderGame } from '../game/renderer';
import { STAGES } from '../game/stages';
import { DirKey, EmoteBubble, GameMode, PlayerInfo } from '../game/types';
import { WORLD_THEMES } from '../game/worlds';
import {
  ArrowRight,
  Flag,
  Home,
  Map,
  Music,
  RotateCcw,
  Shuffle,
  Star,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface GameViewProps {
  engineRef: React.MutableRefObject<GameEngine>;
  mode: GameMode;
  netRole: 'none' | 'host' | 'guest';
  roomCode: string;
  isPublicRoom: boolean;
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
  emoteCooldownLeft: number;
  shuffleToast: string | null;
  sfxMuted: boolean;
  bgmMuted: boolean;
  wideCam: boolean;
  onToggleSfx: () => void;
  onToggleBgm: () => void;
  onToggleWideCam: () => void;
  onRestart: () => void;
  onNextStage: () => void;
  onOpenStageSelect: () => void;
  onShuffleKeys: () => void;
  onBackToLobby: () => void;
  onOpenReport: () => void;
  onSendEmote: (text: string) => void;
  onVirtualKey: (key: DirKey, down: boolean) => void;
  onTickFrame: (dt: number) => void;
}

export const GameView: React.FC<GameViewProps> = ({
  engineRef,
  mode,
  netRole,
  roomCode,
  isPublicRoom,
  localPlayerId,
  players,
  stageIdx,
  activeKeys,
  hudStats,
  emotes,
  emoteCooldownLeft,
  shuffleToast,
  sfxMuted,
  bgmMuted,
  wideCam,
  onToggleSfx,
  onToggleBgm,
  onToggleWideCam,
  onRestart,
  onNextStage,
  onOpenStageSelect,
  onShuffleKeys,
  onBackToLobby,
  onOpenReport,
  onSendEmote,
  onVirtualKey,
  onTickFrame,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const tickRef = useRef(onTickFrame);
  const playersRef = useRef(players);
  const emotesRef = useRef(emotes);

  useEffect(() => {
    tickRef.current = onTickFrame;
  }, [onTickFrame]);

  useEffect(() => {
    playersRef.current = players;
  }, [players]);

  useEffect(() => {
    emotesRef.current = emotes;
  }, [emotes]);

  // Crisp HiDPI 2K Canvas backing buffer sync (eliminates blurriness on PC displays!)
  useEffect(() => {
    const syncResolution = () => {
      const canvas = canvasRef.current;
      const frame = frameRef.current;
      if (!canvas || !frame) return;
      const rect = frame.getBoundingClientRect();
      // Supersample at >= 2x (up to 2.5x) for ultra-crisp lines, fonts & sprites
      const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 2.5);
      const targetW = Math.max(CANVAS_WIDTH * 2, Math.round(rect.width * dpr));
      const targetH = Math.max(CANVAS_HEIGHT * 2, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    syncResolution();
    const ro = new ResizeObserver(syncResolution);
    if (frameRef.current) ro.observe(frameRef.current);
    window.addEventListener('resize', syncResolution);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', syncResolution);
    };
  }, []);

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
          const scaleX = canvas.width / CANVAS_WIDTH;
          const scaleY = canvas.height / CANVAS_HEIGHT;
          renderGame(ctx, engineRef.current, playersRef.current, emotesRef.current, scaleX, scaleY);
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

  const earnedStars =
    hudStats.deaths === 0 && hudStats.time <= stage.parTime * 1.2
      ? 3
      : hudStats.deaths <= 3 || hudStats.time <= stage.parTime * 1.4
        ? 2
        : 1;

  const dirEmotes = EMOTE_LIST.filter((e) => e.category === 'dir');
  const coopEmotes = EMOTE_LIST.filter((e) => e.category === 'coop' || e.category === 'friendly');
  const spicyEmotes = EMOTE_LIST.filter((e) => e.privateOnly);

  const renderLiveKey = (k: DirKey) => {
    const owner = getKeyOwner(players, k);
    const pressed = activeSet.has(k);
    const isMine = mode === 'local' || myKeys.includes(k);
    const bg = owner?.color ?? '#94A3B8';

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
        <span style={{ fontSize: 17, lineHeight: 1 }}>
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
      {/* Compact Single-Row Top Notebook Bar */}
      <div className="hud-top">
        <div className="hud-stage-info">
          <span className="world-pill" style={{ background: worldTheme.badgeColor }}>
            {stage.id} · {worldTheme.name}
          </span>
          <strong className="font-display hud-stage-title">{stage.name}</strong>
          {mode === 'online' && roomCode && (
            <span className="room-pill">
              {isPublicRoom ? '🌍 공개' : '🔒 비공개'} {roomCode}
            </span>
          )}
        </div>

        <div className="hud-stats">
          <span className="stat-chip" style={{ background: 'var(--paper-yellow)' }}>
            🪙 {hudStats.coins}/{hudStats.totalCoins}
          </span>
          <span className="stat-chip" style={{ background: 'var(--paper-sky)' }}>
            ⏱️ {hudStats.time.toFixed(1)}s
          </span>
          <span className="stat-chip" style={{ background: 'var(--paper-peach)' }}>
            💀 {hudStats.deaths}
          </span>
        </div>

        <div className="hud-actions">
          <button
            className="btn-ghost btn-compact"
            onClick={onToggleWideCam}
            title="시야 넓히기/기본 (V)"
            style={wideCam ? { background: 'var(--paper-yellow)' } : undefined}
          >
            {wideCam ? <ZoomIn size={14} /> : <ZoomOut size={14} />}
            {wideCam ? '기본시야' : '넓은시야'}
          </button>
          <button className="btn-ghost btn-compact" onClick={onRestart} title="재시작 (R)">
            <RotateCcw size={14} /> R
          </button>
          {isHostOrLocal && players.length >= 2 && (
            <button className="btn-ghost btn-compact" onClick={onShuffleKeys} title="키 랜덤 재추첨">
              <Shuffle size={14} /> 재추첨
            </button>
          )}
          <button className="btn-ghost btn-compact" onClick={onOpenStageSelect}>
            <Map size={14} /> 지도
          </button>
          <button className="btn-ghost btn-compact" onClick={onToggleSfx} title="효과음 켜기/끄기">
            {sfxMuted ? <VolumeX size={15} color="#C2410C" /> : <Volume2 size={15} color="#2E7D32" />}
          </button>
          <button className="btn-ghost btn-compact" onClick={onToggleBgm} title="힐링 배경음악 켜기/끄기">
            <Music size={15} color={bgmMuted ? '#8D7B6C' : '#B45309'} />
          </button>
          {isPublicRoom && netRole === 'guest' && (
            <button
              className="btn-ghost btn-compact"
              onClick={onOpenReport}
              title="이 공개방 신고하기"
            >
              <Flag size={14} color="#DC2626" /> 신고
            </button>
          )}
          <button className="btn-ghost btn-compact" onClick={onBackToLobby}>
            <Home size={14} /> 수첩
          </button>
        </div>
      </div>

      {/* Gentle mobile portrait tip (hidden automatically on PC & landscape) */}
      <div className="portrait-rotate-hint">
        📱 화면을 가로로 돌리면 훨씬 넓고 편하게 플레이할 수 있어요!
      </div>

      {/* PC Widescreen Workspace: Razor-Sharp 2K Canvas Left + Sketchbook Sidebar Right */}
      <div className="game-main-row">
        <div className="canvas-stage-wrap">
          <div className="canvas-frame" ref={frameRef}>
            <canvas
              ref={canvasRef}
              width={CANVAS_WIDTH * 2}
              height={CANVAS_HEIGHT * 2}
              className="game-canvas"
            />

            {shuffleToast && (
              <div className="shuffle-toast">
                <Shuffle size={18} color="#4A3B32" />
                <span className="font-display" style={{ fontSize: 18, color: 'var(--ink)' }}>
                  {shuffleToast}
                </span>
              </div>
            )}

            {hudStats.phase === 'cleared' && (
              <div className="overlay-backdrop">
                <div className="clear-card">
                  <div style={{ fontSize: 40, marginBottom: 4 }}>🌼</div>
                  <h2 className="font-display" style={{ margin: 0, fontSize: 32, color: 'var(--ink)' }}>
                    스테이지 {stage.id} 클리어!
                  </h2>
                  <p style={{ margin: '4px 0 14px', color: 'var(--ink-muted)', fontSize: 18 }}>
                    {stage.name} · 정말 멋진 호흡이었어요!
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
                        size={36}
                        fill={earnedStars >= s ? '#EAB308' : 'none'}
                        color={earnedStars >= s ? '#A16207' : '#C5B8A5'}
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
                    <div className="stat-chip" style={{ justifyContent: 'center', padding: 9, background: 'var(--paper-sky)' }}>
                      ⏱️ 기록 {hudStats.time.toFixed(2)}s
                    </div>
                    <div className="stat-chip" style={{ justifyContent: 'center', padding: 9, background: 'var(--paper-peach)' }}>
                      💀 실수 {hudStats.deaths}회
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
                          다음 코스 ({STAGES[stageIdx + 1].id}) <ArrowRight size={18} />
                        </button>
                      ) : (
                        <div
                          className="font-display"
                          style={{
                            padding: 12,
                            borderRadius: 12,
                            background: 'var(--paper-yellow)',
                            border: '2px solid var(--ink)',
                            color: 'var(--ink)',
                            fontSize: 20,
                          }}
                        >
                          🏆 {STAGES.length}개 극악 코스 전부 정복!! 🏆
                        </div>
                      )}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <button className="btn-ghost" onClick={onRestart}>
                          <RotateCcw size={14} /> 다시 도전
                        </button>
                        <button className="btn-ghost" onClick={onOpenStageSelect}>
                          <Map size={14} /> 지도 보기
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ color: 'var(--ink-muted)', fontWeight: 700, fontSize: 17 }}>
                      ☕ 방장이 다음 페이지를 펼치는 중...
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Sketchbook Sidebar */}
        <aside className="game-sidebar">
          {mode === 'online' && myPlayer && (
            <div className="sidebar-my-key">
              <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>✏️ 내 담당 키</div>
              <div style={{ fontSize: 19, fontWeight: 700, color: 'var(--ink)' }}>
                {myKeys.map((k) => `[${k} ${KEY_ARROWS[k]}]`).join(' ')}
              </div>
            </div>
          )}

          {/* Live WASD Cluster */}
          <div className="sidebar-section">
            <div className="sidebar-label">⌨️ 실시간 키 입력</div>
            <div className="live-wasd-pad" style={{ margin: '0 auto' }}>
              <div />
              {renderLiveKey('W')}
              <div />
              {renderLiveKey('A')}
              {renderLiveKey('S')}
              {renderLiveKey('D')}
            </div>
          </div>

          {/* Team Roster */}
          <div className="sidebar-section">
            <div className="sidebar-label">🌿 친구 ({players.length}명)</div>
            <div className="sidebar-players">
              {players.map((p) => {
                const latestEmote = [...emotes]
                  .reverse()
                  .find((em) => em.playerId === p.id);
                return (
                  <div key={p.id} className="player-chip">
                    {latestEmote && (
                      <div className="emote-bubble">{latestEmote.text}</div>
                    )}
                    <span style={{ fontSize: 17 }}>{p.avatar}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 700,
                          color: 'var(--ink)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {p.name}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 3 }}>
                      {p.assignedKeys.map((k) => (
                        <span
                          key={k}
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            padding: '0px 5px',
                            borderRadius: 6,
                            border: '1.5px solid var(--ink)',
                            background: activeSet.has(k) ? '#FFFDF7' : p.color,
                            color: activeSet.has(k) ? '#4A3B32' : '#FFFDF7',
                          }}
                        >
                          {k}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Direction Callouts (1~4) */}
          <div className="sidebar-section">
            <div className="sidebar-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>🧭 방향 지시 (1~4)</span>
              {emoteCooldownLeft > 0 && (
                <span style={{ fontSize: 12, color: '#B45309' }}>
                  ⏳ {(emoteCooldownLeft / 1000).toFixed(1)}s
                </span>
              )}
            </div>
            <div className="emote-grid">
              {dirEmotes.map((em) => (
                <button
                  key={em.id}
                  className="emote-btn emote-dir"
                  disabled={emoteCooldownLeft > 0}
                  onClick={() => onSendEmote(em.text)}
                  title={em.keyHint ? `단축키 ${em.keyHint}` : undefined}
                >
                  {em.keyHint && <span className="emote-key">{em.keyHint}</span>}
                  {em.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Tactical & Healing Emotes (5~0 + click) */}
          <div className="sidebar-section">
            <div className="sidebar-label">💬 소통 말풍선 (5~0)</div>
            <div className="emote-grid">
              {coopEmotes.map((em) => (
                <button
                  key={em.id}
                  className="emote-btn"
                  disabled={emoteCooldownLeft > 0}
                  onClick={() => onSendEmote(em.text)}
                  title={em.keyHint ? `단축키 ${em.keyHint}` : undefined}
                >
                  {em.keyHint && <span className="emote-key">{em.keyHint}</span>}
                  {em.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Private/Local Only Spicy Emotes (Hidden in Public Rooms!) */}
          {isPublicRoom ? (
            <div className="public-manner-note">
              🌿 공개방 매너 모드 · 도발 말풍선 차단됨
            </div>
          ) : (
            <div className="sidebar-section">
              <div className="sidebar-label">😈 비공개 전용</div>
              <div className="emote-grid">
                {spicyEmotes.map((em) => (
                  <button
                    key={em.id}
                    className="emote-btn emote-spicy"
                    disabled={emoteCooldownLeft > 0}
                    onClick={() => onSendEmote(em.text)}
                  >
                    {em.shortLabel}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
