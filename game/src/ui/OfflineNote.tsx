import { useSyncExternalStore } from 'react';

function watch(changed: () => void) {
  window.addEventListener('online', changed);
  window.addEventListener('offline', changed);
  return () => {
    window.removeEventListener('online', changed);
    window.removeEventListener('offline', changed);
  };
}

/** True when the browser knows there is no network. */
export const useOffline = () => useSyncExternalStore(watch, () => !navigator.onLine, () => false);

export function OfflineNote() {
  return useOffline() ? (
    <p className="note" role="status">
      Playing offline. Online tables need a connection.
    </p>
  ) : null;
}
