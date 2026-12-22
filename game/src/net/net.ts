import type Peer from 'peerjs';
import type { DataConnection } from 'peerjs';
import { makeRoomCode, PEER_PREFIX, type NetMsg } from './protocol';

// PeerJS gives each browser an address on its public matchmaking server; after the
// handshake, game traffic flows directly between browsers over WebRTC data channels.
// For local testing, `?peer=127.0.0.1:9000` points at a self-hosted PeerServer.

function peerOptions(): NonNullable<ConstructorParameters<typeof Peer>[1]> {
  try {
    const q = new URLSearchParams(location.search).get('peer');
    if (q) {
      const [host, port] = q.split(':');
      return { host, port: Number(port) || 9000, path: '/', secure: false, debug: 1 };
    }
  } catch {
    /* no location in tests */
  }
  return { debug: 1 };
}

type Handler = (peer: string, msg: NetMsg) => void;

export class HostNet {
  readonly code: string;
  private peer: Peer;
  private conns = new Map<string, DataConnection>();
  onMessage: Handler = () => undefined;
  onLeave: (peer: string) => void = () => undefined;
  onJoin: (peer: string) => void = () => undefined;

  private constructor(peer: Peer, code: string) {
    this.peer = peer;
    this.code = code;
    peer.on('connection', (conn) => {
      conn.on('open', () => {
        this.conns.set(conn.peer, conn);
        this.onJoin(conn.peer);
      });
      conn.on('data', (data) => this.onMessage(conn.peer, data as NetMsg));
      const gone = () => {
        if (this.conns.delete(conn.peer)) this.onLeave(conn.peer);
      };
      conn.on('close', gone);
      conn.on('error', gone);
    });
  }

  /** Claim a free room code on the matchmaking server (retries if a code is taken). */
  static async open(attempts = 4): Promise<HostNet> {
    const { default: Peer } = await import('peerjs');
    return new Promise((resolve, reject) => {
      const tryOnce = (left: number) => {
        const code = makeRoomCode();
        const peer = new Peer(PEER_PREFIX + code, peerOptions());
        const fail = (err: { type?: string; message?: string }) => {
          peer.destroy();
          if (err.type === 'unavailable-id' && left > 1) tryOnce(left - 1);
          else reject(new Error(err.message || 'Could not reach the matchmaking server.'));
        };
        peer.once('open', () => {
          peer.off('error', fail);
          resolve(new HostNet(peer, code));
        });
        peer.once('error', fail);
      };
      tryOnce(attempts);
    });
  }

  send(peer: string, msg: NetMsg) {
    const c = this.conns.get(peer);
    if (c?.open) c.send(msg);
  }

  broadcast(msg: NetMsg) {
    for (const c of this.conns.values()) if (c.open) c.send(msg);
  }

  close() {
    this.broadcast({ t: 'bye', text: 'The host closed the room.' });
    setTimeout(() => this.peer.destroy(), 150);
  }
}

export class GuestNet {
  private peer: Peer;
  private conn: DataConnection;
  onMessage: (msg: NetMsg) => void = () => undefined;
  onClose: () => void = () => undefined;

  private constructor(peer: Peer, conn: DataConnection) {
    this.peer = peer;
    this.conn = conn;
    conn.on('data', (data) => this.onMessage(data as NetMsg));
    conn.on('close', () => this.onClose());
    conn.on('error', () => this.onClose());
  }

  static async join(code: string, timeoutMs = 15000): Promise<GuestNet> {
    const { default: Peer } = await import('peerjs');
    return new Promise((resolve, reject) => {
      const peer = new Peer(peerOptions());
      const timer = setTimeout(() => {
        peer.destroy();
        reject(new Error('No answer from that room. Check the code and that the host is still there.'));
      }, timeoutMs);
      peer.once('error', (err: { message?: string; type?: string }) => {
        clearTimeout(timer);
        peer.destroy();
        reject(new Error(err.type === 'peer-unavailable' ? 'No room with that code is open.' : err.message || 'Could not connect.'));
      });
      peer.once('open', () => {
        const conn = peer.connect(PEER_PREFIX + code.trim().toUpperCase(), { reliable: true });
        conn.once('open', () => {
          clearTimeout(timer);
          resolve(new GuestNet(peer, conn));
        });
      });
    });
  }

  send(msg: NetMsg) {
    if (this.conn.open) this.conn.send(msg);
  }

  close() {
    this.peer.destroy();
  }
}
