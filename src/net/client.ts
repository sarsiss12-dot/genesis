/** Client mirror: holds the latest verified snapshot and its own pending requests. */
import type { Command } from '../sim/commands';
import type { Speed } from '../sim/constants';
import type { Id } from '../sim/types';
import { PROTOCOL_VERSION, type HostMessage, type Role, type ViewState } from './protocol';
import type { LoopbackNetwork } from './transport';
import { viewHash } from './view';

export class Client {
  view: ViewState | null = null;
  tick = -1;
  speed: Speed = 1;
  role: Role | null = null;
  stateId: Id | null = null;
  readonly rejects: { clientSeq: number | null; reason: string }[] = [];
  readonly errors: string[] = [];
  readonly acks = new Map<number, number>();
  readonly applied = new Set<number>();
  staleSnapshotsDropped = 0;
  corruptSnapshotsDropped = 0;
  private seq = 0;

  constructor(
    readonly address: string,
    private net: LoopbackNetwork,
    private hostAddress = 'host',
  ) {
    net.attach(address, (_from, data) => this.receive(data));
  }

  private send(msg: unknown): void {
    this.net.send(this.address, this.hostAddress, JSON.stringify(msg));
  }

  /** Send raw text (tests use this to inject malformed traffic). */
  sendRaw(text: string): void {
    this.net.send(this.address, this.hostAddress, text);
  }

  join(stateId: Id, protocol = PROTOCOL_VERSION): void {
    this.send({ t: 'hello', protocol, stateId });
  }

  command(cmd: Command | Record<string, unknown>, extra: Record<string, unknown> = {}): number {
    const clientSeq = this.seq++;
    this.send({ t: 'command', clientSeq, cmd, ...extra });
    return clientSeq;
  }

  setSpeed(speed: number): number {
    const clientSeq = this.seq++;
    this.send({ t: 'setSpeed', clientSeq, speed });
    return clientSeq;
  }

  resync(): void {
    this.send({ t: 'resync' });
  }

  private accept(snapshot: { tick: number; speed: Speed; viewHash: string; view: ViewState }): void {
    if (viewHash(snapshot.view) !== snapshot.viewHash) {
      this.corruptSnapshotsDropped++;
      return;
    }
    if (snapshot.tick < this.tick) {
      this.staleSnapshotsDropped++; // out-of-order delivery: keep the newest
      return;
    }
    this.view = snapshot.view;
    this.tick = snapshot.tick;
    this.speed = snapshot.speed;
  }

  receive(data: string): void {
    let msg: HostMessage;
    try {
      msg = JSON.parse(data) as HostMessage;
    } catch {
      this.errors.push('malformed message from host');
      return;
    }
    switch (msg.t) {
      case 'welcome':
        this.role = msg.role;
        this.stateId = msg.stateId;
        this.tick = -1;
        this.accept(msg.snapshot);
        return;
      case 'snapshot':
        this.accept(msg.snapshot);
        return;
      case 'ack':
        this.acks.set(msg.clientSeq, msg.applyTick);
        return;
      case 'applied':
        this.applied.add(msg.clientSeq);
        return;
      case 'reject':
        this.rejects.push({ clientSeq: msg.clientSeq, reason: msg.reason });
        return;
      case 'speed':
        this.speed = msg.speed;
        return;
      case 'error':
        this.errors.push(msg.reason);
        return;
    }
  }
}
