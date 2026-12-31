export type SafeStorage = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * Tarayıcı depolaması kapalı ya da doluysa (gizli pencere, çerez engeli) oyun yine açılsın:
 * o durumda kayıtlar yalnızca sekme açıkken tutulur.
 */
export function safeStorage(open: () => Storage): SafeStorage {
  const memory = new Map<string, string>();
  return {
    getItem(key) {
      if (memory.has(key)) return memory.get(key)!;
      try {
        return open().getItem(key);
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      try {
        open().setItem(key, value);
        memory.delete(key);
      } catch {
        memory.set(key, value);
      }
    },
  };
}

/** Bu tarayıcıda kalıcı kayıtlar. */
export const saved = safeStorage(() => localStorage);
/** Yalnızca bu sekmeye ait kayıtlar. */
export const tabSaved = safeStorage(() => sessionStorage);
