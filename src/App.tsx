import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameView } from './components/GameView';
import { LobbyView } from './components/LobbyView';
import { StageSelectModal } from './components/StageSelectModal';
import { GameEngine } from './game/engine';
import { distributeRandomKeys, getKeyOwner } from './game/keys';
import { sound } from './game/sound';
import { preloadSprites } from './game/sprites';
import { STAGES } from './game/stages';
import {
  loadNickname,
  loadProgress,
  ProgressMap,
  saveNickname,
  saveStageResult,
} from './game/storage';
import {
  DirKey,
  EmoteBubble,
  GameMode,
  PLAYER_PALETTE,
  PlayerInfo,
  ShuffleMode,
} from './game/types';
import {
  makePlayerSlot,
  MultiplayerClient,
  normalizeRoomCode,
} from './net/multiplayer';

const DEFAULT_LOCAL_NAMES = ['솔이', '개굴이', '나비', '여우'];

function buildLocalPlayers(count: number, existing?: PlayerInfo[]): PlayerInfo[] {
  const list: PlayerInfo[] = [];
  for (let i = 0; i < count; i++) {
    const pal = PLAYER_PALETTE[i % PLAYER_PALETTE.length];
    const prev = existing?.[i];
    list.push({
      id: `local-${i}`,
      name: prev?.name || DEFAULT_LOCAL_NAMES[i] || `${pal.label} 친구`,
      color: pal.color,
      accent: pal.accent,
      avatar: pal.avatar,
      assignedKeys: [],
      isHost: i === 0,
      connected: true,
    });
  }
  return distributeRandomKeys(list, false);
}

const KEY_CODE_TO_DIR: Record<string, DirKey> = {
  KeyW: 'W',
  ArrowUp: 'W',
  KeyA: 'A',
  ArrowLeft: 'A',
  KeyS: 'S',
  ArrowDown: 'S',
  KeyD: 'D',
  ArrowRight: 'D',
};

const QUICK_EMOTE_KEYS: Record<string, string> = {
  Digit1: '화이팅! 🌿',
  Digit2: '대각선! ↗️',
  Digit3: '앗 죄송! 😅',
  Digit4: '좋았어! ✨',
  Digit5: '??? ❓',
  Digit6: '🖕',
  Digit7: '뭐하세요',
  Digit8: '그만합시다',
};

