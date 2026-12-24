/**
 * Authoritative host. Owns the only real simulation state, binds each client
 * connection to one political state, forces the command issuer to that
 * binding (clients cannot spoof), enforces speed permissions and sends each
 * client a filtered snapshot.
 */
import { validateCommand, validateShape, type Envelope } from '../sim/commands';
import { SPEEDS, type Speed } from '../sim/constants';
import { Session } from '../sim/session';
import type { Id } from '../sim/types';
import { PROTOCOL_VERSION, type ClientMessage, type HostMessage, type Role, type Snapshot } from './protocol';
import { projectState, viewHash } from './view';
import type { LoopbackNetwork } from './transport';

export type SpeedPolicy = 'admin-only' | 'any-player';

interface ClientBinding {
  address: string;
  stateId: Id;
  role: Role;
  /** LOJİSTİK-1: answers to the last commands by their number: one that arrives twice is answered again, not carried out again. */
  answered: Map<number, HostMessage>;
}
/** Answers kept for each client (messages may overtake each other, so the last number alone would not do). */
const ANSWERS_KEPT = 512;

export interface HostOptions {
  address?: string;
  speedPolicy?: SpeedPolicy;
  /** Send snapshots every N ticks. */
  snapshotEvery?: number;
  /** State id that gets the admin role (e.g. the hosting player). */
  adminStateId?: Id | null;
}

export class Host {
  readonly address: string;
  speed: Speed = 1;
  readonly speedPolicy: SpeedPolicy;
  readonly snapshotEvery: number;
  readonly adminStateId: Id | null;
  private clients = new Map<string, ClientBinding>();
  /** Submitted envelopes of this tick in order; host-internal ones have address null. */
  private pending: { address: string | null; clientSeq: number }[] = [];
  readonly rejectedLog: { address: string; reason: string }[] = [];

  constructor(
    readonly session: Session,
    private net: LoopbackNetwork,
    opts: HostOptions = {},
  ) {
    this.address = opts.address ?? 'host';
    this.speedPolicy = opts.speedPolicy ?? 'admin-only';
    this.snapshotEvery = opts.snapshotEvery ?? 1;
    this.adminStateId = opts.adminStateId ?? null;
    net.attach(this.address, (from, data) => this.receive(from, data));
  }

  private send(address: string, msg: HostMessage): void {
    this.net.send(this.address, address, JSON.stringify(msg));
  }

  private reject(address: string, clientSeq: number | null, reason: string): void {
    this.rejectedLog.push({ address, reason });
    this.send(address, { t: 'reject', clientSeq, reason });
  }

  snapshotFor(stateId: Id): Snapshot {
    const view = projectState(this.session.state, stateId);
    return { tick: this.session.state.tick, speed: this.speed, viewHash: viewHash(view), view };
  }

  bindingOf(address: string): ClientBinding | undefined {
    return this.clients.get(address);
  }

  /**
   * A dropped client keeps its state under human control (no silent AI takeover);
   * the host can hand it to the AI explicitly with handBack().
   */
  disconnect(address: string): void {
    this.clients.delete(address);
  }

  /** Host decision: give an unbound state to the AI (F4.0-01). Refused while a client controls it. */
  handBack(stateId: Id): boolean {
    for (const b of this.clients.values()) if (b.stateId === stateId) return false;
    return this.setController(stateId, 'ai');
  }

  private setController(stateId: Id, controller: 'human' | 'ai'): boolean {
    const st = this.session.state.states.find((s) => s.id === stateId);
    if (!st || st.controller === controller) return false;
    this.session.submit({ issuer: 'host', cmd: { type: 'setController', stateId, controller } });
    this.pending.push({ address: null, clientSeq: -1 });
    return true;
  }

