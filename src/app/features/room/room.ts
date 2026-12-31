import { Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RoomState } from '../../core/models';
import { RoomApi } from '../../core/room-api';
import { Wheel } from '../../shared/wheel/wheel';
import { WinnerDialog } from '../../shared/winner-dialog/winner-dialog';

const parseNames = (text: string) => text.split('\n').map((s) => s.trim()).filter(Boolean);

@Component({
  selector: 'app-room',
  imports: [RouterLink, Wheel, WinnerDialog],
  templateUrl: './room.html',
  styleUrl: './room.scss',
  host: { '(document:keydown.control.enter)': 'spin()' },
})
export class Room implements OnInit {
  readonly code = input.required<string>();

  private readonly api = inject(RoomApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly state = signal<RoomState | null>(null);
  protected readonly isHost = signal(false);
  protected readonly draft = signal('');
  protected readonly tab = signal<'names' | 'history'>('names');
  protected readonly connectionError = signal('');
  protected readonly closed = signal(false);
  protected readonly actionError = signal('');
  protected readonly winner = signal<string | null>(null);
  protected readonly copied = signal(false);

  protected readonly spinning = computed(() => !!this.state()?.spin);
  protected readonly wheelNames = computed(() => {
    const state = this.state();
    if (!state) return [];
    return this.isHost() && !state.spin ? parseNames(this.draft()) : state.names;
  });

  private editing = false;
  private saveTimer?: ReturnType<typeof setTimeout>;
  private seenResult: number | null = null;

  ngOnInit() {
    this.isHost.set(!!this.api.hostToken(this.code()));
    const close = this.api.watch(
      this.code(),
      (state) => this.apply(state),
      (closed) => {
        this.closed.set(closed && !this.state());
        this.connectionError.set(closed ? 'Phòng không còn tồn tại.' : 'Mất kết nối, đang thử lại…');
      },
    );
    this.destroyRef.onDestroy(() => {
      close();
      clearTimeout(this.saveTimer);
    });
  }

  private apply(state: RoomState) {
    const newest = state.history[0]?.id ?? 0;
    if (this.seenResult !== null && state.last && state.last.id !== this.seenResult) {
      this.winner.set(state.last.name);
    }
    if (!state.last) this.winner.set(null);
    this.seenResult = newest;
    this.state.set(state);
    this.connectionError.set('');
    if (!this.editing && !this.saveTimer) this.draft.set(state.names.join('\n'));
  }

  protected edit(text: string) {
    this.draft.set(text);
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.send('names', parseNames(this.draft())), 500);
  }

  protected setEditing(editing: boolean) {
    this.editing = editing;
  }

  protected spin() {
    const names = parseNames(this.draft());
    if (this.isHost() && !this.spinning() && names.length >= 2) this.send('spin', names);
  }

  protected shuffle() {
    const names = parseNames(this.draft());
    for (let i = names.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [names[i], names[j]] = [names[j], names[i]];
    }
    this.setNames(names);
  }

  protected sort() {
    this.setNames(parseNames(this.draft()).sort((a, b) => a.localeCompare(b, 'vi')));
  }

  protected removeWinner() {
    const state = this.state();
    if (state?.last) this.setNames(state.names.filter((_, i) => i !== state.last!.index));
    this.winner.set(null);
  }

  protected async copyLink() {
    try {
      await navigator.clipboard.writeText(location.href);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      prompt('Link mời:', location.href);
    }
  }

  private setNames(names: string[]) {
    this.draft.set(names.join('\n'));
    this.send('names', names);
  }

  private async send(command: 'names' | 'spin', names: string[]) {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    this.actionError.set('');
    try {
      await this.api.send(this.code(), command, names);
    } catch (e) {
      this.actionError.set((e as Error).message);
    }
  }
}
