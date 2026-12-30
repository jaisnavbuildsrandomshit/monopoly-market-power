// The little of Node the build plugin uses; the project does not carry @types/node.
declare module 'node:fs/promises' {
  export function readdir(path: string): Promise<string[]>;
  export function readdir(path: string, options: { recursive: true; withFileTypes: true }): Promise<{ name: string; parentPath: string; isFile(): boolean }[]>;
  export function readFile(path: string): Promise<Uint8Array<ArrayBuffer>>;
  export function readFile(path: string, encoding: 'utf8'): Promise<string>;
  export function writeFile(path: string, data: string): Promise<void>;
}
declare module 'node:path' {
  export function relative(from: string, to: string): string;
  export function resolve(...parts: string[]): string;
}
