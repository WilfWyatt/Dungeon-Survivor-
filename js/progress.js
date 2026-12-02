// The only thing that outlives a run: the deepest room ever reached.
//
// Storage is treated as entirely optional. Private modes, blocked third-party
// storage and file:// all throw here, and none of them are worth failing a run
// over, so every access is wrapped.

const KEY = 'dungeon-survivor.best-room';

export function loadBestRoom() {
  try {
    const stored = Number(window.localStorage.getItem(KEY));
    return Number.isFinite(stored) && stored > 0 ? Math.floor(stored) : 0;
  } catch (error) {
    return 0;
  }
}

// Saves only when the record actually improves, and returns the current best so
// the caller can print it without a second read.
export function saveBestRoom(room) {
  try {
    const best = loadBestRoom();
    if (room > best) window.localStorage.setItem(KEY, String(room));
    return Math.max(best, room);
  } catch (error) {
    return Math.max(loadBestRoom(), room);
  }
}