  receive(from: string, data: string): void {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(data) as ClientMessage;
    } catch {
      this.reject(from, null, 'malformed message: not JSON');
      return;
    }
    if (typeof msg !== 'object' || msg === null || typeof (msg as { t?: unknown }).t !== 'string') {
      this.reject(from, null, 'malformed message: missing type');
      return;
    }
    if (msg.t === 'hello') return this.onHello(from, msg);
    const binding = this.clients.get(from);
    if (!binding) {
      this.reject(from, null, 'not joined: send hello first');
      return;
    }
    const seq = Number.isSafeInteger((msg as { clientSeq?: unknown }).clientSeq) ? (msg as { clientSeq: number }).clientSeq : null;
    switch (msg.t) {
      case 'command':
        return this.onCommand(binding, seq, msg);
      case 'setSpeed':
        return this.onSetSpeed(binding, seq, msg.speed);
      case 'resync':
        this.send(from, { t: 'snapshot', snapshot: this.snapshotFor(binding.stateId) });
        return;
      default:
        this.reject(from, seq, `unknown message type ${String((msg as { t: unknown }).t)}`);
    }
  }

  private onHello(from: string, msg: Extract<ClientMessage, { t: 'hello' }>): void {
    if (msg.protocol !== PROTOCOL_VERSION) {
      this.send(from, { t: 'error', reason: `protocol ${String(msg.protocol)} not supported (host speaks ${PROTOCOL_VERSION})` });
      return;
    }
    if (!this.session.state.states.some((s) => s.id === msg.stateId)) {
      this.send(from, { t: 'error', reason: `state ${String(msg.stateId)} does not exist` });
      return;
    }
    for (const [addr, b] of this.clients) {
      if (b.stateId === msg.stateId && addr !== from) {
        this.send(from, { t: 'error', reason: `state ${msg.stateId} is already controlled by another client` });
        return;
      }
    }
    const role: Role = msg.stateId === this.adminStateId ? 'admin' : 'player';
    this.clients.set(from, { address: from, stateId: msg.stateId, role, answered: new Map() });
    // F4.0-01 (KI-0026): a human joining an AI-controlled state takes it over. The host
    // issues the change as a command, so it is ordered before any AI decision of that tick
    // and recorded in the replay log.
    this.setController(msg.stateId, 'human');
    this.send(from, { t: 'welcome', stateId: msg.stateId, role, snapshot: this.snapshotFor(msg.stateId) });
  }

  private onCommand(b: ClientBinding, seq: number | null, msg: Extract<ClientMessage, { t: 'command' }>): void {
    if (seq === null) {
      this.reject(b.address, null, 'command without clientSeq');
      return;
    }
    const again = b.answered.get(seq);
    if (again) return this.send(b.address, again);
    const answer = (m: HostMessage): void => {
      b.answered.set(seq, m);
      if (b.answered.size > ANSWERS_KEPT) b.answered.delete(b.answered.keys().next().value!);
    };
    const refuse = (reason: string): void => {
      answer({ t: 'reject', clientSeq: seq, reason });
      this.reject(b.address, seq, reason);
    };
    // The issuer is the connection's bound state, never what the client claims.
    const env: Envelope = { issuer: b.stateId, cmd: msg.cmd };
    const shape = validateShape(env);
    if (!shape.ok) return refuse(shape.reason);
    const v = validateCommand(this.session.state, env);
    if (!v.ok) return refuse(v.reason);
    this.session.submit(env);
    this.pending.push({ address: b.address, clientSeq: seq });
    const ack: HostMessage = { t: 'ack', clientSeq: seq, applyTick: this.session.state.tick };
    answer(ack);
    this.send(b.address, ack);
  }

  private onSetSpeed(b: ClientBinding, seq: number | null, speed: unknown): void {
    if (this.speedPolicy === 'admin-only' && b.role !== 'admin') return this.reject(b.address, seq, 'only the admin may change pause/speed');
    if (!(SPEEDS as readonly unknown[]).includes(speed)) return this.reject(b.address, seq, `invalid speed ${String(speed)}`);
    this.speed = speed as Speed;
    for (const addr of this.clients.keys()) this.send(addr, { t: 'speed', speed: this.speed, by: b.stateId });
  }

  /** Run one simulation tick (if not paused) and send snapshots. Returns true if a tick ran. */
  tick(): boolean {
    if (this.speed === 0) return false;
    const pending = this.pending;
    this.pending = [];
    const events = this.session.tick();
    // step() emits exactly one applied/rejected event per command, in submission order.
    const outcomes = events.filter((e) => e.type === 'commandApplied' || e.type === 'commandRejected');
    pending.forEach((p, i) => {
      const e = outcomes[i]!;
      if (p.address === null) return;
      if (e.type === 'commandRejected') this.reject(p.address, p.clientSeq, `rejected at apply time: ${e.reason}`);
      else this.send(p.address, { t: 'applied', clientSeq: p.clientSeq, tick: this.session.state.tick - 1 });
    });
    if (this.session.state.tick % this.snapshotEvery === 0) this.broadcastSnapshots();
    return true;
  }

  broadcastSnapshots(): void {
    for (const b of this.clients.values()) this.send(b.address, { t: 'snapshot', snapshot: this.snapshotFor(b.stateId) });
  }
}
