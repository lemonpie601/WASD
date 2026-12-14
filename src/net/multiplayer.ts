import Peer, { DataConnection } from 'peerjs';
import {
  DirKey,
  NetMessage,
  NetworkStateSnapshot,
  PLAYER_PALETTE,
  PlayerInfo,
  ShuffleMode,
} from '../game/types';

const PEER_PREFIX = 'wasd-soli-coop-v1-';
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 5): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export function createPlayerId(): string {
  return 'p-' + Math.random().toString(36).slice(2, 10);
}

const PEER_CONFIG = {
  config: {
    iceServers: [
      { urls: 'stun:stun.cloudflare.com:3478' },
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  },
};

export interface MultiplayerCallbacks {
  onRoomReady?: (roomCode: string) => void;
  onStatusChange?: (status: 'idle' | 'connecting' | 'connected' | 'error', detail?: string) => void;
  onPlayersChange?: (players: PlayerInfo[]) => void;
  onLobbySync?: (msg: Extract<NetMessage, { type: 'lobby' }>) => void;
  onGuestInput?: (playerId: string, key: DirKey, down: boolean) => void;
  onStateSnapshot?: (snapshot: NetworkStateSnapshot) => void;
  onEvent?: (msg: Extract<NetMessage, { type: 'event' }>) => void;
  onEmote?: (playerId: string, text: string) => void;
  onRestartRequest?: () => void;
  onHostDisconnected?: () => void;
}

export class MultiplayerClient {
  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private guestConns: Map<string, DataConnection> = new Map(); // playerId -> conn
  private connToPlayerId: Map<DataConnection, string> = new Map();

  role: 'none' | 'host' | 'guest' = 'none';
  roomCode = '';
  localPlayerId = createPlayerId();
  callbacks: MultiplayerCallbacks;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  hostRoom(hostName: string, requestedCode?: string): void {
    this.destroy();
    this.role = 'host';
    this.roomCode = requestedCode ? normalizeRoomCode(requestedCode) : generateRoomCode();
    this.callbacks.onStatusChange?.('connecting', '방 생성 중...');

    const peerId = PEER_PREFIX + this.roomCode;
    const peer = new Peer(peerId, PEER_CONFIG);
    this.peer = peer;

    peer.on('open', () => {
      this.callbacks.onStatusChange?.('connected', '방이 생성되었습니다!');
      this.callbacks.onRoomReady?.(this.roomCode);
    });

    peer.on('connection', (conn) => {
      conn.on('data', (raw) => {
        const msg = raw as NetMessage;
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'join') {
          if (this.guestConns.size >= 3) {
            conn.send({ type: 'kick', reason: '방 정원(4명)이 가득 찼습니다.' } satisfies NetMessage);
            setTimeout(() => conn.close(), 250);
            return;
          }
          this.guestConns.set(msg.playerId, conn);
          this.connToPlayerId.set(conn, msg.playerId);
          this.handleGuestJoined?.(msg.playerId, msg.name);
        } else if (msg.type === 'input') {
          this.callbacks.onGuestInput?.(msg.playerId, msg.key, msg.down);
        } else if (msg.type === 'emote') {
          if (this.canRelayEmote && !this.canRelayEmote(msg.text, msg.playerId)) {
            return;
          }
          this.callbacks.onEmote?.(msg.playerId, msg.text);
          // Re-broadcast emote to all guests
          this.broadcast(msg);
        } else if (msg.type === 'request_restart') {
          this.callbacks.onRestartRequest?.();
        }
      });

      const handleClose = () => {
        const pid = this.connToPlayerId.get(conn);
        if (pid) {
          this.connToPlayerId.delete(conn);
          this.guestConns.delete(pid);
          this.handleGuestLeft?.(pid);
        }
      };

      conn.on('close', handleClose);
      conn.on('error', handleClose);
    });

    peer.on('error', (err: { type?: string; message?: string }) => {
      if (err.type === 'unavailable-id') {
        // Retry with a fresh random code
        this.hostRoom(hostName);
        return;
      }
      this.callbacks.onStatusChange?.(
        'error',
        `연결 오류: ${err.message ?? err.type ?? '네트워크 확인 필요'}`
      );
    });
  }

  // Wired by App to manage authoritative player roster on Host
  handleGuestJoined?: (playerId: string, name: string) => void;
  handleGuestLeft?: (playerId: string) => void;
  canRelayEmote?: (text: string, playerId: string) => boolean;

  joinRoom(code: string, playerName: string, retryCount = 0): void {
    this.destroy();
    const cleanCode = normalizeRoomCode(code);
    if (cleanCode.length < 3) {
      this.callbacks.onStatusChange?.('error', '초대 코드를 정확히 입력해 주세요.');
      return;
    }

    this.role = 'guest';
    this.roomCode = cleanCode;
    this.callbacks.onStatusChange?.(
      'connecting',
      retryCount > 0
        ? `방 [${cleanCode}]에 재연결 중...`
        : `방 [${cleanCode}]에 바로 입장 중...`
    );

    const peer = new Peer(PEER_CONFIG);
    this.peer = peer;

    let connected = false;
    const timeoutId = window.setTimeout(() => {
      if (!connected && this.role === 'guest') {
        if (retryCount < 1) {
          this.joinRoom(cleanCode, playerName, retryCount + 1);
          return;
        }
        this.callbacks.onStatusChange?.(
          'error',
          '방에 연결할 수 없습니다. 방장이 방을 열어둔 상태인지 확인해 주세요.'
        );
      }
    }, 8000);

    peer.on('open', () => {
      const conn = peer.connect(PEER_PREFIX + cleanCode, {
        reliable: true,
      });
      this.hostConn = conn;

      conn.on('open', () => {
        connected = true;
        window.clearTimeout(timeoutId);
        this.callbacks.onStatusChange?.('connected', `방 [${cleanCode}] 접속 완료!`);
        conn.send({
          type: 'join',
          name: playerName.trim() || '플레이어',
          playerId: this.localPlayerId,
        } satisfies NetMessage);
      });

      conn.on('data', (raw) => {
        const msg = raw as NetMessage;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'lobby') {
          this.callbacks.onLobbySync?.(msg);
        } else if (msg.type === 'state') {
          this.callbacks.onStateSnapshot?.(msg.snapshot);
        } else if (msg.type === 'event') {
          this.callbacks.onEvent?.(msg);
        } else if (msg.type === 'emote') {
          this.callbacks.onEmote?.(msg.playerId, msg.text);
        } else if (msg.type === 'kick') {
          this.callbacks.onStatusChange?.('error', msg.reason);
          this.destroy();
        }
      });

      conn.on('close', () => {
        window.clearTimeout(timeoutId);
        if (this.role === 'guest') {
          this.callbacks.onHostDisconnected?.();
        }
      });

      conn.on('error', () => {
        window.clearTimeout(timeoutId);
        this.callbacks.onStatusChange?.('error', '호스트와의 연결이 끊어졌습니다.');
      });
    });

    peer.on('error', (err: { type?: string; message?: string }) => {
      window.clearTimeout(timeoutId);
      const msg =
        err.type === 'peer-unavailable'
          ? `초대 코드 [${cleanCode}] 방을 찾을 수 없습니다.`
          : `연결 실패: ${err.message ?? err.type ?? '알 수 없는 오류'}`;
      this.callbacks.onStatusChange?.('error', msg);
    });
  }

  broadcast(msg: NetMessage): void {
    if (this.role !== 'host') return;
    for (const conn of this.guestConns.values()) {
      if (conn.open) {
        conn.send(msg);
      }
    }
  }

  broadcastLobby(
    players: PlayerInfo[],
    stageIdx: number,
    shuffleMode: ShuffleMode,
    started: boolean,
    speedMultiplier: number,
    isPublic: boolean,
    roomTitle?: string
  ): void {
    this.broadcast({
      type: 'lobby',
      roomCode: this.roomCode,
      roomTitle,
      isPublic,
      players,
      stageIdx,
      shuffleMode,
      started,
      speedMultiplier,
    });
  }

  sendToHost(msg: NetMessage): void {
    if (this.role !== 'guest') return;
    if (this.hostConn && this.hostConn.open) {
      this.hostConn.send(msg);
    }
  }

  sendInput(key: DirKey, down: boolean): void {
    if (this.role === 'guest') {
      this.sendToHost({
        type: 'input',
        playerId: this.localPlayerId,
        key,
        down,
      });
    }
  }

  sendEmote(text: string): void {
    const msg: NetMessage = {
      type: 'emote',
      playerId: this.localPlayerId,
      text,
    };
    if (this.role === 'host') {
      this.callbacks.onEmote?.(this.localPlayerId, text);
      this.broadcast(msg);
    } else if (this.role === 'guest') {
      this.sendToHost(msg);
    }
  }

  destroy(): void {
    for (const conn of this.guestConns.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.guestConns.clear();
    this.connToPlayerId.clear();
    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // ignore
      }
      this.hostConn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.role = 'none';
    this.roomCode = '';
  }
}

export function makePlayerSlot(
  index: number,
  id: string,
  name: string,
  isHost: boolean
): PlayerInfo {
  const pal = PLAYER_PALETTE[index % PLAYER_PALETTE.length];
  return {
    id,
    name: name.trim() || `${pal.label} 다람이`,
    color: pal.color,
    accent: pal.accent,
    avatar: pal.avatar,
    assignedKeys: [],
    isHost,
    connected: true,
  };
}
