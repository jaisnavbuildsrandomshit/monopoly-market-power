// When to fetch ahead and when to reload: the decisions of the offline support, pure so they are tested.

export interface Connection {
  saveData?: boolean;
  effectiveType?: string;
  type?: string;
}

/** Fetching ahead is a favour: not on a data saver, a slow line or mobile data. Unknown counts as fine. */
export function mayFetchAhead(online: boolean, connection: Connection | undefined): boolean {
  if (!online) return false;
  if (!connection) return true;
  return !connection.saveData && !/2g|3g/.test(connection.effectiveType ?? '') && connection.type !== 'cellular';
}

/**
 * A file this page needs is gone from the server. Reload only when it can help and costs nothing:
 * a local game is saved and continued, but an online room would be lost. `before` is the page (its main
 * script) that the last such reload came from, so the same page is never reloaded twice.
 */
export function mayReload({ online, local, entry, before }: { online: boolean; local: boolean; entry: string; before: string | null }): boolean {
  return online && local && before !== entry;
}