export const App: React.FC = () => {
  const [screen, setScreen] = useState<'lobby' | 'game'>('lobby');
  const [mode, setMode] = useState<GameMode>('online');
  const [nickname, setNickname] = useState<string>(() => loadNickname() || '솔이');
  const [localCount, setLocalCount] = useState<number>(2);
  const [players, setPlayers] = useState<PlayerInfo[]>(() =>
    distributeRandomKeys(
      [makePlayerSlot(0, 'preview-host', loadNickname() || '솔이', true)],
      false
    )
  );
  const [stageIdx, setStageIdx] = useState<number>(0);
  const [shuffleMode, setShuffleMode] = useState<ShuffleMode>('per-stage');
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1.0);
  const [progress, setProgress] = useState<ProgressMap>(() => loadProgress());
  const [stageSelectOpen, setStageSelectOpen] = useState(false);
  const [isShuffling, setIsShuffling] = useState(false);
  const [shuffleToast, setShuffleToast] = useState<string | null>(null);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [bgmMuted, setBgmMuted] = useState(true);
  const [wideCam, setWideCam] = useState(false);
  const [emotes, setEmotes] = useState<EmoteBubble[]>([]);

  // Online state
  const [netRole, setNetRole] = useState<'none' | 'host' | 'guest'>('none');
  const [netStatus, setNetStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [netDetail, setNetDetail] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return normalizeRoomCode(params.get('room') || '');
  });

  // Live HUD state (updated cleanly at ~20fps or on state change)
  const [activeKeys, setActiveKeys] = useState<DirKey[]>([]);
  const [hudStats, setHudStats] = useState({
    phase: 'ready',
    coins: 0,
    totalCoins: 3,
    time: 0,
    deaths: 0,
    deathReason: '',
  });

  // Refs for stable 60fps simulation & multiplayer callbacks
  const playersRef = useRef(players);
  const stageIdxRef = useRef(stageIdx);
  const shuffleModeRef = useRef(shuffleMode);
  const speedMulRef = useRef(speedMultiplier);
  const screenRef = useRef(screen);
  const modeRef = useRef(mode);
  const netRoleRef = useRef(netRole);

  useEffect(() => { playersRef.current = players; }, [players]);
  useEffect(() => { stageIdxRef.current = stageIdx; }, [stageIdx]);
  useEffect(() => { shuffleModeRef.current = shuffleMode; }, [shuffleMode]);
  useEffect(() => { speedMulRef.current = speedMultiplier; }, [speedMultiplier]);
  useEffect(() => { screenRef.current = screen; }, [screen]);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { netRoleRef.current = netRole; }, [netRole]);

  // Input state maps: playerId -> Set<DirKey>
  const playerHeldKeysRef = useRef<Map<string, Set<DirKey>>>(new Map());
  const localHeldKeysRef = useRef<Set<DirKey>>(new Set());

  const showToast = useCallback((msg: string) => {
    setShuffleToast(msg);
    window.setTimeout(() => {
      setShuffleToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  const pushEmote = useCallback((playerId: string, text: string) => {
    const p = playersRef.current.find((pl) => pl.id === playerId) ?? playersRef.current[0];
    if (!p) return;
    sound.playEmote();
    const id = `${Date.now()}-${Math.random()}`;
    setEmotes((prev) => [
      ...prev.slice(-8),
      {
        id,
        playerId: p.id,
        playerName: p.name,
        color: p.color,
        text,
        createdAt: Date.now(),
      },
    ]);
    window.setTimeout(() => {
      setEmotes((prev) => prev.filter((e) => e.id !== id));
    }, 2300);
  }, []);

  // Multiplayer client ref
  const netRef = useRef<MultiplayerClient | null>(null);

  const syncLobbyFromHost = useCallback(
    (
      nextPlayers: PlayerInfo[],
      nextStageIdx: number,
      nextShuffleMode: ShuffleMode,
      started: boolean,
      nextSpeed: number
    ) => {
      if (netRef.current?.role === 'host') {
        netRef.current.broadcastLobby(
          nextPlayers,
          nextStageIdx,
          nextShuffleMode,
          started,
          nextSpeed
        );
      }
    },
    []
  );

  // Authoritative Game Engine ref
  const engineRef = useRef<GameEngine>(
    new GameEngine(STAGES[0], 0, {})
  );

  const shufflePlayersNow = useCallback(
    (animate: boolean, toastText?: string) => {
      const current = playersRef.current;
      if (current.length < 2) return;

      const commit = () => {
        const next = distributeRandomKeys(playersRef.current, true);
        setPlayers(next);
        playersRef.current = next;
        // Clear stale held keys on shuffle
        playerHeldKeysRef.current.clear();
        localHeldKeysRef.current.clear();
        engineRef.current.setHeldKeys(new Set());
        sound.playRouletteDone();
        if (toastText) showToast(toastText);
        syncLobbyFromHost(
          next,
          stageIdxRef.current,
          shuffleModeRef.current,
          screenRef.current === 'game',
          speedMulRef.current
        );
        if (netRef.current?.role === 'host') {
          netRef.current.broadcast({ type: 'event', kind: 'shuffle' });
        }
      };

      if (!animate) {
        commit();
        return;
      }

      setIsShuffling(true);
      let ticks = 0;
      const timer = window.setInterval(() => {
        ticks++;
        sound.playRouletteTick();
        setPlayers((prev) => distributeRandomKeys(prev, false));
        if (ticks >= 8) {
          window.clearInterval(timer);
          setIsShuffling(false);
          commit();
        }
      }, 75);
    },
    [showToast, syncLobbyFromHost]
  );

  // Wire engine callbacks
  useEffect(() => {
    const engine = engineRef.current;
    engine.callbacks = {
      onStartMove: () => {
        sound.playStart();
        if (netRef.current?.role === 'host') {
          netRef.current.broadcast({ type: 'event', kind: 'start' });
        }
      },
      onTurn: () => {
        sound.playTurn();
      },
      onCoin: (x, y, collected) => {
        sound.playCoin(collected - 1);
        if (netRef.current?.role === 'host') {
          netRef.current.broadcast({ type: 'event', kind: 'coin', x, y });
        }
      },
      onGoalUnlock: () => {
        sound.playGoalUnlock();
      },
      onSwitch: (_which, x, y) => {
        sound.playSwitch();
        if (netRef.current?.role === 'host') {
          netRef.current.broadcast({ type: 'event', kind: 'switch', x, y });
        }
      },
      onPortal: (x, y) => {
        sound.playPortal();
        if (netRef.current?.role === 'host') {
          netRef.current.broadcast({ type: 'event', kind: 'portal', x, y });
        }
      },
      onDeath: (x, y, reason) => {
        sound.playDeath();
        if (netRef.current?.role === 'host') {
          netRef.current.broadcast({ type: 'event', kind: 'death', x, y, reason });
        }
        if (
          shuffleModeRef.current === 'per-death' &&
          playersRef.current.length >= 2 &&
          (modeRef.current === 'local' || netRoleRef.current === 'host')
        ) {
          window.setTimeout(() => {
            shufflePlayersNow(false, '🔥 사망 페널티! WASD 키가 재추첨되었습니다!');
          }, 420);
        }
      },
      onClear: (time, deaths) => {
        sound.playClear();
        const st = STAGES[stageIdxRef.current];
        if (st) {
          const updated = saveStageResult(st.id, time, deaths, st.parTime);
          setProgress(updated);
        }
        if (netRef.current?.role === 'host') {
          netRef.current.broadcast({ type: 'event', kind: 'clear' });
        }
      },
    };
  }, [shufflePlayersNow]);

  // Preload 2D sprites on mount
  useEffect(() => {
    preloadSprites();
  }, []);

  // Sync engine speed multiplier & camera zoom
  useEffect(() => {
    engineRef.current.speedMultiplier = speedMultiplier;
  }, [speedMultiplier]);

  useEffect(() => {
    engineRef.current.camZoom = wideCam ? 0.78 : 1.0;
    engineRef.current.snapCameraToPlayer();
  }, [wideCam]);

  // Compute merged held keys for Host / Local engine
  const recomputeMergedKeys = useCallback(() => {
    const merged = new Set<DirKey>();
    if (modeRef.current === 'local') {
      for (const k of localHeldKeysRef.current) merged.add(k);
    } else if (netRoleRef.current === 'host') {
      const hostId = netRef.current?.localPlayerId ?? '';
      const hostPlayer = playersRef.current.find((p) => p.id === hostId);
      for (const k of localHeldKeysRef.current) {
        if (!hostPlayer || hostPlayer.assignedKeys.includes(k)) {
          merged.add(k);
        }
      }
      for (const [pid, keySet] of playerHeldKeysRef.current.entries()) {
        const pl = playersRef.current.find((p) => p.id === pid);
        if (!pl) continue;
        for (const k of keySet) {
          if (pl.assignedKeys.includes(k)) merged.add(k);
        }
      }
    }
    engineRef.current.setHeldKeys(merged);
  }, []);

  // Initialize MultiplayerClient once
  useEffect(() => {
    const client = new MultiplayerClient({
      onRoomReady: (code) => {
        setRoomCode(code);
        const hostPlayer = makePlayerSlot(0, client.localPlayerId, nickname, true);
        const assigned = distributeRandomKeys([hostPlayer], false);
        setPlayers(assigned);
        playersRef.current = assigned;
      },
      onStatusChange: (status, detail) => {
        setNetStatus(status);
        if (detail) setNetDetail(detail);
      },
      onLobbySync: (msg) => {
        setRoomCode(msg.roomCode);
        setPlayers(msg.players);
        playersRef.current = msg.players;
        setShuffleMode(msg.shuffleMode);
        setSpeedMultiplier(msg.speedMultiplier);
        if (msg.stageIdx !== stageIdxRef.current) {
          setStageIdx(msg.stageIdx);
          stageIdxRef.current = msg.stageIdx;
          const st = STAGES[msg.stageIdx] ?? STAGES[0];
          engineRef.current.loadStage(st, msg.stageIdx, true);
          sound.setWorldTheme(st.worldIndex);
        }
        if (msg.started) {
          setScreen('game');
        } else {
          setScreen('lobby');
        }
      },
      onGuestInput: (playerId, key, down) => {
        let set = playerHeldKeysRef.current.get(playerId);
        if (!set) {
          set = new Set();
          playerHeldKeysRef.current.set(playerId, set);
        }
        if (down) set.add(key);
        else set.delete(key);
        recomputeMergedKeys();
      },
      onStateSnapshot: (snap) => {
        if (snap.stageIdx !== engineRef.current.stageIdx) {
          const st = STAGES[snap.stageIdx] ?? STAGES[0];
          engineRef.current.loadStage(st, snap.stageIdx, false);
          setStageIdx(snap.stageIdx);
          sound.setWorldTheme(st.worldIndex);
        }
        const firstKey = snap.activeKeys[0];
        const owner = firstKey ? getKeyOwner(playersRef.current, firstKey) : undefined;
        engineRef.current.applySnapshot(snap, owner?.color ?? '#FFE066');
      },
      onEvent: (ev) => {
        const eng = engineRef.current;
        if (ev.kind === 'coin') {
          sound.playCoin(eng.getCollectedCount());
          if (ev.x !== undefined && ev.y !== undefined) {
            eng.spawnBurst(ev.x, ev.y, '#FFD700', 12);
          }
        } else if (ev.kind === 'death') {
          sound.playDeath();
          eng.shakeTime = 0.14;
          eng.shakeMagnitude = 3.2;
          if (ev.x !== undefined && ev.y !== undefined) {
            eng.spawnBurst(ev.x, ev.y, '#FF5E6C', 24);
            if (ev.reason) eng.addFloatingText(ev.x, ev.y - 16, ev.reason, '#FF8A94');
          }
        } else if (ev.kind === 'clear') {
          sound.playClear();
          eng.spawnConfetti(eng.goalPos.x, eng.goalPos.y);
          const st = STAGES[stageIdxRef.current];
          if (st) {
            setProgress(saveStageResult(st.id, eng.stageTime, eng.deaths, st.parTime));
          }
        } else if (ev.kind === 'switch') {
          sound.playSwitch();
          if (ev.x !== undefined && ev.y !== undefined) {
            eng.spawnBurst(ev.x, ev.y, '#4ADE80', 16);
          }
        } else if (ev.kind === 'portal') {
          sound.playPortal();
          if (ev.x !== undefined && ev.y !== undefined) {
            eng.spawnBurst(ev.x, ev.y, '#C084FC', 16);
          }
        } else if (ev.kind === 'start') {
          sound.playStart();
        } else if (ev.kind === 'shuffle') {
          sound.playRouletteDone();
          showToast('🎲 WASD 담당 키가 새롭게 배정되었습니다!');
        }
      },
      onEmote: (playerId, text) => {
        pushEmote(playerId, text);
      },
      onRestartRequest: () => {
        if (netRoleRef.current === 'host') {
          engineRef.current.resetAttempt();
        }
      },
      onHostDisconnected: () => {
        setNetStatus('error');
        setNetDetail('호스트와의 연결이 종료되었습니다.');
        setNetRole('none');
        setRoomCode('');
        setScreen('lobby');
      },
    });

    client.handleGuestJoined = (playerId, name) => {
      const current = playersRef.current;
      if (current.some((p) => p.id === playerId)) return;
      const next = distributeRandomKeys(
        [...current, makePlayerSlot(current.length, playerId, name, false)],
        false
      );
      setPlayers(next);
      playersRef.current = next;
      sound.playRouletteDone();
      syncLobbyFromHost(
        next,
        stageIdxRef.current,
        shuffleModeRef.current,
        screenRef.current === 'game',
        speedMulRef.current
      );
    };

    client.handleGuestLeft = (playerId) => {
      playerHeldKeysRef.current.delete(playerId);
      const remaining = playersRef.current.filter((p) => p.id !== playerId);
      const reassigned = distributeRandomKeys(remaining, false);
      setPlayers(reassigned);
      playersRef.current = reassigned;
      recomputeMergedKeys();
      syncLobbyFromHost(
        reassigned,
        stageIdxRef.current,
        shuffleModeRef.current,
        screenRef.current === 'game',
        speedMulRef.current
      );
    };

    netRef.current = client;

    // Auto-join immediately if user opened an invite link (?room=XXXXX)
    const params = new URLSearchParams(window.location.search);
    const urlRoom = normalizeRoomCode(params.get('room') || '');
    if (urlRoom.length >= 3) {
      const savedName = loadNickname();
      const autoName =
        savedName && savedName !== '솔이'
          ? savedName
          : `친구${Math.floor(10 + Math.random() * 89)}`;
      setNickname(autoName);
      setMode('online');
      modeRef.current = 'online';
      setNetRole('guest');
      netRoleRef.current = 'guest';
      setRoomCode(urlRoom);
      setJoinCodeInput(urlRoom);
      setNetStatus('connecting');
      setNetDetail(`초대 링크로 방 [${urlRoom}]에 바로 입장하는 중...`);
      client.joinRoom(urlRoom, autoName);
    }

    return () => {
      client.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load stage helper
  const loadStageByIdx = useCallback(
    (idx: number, maybeShuffle: boolean) => {
      const safeIdx = Math.max(0, Math.min(STAGES.length - 1, idx));
      const st = STAGES[safeIdx];
      setStageIdx(safeIdx);
      stageIdxRef.current = safeIdx;
      sound.setWorldTheme(st.worldIndex);

      let nextPlayers = playersRef.current;
      if (maybeShuffle && shuffleModeRef.current === 'per-stage' && nextPlayers.length >= 2) {
        nextPlayers = distributeRandomKeys(nextPlayers, true);
        setPlayers(nextPlayers);
        playersRef.current = nextPlayers;
        sound.playRouletteDone();
        showToast(`🎲 스테이지 ${st.id} 시작! WASD 키가 재추첨되었습니다!`);
        if (netRef.current?.role === 'host') {
          netRef.current.broadcast({ type: 'event', kind: 'shuffle' });
        }
      }

      playerHeldKeysRef.current.clear();
      localHeldKeysRef.current.clear();
      engineRef.current.loadStage(st, safeIdx, true);
      engineRef.current.setHeldKeys(new Set());

      syncLobbyFromHost(
        nextPlayers,
        safeIdx,
        shuffleModeRef.current,
        screenRef.current === 'game',
        speedMulRef.current
      );
    },
    [showToast, syncLobbyFromHost]
  );

  // Trigger virtual or keyboard directional key
  const handleDirInput = useCallback(
    (dir: DirKey, down: boolean) => {
      sound.unlock();
      if (screenRef.current !== 'game') return;

      if (modeRef.current === 'local') {
        if (down) localHeldKeysRef.current.add(dir);
        else localHeldKeysRef.current.delete(dir);
        recomputeMergedKeys();
        return;
      }

      // Online mode: only allow keys assigned to this player
      const myId = netRef.current?.localPlayerId ?? '';
      const me = playersRef.current.find((p) => p.id === myId);
      if (!me || !me.assignedKeys.includes(dir)) return;

      if (netRoleRef.current === 'host') {
        if (down) localHeldKeysRef.current.add(dir);
        else localHeldKeysRef.current.delete(dir);
        recomputeMergedKeys();
      } else if (netRoleRef.current === 'guest') {
        const had = localHeldKeysRef.current.has(dir);
        if (down && !had) {
          localHeldKeysRef.current.add(dir);
          netRef.current?.sendInput(dir, true);
        } else if (!down && had) {
          localHeldKeysRef.current.delete(dir);
          netRef.current?.sendInput(dir, false);
        }
      }
    },
    [recomputeMergedKeys]
  );

  // Global keyboard listener during gameplay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (screenRef.current !== 'game') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      // Quick emotes 1..4
      if (QUICK_EMOTE_KEYS[e.code]) {
        if (!e.repeat) {
          const text = QUICK_EMOTE_KEYS[e.code];
          if (modeRef.current === 'online') {
            netRef.current?.sendEmote(text);
          } else {
            pushEmote(playersRef.current[0]?.id ?? 'local-0', text);
          }
        }
        return;
      }

      // Camera zoom toggle V
      if (e.code === 'KeyV' && !e.repeat) {
        setWideCam((prev) => !prev);
        return;
      }

      // Restart shortcut R
      if (e.code === 'KeyR' && !e.repeat) {
        if (modeRef.current === 'local' || netRoleRef.current === 'host') {
          engineRef.current.resetAttempt();
        } else {
          netRef.current?.sendToHost({ type: 'request_restart' });
        }
        return;
      }

      // Spacebar ergonomic shortcut:
      // - If dead/cleared and host/local: quick restart/next
      // - If online and player owns exactly 1 key: Space acts as that key!
      if (e.code === 'Space') {
        e.preventDefault();
        if (modeRef.current === 'online') {
          const myId = netRef.current?.localPlayerId ?? '';
          const me = playersRef.current.find((p) => p.id === myId);
          if (me && me.assignedKeys.length === 1) {
            handleDirInput(me.assignedKeys[0], true);
            return;
          }
        }
        if (!e.repeat && engineRef.current.phase === 'dead') {
          if (modeRef.current === 'local' || netRoleRef.current === 'host') {
            engineRef.current.resetAttempt();
          }
        }
        return;
      }

      const dir = KEY_CODE_TO_DIR[e.code];
      if (dir) {
        e.preventDefault();
        handleDirInput(dir, true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (screenRef.current !== 'game') return;

      if (e.code === 'Space' && modeRef.current === 'online') {
        const myId = netRef.current?.localPlayerId ?? '';
        const me = playersRef.current.find((p) => p.id === myId);
        if (me && me.assignedKeys.length === 1) {
          handleDirInput(me.assignedKeys[0], false);
          return;
        }
      }

      const dir = KEY_CODE_TO_DIR[e.code];
      if (dir) {
        handleDirInput(dir, false);
      }
    };

    const onBlur = () => {
      if (modeRef.current === 'online' && netRoleRef.current === 'guest') {
        for (const k of localHeldKeysRef.current) {
          netRef.current?.sendInput(k, false);
        }
      }
      localHeldKeysRef.current.clear();
      recomputeMergedKeys();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [handleDirInput, pushEmote, recomputeMergedKeys]);

  // 60fps simulation tick + network state broadcast (Host) + HUD sync
  const netBroadcastAccumRef = useRef(0);
  const hudSyncAccumRef = useRef(0);

  const handleTickFrame = useCallback((dt: number) => {
    const engine = engineRef.current;

    if (modeRef.current === 'local' || netRoleRef.current === 'host') {
      const heldArr = Array.from(engine.heldKeys);
      const owner = heldArr[0] ? getKeyOwner(playersRef.current, heldArr[0]) : undefined;
      engine.update(dt, owner?.color ?? '#FFE066');

      if (netRoleRef.current === 'host' && netRef.current) {
        netBroadcastAccumRef.current += dt;
        if (netBroadcastAccumRef.current >= 1 / 30) {
          netBroadcastAccumRef.current = 0;
          netRef.current.broadcast({
            type: 'state',
            snapshot: engine.toSnapshot(),
          });
        }
      }
    // Guest runs lightweight visual particles, floating text & smooth camera follow
    } else {
      engine.updateVisuals(dt);
      engine.updateCamera(dt);
    }

    hudSyncAccumRef.current += dt;
    if (hudSyncAccumRef.current >= 0.05) {
      hudSyncAccumRef.current = 0;
      setActiveKeys(Array.from(engine.heldKeys));
      setHudStats({
        phase: engine.phase,
        coins: engine.getCollectedCount(),
        totalCoins: engine.coins.length,
        time: engine.stageTime,
        deaths: engine.deaths,
        deathReason: engine.deathReason,
      });
    }
  }, []);

  // Lobby actions
  const handleModeChange = (nextMode: GameMode) => {
    if (nextMode === mode) return;
    if (netRole !== 'none') {
      netRef.current?.destroy();
      setNetRole('none');
      setNetStatus('idle');
      setNetDetail('');
      setRoomCode('');
    }
    setMode(nextMode);
    if (nextMode === 'local') {
      setPlayers(buildLocalPlayers(localCount));
    } else {
      const previewHost = makePlayerSlot(
        0,
        netRef.current?.localPlayerId ?? 'host',
        nickname,
        true
      );
      setPlayers(distributeRandomKeys([previewHost], false));
    }
  };

  const handleNicknameChange = (name: string) => {
    setNickname(name);
    saveNickname(name);
    if (mode === 'online' && netRole === 'none') {
      setPlayers((prev) =>
        prev.map((p, idx) => (idx === 0 ? { ...p, name: name || '솔이' } : p))
      );
    }
  };

  const handleLocalCountChange = (count: number) => {
    setLocalCount(count);
    setPlayers((prev) => buildLocalPlayers(count, prev));
  };

  const handleRenameLocalPlayer = (idx: number, name: string) => {
    setPlayers((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, name } : p))
    );
  };

  const handleHostRoom = () => {
    sound.unlock();
    setNetRole('host');
    netRef.current?.hostRoom(nickname);
  };

  const handleJoinRoom = () => {
    sound.unlock();
    if (!joinCodeInput.trim()) {
      setNetStatus('error');
      setNetDetail('초대 코드를 입력해 주세요.');
      return;
    }
    setNetRole('guest');
    netRef.current?.joinRoom(joinCodeInput, nickname);
  };

  const handleLeaveRoom = () => {
    netRef.current?.destroy();
    setNetRole('none');
    setNetStatus('idle');
    setNetDetail('');
    setRoomCode('');
    const previewHost = makePlayerSlot(
      0,
      netRef.current?.localPlayerId ?? 'host',
      nickname,
      true
    );
    setPlayers(distributeRandomKeys([previewHost], false));
  };

  const handleStartGame = () => {
    sound.unlock();
    const st = STAGES[stageIdx] ?? STAGES[0];
    sound.setWorldTheme(st.worldIndex);
    engineRef.current.loadStage(st, stageIdx, true);
    setScreen('game');
    screenRef.current = 'game';
    syncLobbyFromHost(
      playersRef.current,
      stageIdx,
      shuffleMode,
      true,
      speedMultiplier
    );
  };

  const handleBackToLobby = () => {
    setScreen('lobby');
    screenRef.current = 'lobby';
    localHeldKeysRef.current.clear();
    playerHeldKeysRef.current.clear();
    if (netRole === 'host') {
      syncLobbyFromHost(
        playersRef.current,
        stageIdx,
        shuffleMode,
        false,
        speedMultiplier
      );
    }
  };

  const handleToggleSfx = () => {
    const next = !sfxMuted;
    setSfxMuted(next);
    sound.setSfxMuted(next);
  };

  const handleToggleBgm = () => {
    sound.unlock();
    const next = !bgmMuted;
    setBgmMuted(next);
    sound.setBgmMuted(next);
  };

  const handleShuffleModeChange = (m: ShuffleMode) => {
    setShuffleMode(m);
    syncLobbyFromHost(
      playersRef.current,
      stageIdx,
      m,
      screen === 'game',
      speedMultiplier
    );
  };

  const handleSpeedChange = (v: number) => {
    setSpeedMultiplier(v);
    syncLobbyFromHost(
      playersRef.current,
      stageIdx,
      shuffleMode,
      screen === 'game',
      v
    );
  };

  return (
    <div className="app-shell">
      {screen === 'lobby' ? (
        <LobbyView
          mode={mode}
          onModeChange={handleModeChange}
          nickname={nickname}
          onNicknameChange={handleNicknameChange}
          localCount={localCount}
          onLocalCountChange={handleLocalCountChange}
          players={players}
          onRenameLocalPlayer={handleRenameLocalPlayer}
          isShuffling={isShuffling}
          onShuffleKeys={() => shufflePlayersNow(true)}
          shuffleMode={shuffleMode}
          onShuffleModeChange={handleShuffleModeChange}
          speedMultiplier={speedMultiplier}
          onSpeedMultiplierChange={handleSpeedChange}
          stageIdx={stageIdx}
          onOpenStageSelect={() => setStageSelectOpen(true)}
          onStartGame={handleStartGame}
          netRole={netRole}
          netStatus={netStatus}
          netDetail={netDetail}
          roomCode={roomCode}
          joinCodeInput={joinCodeInput}
          onJoinCodeInputChange={setJoinCodeInput}
          onHostRoom={handleHostRoom}
          onJoinRoom={handleJoinRoom}
          onLeaveRoom={handleLeaveRoom}
        />
      ) : (
        <GameView
          engineRef={engineRef}
          mode={mode}
          netRole={netRole}
          roomCode={roomCode}
          localPlayerId={netRef.current?.localPlayerId ?? ''}
          players={players}
          stageIdx={stageIdx}
          activeKeys={activeKeys}
          hudStats={hudStats}
          emotes={emotes}
          shuffleToast={shuffleToast}
          sfxMuted={sfxMuted}
          bgmMuted={bgmMuted}
          wideCam={wideCam}
          onToggleSfx={handleToggleSfx}
          onToggleBgm={handleToggleBgm}
          onToggleWideCam={() => setWideCam((prev) => !prev)}
          onRestart={() => {
            if (mode === 'local' || netRole === 'host') {
              engineRef.current.resetAttempt();
            } else {
              netRef.current?.sendToHost({ type: 'request_restart' });
            }
          }}
          onNextStage={() => loadStageByIdx(stageIdx + 1, true)}
          onOpenStageSelect={() => setStageSelectOpen(true)}
          onShuffleKeys={() =>
            shufflePlayersNow(false, '🎲 WASD 키가 새롭게 추첨되었습니다!')
          }
          onBackToLobby={handleBackToLobby}
          onSendEmote={(text) => {
            if (mode === 'online') {
              netRef.current?.sendEmote(text);
            } else {
              pushEmote(players[0]?.id ?? 'local-0', text);
            }
          }}
          onVirtualKey={handleDirInput}
          onTickFrame={handleTickFrame}
        />
      )}

      {stageSelectOpen && (
        <StageSelectModal
          currentStageIdx={stageIdx}
          progress={progress}
          canSelect={mode === 'local' || netRole !== 'guest'}
          onSelect={(idx) => loadStageByIdx(idx, false)}
          onClose={() => setStageSelectOpen(false)}
        />
      )}
    </div>
  );
};

export default App;
