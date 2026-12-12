// Tiny dependency-free connectivity store.
// Fed by the global fetch wrapper in App.tsx (request succeeded => online, network failure => offline)
// and, on web, by the browser's online/offline events.

type Listener = (online: boolean) => void;

let online = true;
const listeners = new Set<Listener>();

export const networkStatus = {
  isOnline: () => online,

  set(next: boolean) {
    if (next === online) return;
    online = next;
    listeners.forEach((l) => l(online));
  },

  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

// Web only: react to the browser's own connectivity events.
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function' && typeof navigator !== 'undefined') {
  window.addEventListener('online', () => networkStatus.set(true));
  window.addEventListener('offline', () => networkStatus.set(false));
  if (navigator.onLine === false) networkStatus.set(false);
}
