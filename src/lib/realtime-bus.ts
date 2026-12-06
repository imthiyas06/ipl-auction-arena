type RoomListener = (event: { type: string; at: string }) => void;

const globalBus = globalThis as unknown as {
  __iplArenaBus?: Map<string, Set<RoomListener>>;
};

function getChannels(): Map<string, Set<RoomListener>> {
  if (!globalBus.__iplArenaBus) {
    globalBus.__iplArenaBus = new Map();
  }
  return globalBus.__iplArenaBus;
}

export function subscribeToRoom(roomCode: string, listener: RoomListener): () => void {
  const key = roomCode.toUpperCase();
  const channels = getChannels();
  let set = channels.get(key);
  if (!set) {
    set = new Set();
    channels.set(key, set);
  }
  set.add(listener);

  return () => {
    const current = channels.get(key);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      channels.delete(key);
    }
  };
}

export function publishRoomUpdate(roomCode: string, type = 'state_changed'): void {
  const key = roomCode.toUpperCase();
  const listeners = getChannels().get(key);
  if (!listeners || listeners.size === 0) return;
  const payload = { type, at: new Date().toISOString() };
  for (const listener of listeners) {
    try {
      listener(payload);
    } catch {
      // Ignore closed stream listeners
    }
  }
}
