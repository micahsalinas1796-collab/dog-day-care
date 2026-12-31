/**
 * Live co-op. The page host gives everyone viewing it a shared "room" where each player keeps one
 * small object ("presence") up to date. The player who hosts runs the monsters, gold and clock;
 * everyone else sends their own ape and follows the host's picture of the world.
 *
 * Presence can skip versions, so one-off actions travel as a numbered log of the latest few.
 */
export type Json = string | number | boolean | null | Json[] | { [k: string]: Json };
type Presence = Readonly<Record<string, Json>>;
interface RawPeer { peer: string; sameTab: boolean; kind: string; presence: Presence }
interface Room {
  presence(patch: Record<string, Json | null>): Promise<void>;
  peers(): readonly RawPeer[];
  onPeers(f: (c: unknown) => void, err?: (e: { code: string }) => void): () => void;
  leave?(): Promise<void>;
}
interface Lobby extends Room { join(name: string): Promise<Room> }

export type GameEvent = [number, string, ...Json[]];
export interface OpenGame { code: string; name: string; players: number }
export const MAX_PLAYERS = 6;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export const cleanName = (v: unknown) => String(typeof v === 'string' ? v : '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 12);
export const num = (v: unknown, lo: number, hi: number, or = 0) => typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : or;

export class Net {
  status: 'connecting' | 'ready' | 'none' = 'connecting';
  busy = false;
  error = '';
  code = '';
  host = false;
  hostPeer = '';
  /** Called when the room is lost for a reason the player did not choose. */
  onLost: (why: string) => void = () => {};
  private lobby: Lobby | null = null;
  private room: Room | null = null;
  private stop: (() => void) | null = null;
  private seq = 0;
  private log: GameEvent[] = [];
  private seen = new Map<string, number>();

  constructor() {
    const c = (window as unknown as { claude?: { use(n: string): Promise<unknown> } }).claude;
    if (!c?.use) { this.status = 'none'; return; }
    Promise.resolve().then(() => c.use('room')).then(r => {
      this.lobby = r as Lobby | null;
      this.status = r ? 'ready' : 'none';
      this.lobby?.onPeers(() => {}, () => { this.status = 'none'; this.lost('Lost the connection.'); });
    }).catch(() => { this.status = 'none'; });
  }

  get myPeer() { return this.room?.peers().find(p => p.sameTab)?.peer ?? ''; }
  get active() { return this.room !== null; }
  get guest() { return this.room !== null && !this.host; }

  games(): OpenGame[] {
    if (!this.lobby || this.room) return [];
    const out: OpenGame[] = [];
    for (const p of this.lobby.peers()) {
      const g = p.presence.game as { [k: string]: Json } | undefined;
      if (p.sameTab || !g || typeof g.c !== 'string' || !/^[A-Z]{4}$/.test(g.c)) continue;
      out.push({ code: g.c, name: cleanName(g.n) || 'Someone', players: num(g.p, 1, 99, 1) });
    }
    return out.slice(0, 8);
  }

  async hostGame(): Promise<boolean> {
    return this.enter(Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join(''), true);
  }
  async joinGame(code: string): Promise<boolean> {
    code = code.trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(code)) { this.error = 'Game codes are 4 letters.'; return false; }
    return this.enter(code, false);
  }
  private async enter(code: string, host: boolean): Promise<boolean> {
    if (!this.lobby || this.busy) return false;
    this.leave();
    this.busy = true; this.error = '';
    try {
      const room = await this.lobby.join(`willa-${code.toLowerCase()}`);
      if (!host) { // wait for the host to show up
        const until = Date.now() + 6000;
        let h: RawPeer | undefined;
        while (!(h = room.peers().find(p => !p.sameTab && p.presence.h)) && Date.now() < until) await new Promise(r => setTimeout(r, 150));
        const full = room.peers().filter(p => !p.sameTab && p.presence.p).length >= MAX_PLAYERS;
        if (!h || full) { void room.leave?.(); this.error = h ? 'That game is full.' : `No game found with code ${code}.`; return false; }
        this.hostPeer = h.peer;
      }
      this.room = room; this.host = host; this.code = code;
      this.log = []; this.seen.clear();
      this.stop = room.onPeers(() => {}, () => this.lost('Lost the connection.'));
      return true;
    } catch { this.error = 'Could not connect. Try again.'; return false; } finally { this.busy = false; }
  }
  private lost(why: string) { if (this.room) { this.leave(); this.error = why; this.onLost(why); } }

  leave() {
    if (!this.room) return;
    this.stop?.(); this.stop = null;
    if (this.host) this.lobby?.presence({ game: null }).catch(() => {});
    void this.room.leave?.().catch(() => {});
    this.room = null; this.host = false; this.hostPeer = ''; this.code = '';
  }
  private told = 0;
  advertise(name: string, players: number) {
    if (Date.now() - this.told < 1000) return;
    this.told = Date.now();
    this.lobby?.presence({ game: { c: this.code, n: name, p: players } }).catch(() => {});
  }

  others(): readonly RawPeer[] { return this.room ? this.room.peers().filter(p => !p.sameTab && p.kind !== 'agent' && Array.isArray(p.presence.p)) : []; }
  send(state: Record<string, Json>) { this.room?.presence({ ...state, ev: this.log as unknown as Json }).catch(() => {}); }
  emit(type: string, ...args: Json[]) {
    if (!this.room) return;
    this.log = [...this.log.slice(-15), [++this.seq, type, ...args]];
  }
  /** Events from this player that have not been handled yet, oldest first. */
  fresh(p: RawPeer): GameEvent[] {
    const ev = Array.isArray(p.presence.ev) ? (p.presence.ev as unknown as GameEvent[]).filter(e => Array.isArray(e) && typeof e[0] === 'number' && typeof e[1] === 'string') : [];
    const last = this.seen.get(p.peer), top = ev.length ? ev[ev.length - 1][0] : 0;
    this.seen.set(p.peer, Math.max(last ?? 0, top));
    return last === undefined ? [] : ev.filter(e => e[0] > last);
  }
}
