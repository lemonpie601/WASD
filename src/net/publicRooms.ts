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
}): Promise<void> {
  try {
    await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Ignore transient network errors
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
