// What the service worker knows about a build: which files each device needs for a whole game, and the
// build's version. Pure, so it is tested.

/**
 * The graphics level from which a file is fetched ahead of time: 1 every device (Low), 2 Medium and up,
 * 3 High, Ultra and Insane. 0: only kept once the game has used it.
 */
export type Level = 0 | 1 | 2 | 3;

/** Cloth scans that nobody at the table wears (a test checks that this stays true). */
export const UNWORN = ['herringbone', 'damask', 'corduroy', 'cherry'];

/** `assets/zara.lite-BQkzabaB.glb` is `zara.lite.glb`: vite adds eight characters. */
export const plainName = (path: string) => path.replace(/^assets\//, '').replace(/-[\w-]{8}(?=\.\w+$)/, '');

/**
 * Against computers you sit in the first chair, so only that side of the room is fetched ahead (the other
 * three are kept when somebody sits there). High and up also get the small room, because the game lowers
 * the graphics by itself when frames drop, and that must work with no network.
 */
export function levelOf(path: string): Level {
  if (path === 'og.jpg') return 0;
  const name = plainName(path);
  if (!path.startsWith('assets/') || /\.(js|css)$/.test(name)) return 1;
  if (/^[123](\.lite|\.mask)?\.webp$/.test(name)) return 0;
  if (UNWORN.some((scan) => name.startsWith(`${scan}.`))) return 0;
  if (name === 'room.bin') return 2;
  // The detailed bodies (`zara.glb`, not `zara.lite.glb`) and the sharp room.
  if (name === '0.webp' || (/^[a-z]+\.glb$/.test(name) && name !== 'chair.glb')) return 3;
  return 1;
}

/** Size in bytes, level, and the start of the file's SHA-256. */
export type FileInfo = [size: number, level: Level, hash: string];

export interface Build {
  version: string;
  /** What the page itself names: needed to show anything at all. */
  boot: string[];
  files: Record<string, FileInfo>;
}

export async function hashOf(data: BufferSource): Promise<string> {
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Array.from(sum.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Changes when any file is added, removed or changed, and only then. */
export async function versionOf(files: Record<string, FileInfo>): Promise<string> {
  const lines = Object.keys(files).sort().map((path) => `${path} ${files[path][2]}`);
  return hashOf(new TextEncoder().encode(lines.join('\n')));
}

/** The files the built page asks for before any code runs. */
export const bootFiles = (html: string): string[] => [...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)].map((m) => m[1]);
