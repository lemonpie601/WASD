export interface PublicRoomSummary {
  code: string;
  title: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  stageId: string;
  stageName: string;
  started: boolean;
  updatedAt: number;
}

export interface BanStatus {
  banned: boolean;
  bannedUntil?: number;
  remainingMinutes?: number;
  reason?: string;
}

export async function fetchBanStatus(): Promise<BanStatus> {
  try {
    const res = await fetch('/api/ban-status', { cache: 'no-store' });
    if (!res.ok) return { banned: false };
    return (await res.json()) as BanStatus;
  } catch {
    return { banned: false };
  }
}

export async function fetchPublicRooms(): Promise<PublicRoomSummary[]> {
  try {
    const res = await fetch('/api/rooms', { cache: 'no-store' });
    if (!res.ok) return [];
    const data = (await res.json()) as { rooms?: PublicRoomSummary[] };
    return Array.isArray(data.rooms) ? data.rooms : [];
  } catch {
    return [];
  }
}

export async function registerPublicRoom(payload: {
  code: string;
  title: string;
  hostName: string;
  playerCount: number;
  stageId: string;
  stageName: string;
  started: boolean;
}): Promise<{ ok: boolean; error?: string; message?: string; remainingMinutes?: number }> {
  try {
    const res = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      message?: string;
      remainingMinutes?: number;
    };
    if (!res.ok) {
      return {
        ok: false,
        error: data.error,
        message: data.message,
        remainingMinutes: data.remainingMinutes,
      };
    }
    return { ok: true };
  } catch {
    return { ok: true };
  }
}

export function unregisterPublicRoom(code: string): void {
  if (!code) return;
  try {
    fetch(`/api/rooms?code=${encodeURIComponent(code)}`, {
      method: 'DELETE',
      keepalive: true,
    }).catch(() => {});
  } catch {
    // ignore
  }
}

export async function reportPublicRoom(
  code: string,
  reason: string
): Promise<{ ok: boolean; banned?: boolean; message: string }> {
  try {
    const res = await fetch('/api/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, reason }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      banned?: boolean;
      message?: string;
    };
    return {
      ok: Boolean(data.ok),
      banned: data.banned,
      message: data.message || (res.ok ? '신고가 접수되었습니다.' : '신고 접수에 실패했습니다.'),
    };
  } catch {
    return { ok: false, message: '네트워크 오류로 신고를 전송하지 못했습니다.' };
  }
}
