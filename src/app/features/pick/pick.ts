import { Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { RoomApi } from '../../core/room-api';

/** Unlisted page: the room's creator presets the next winner. */
@Component({
  selector: 'app-pick',
  template: `
    <main>
      <h1>Phòng {{ code() }}</h1>
      @if (locked()) {
        <form (submit)="unlock($event, password.value)">
          <input #password type="password" aria-label="Mật khẩu admin" placeholder="Mật khẩu admin" autocomplete="current-password" required />
          <button type="submit">Mở</button>
        </form>
        <p role="alert">{{ error() }}</p>
      } @else if (error()) {
        <p role="alert">{{ error() }}</p>
      } @else {
        <p>Chọn ô sẽ trúng ở lượt quay kế tiếp. Quay xong tự trở về ngẫu nhiên.</p>
        <button type="button" [class.on]="pick() === null" (click)="load(null)">Ngẫu nhiên</button>
        @for (name of names(); track $index) {
          <button type="button" [class.on]="pick() === name" (click)="load(name)">{{ name }}</button>
        }
        @if (token) {
          <button type="button" class="link" (click)="copy()">{{ copied() ? 'Đã sao chép' : 'Sao chép link này cho điện thoại' }}</button>
        }
      }
    </main>
  `,
  styles: `
    main { max-width: 420px; margin: 0 auto; padding: 24px 16px; display: grid; gap: 8px; }
    form { display: grid; gap: 8px; }
    input { padding: 12px; border: 1px solid #ccd3dc; border-radius: 8px; font: inherit; }
    button { padding: 12px; border: 1px solid #ccd3dc; border-radius: 8px; background: #fff; font: inherit; cursor: pointer; overflow-wrap: anywhere; }
    .on { background: #1d4e89; border-color: #1d4e89; color: #fff; }
    .link { margin-top: 16px; border-style: dashed; }
  `,
})
export class Pick implements OnInit {
  readonly code = input.required<string>();

  private readonly api = inject(RoomApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly names = signal<string[]>([]);
  protected readonly pick = signal<string | null>(null);
  protected readonly error = signal('');
  protected readonly copied = signal(false);
  protected readonly locked = signal(false);
  protected token = '';
  private key = localStorage.getItem('admin-key') ?? '';

  ngOnInit() {
    // The token travels in the #fragment, which is never sent to the server or its logs.
    this.token = location.hash.slice(1) || this.api.hostToken(this.code()) || '';
    this.load();
    const timer = setInterval(() => !this.locked() && this.load(), 2000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected unlock(event: Event, password: string) {
    event.preventDefault();
    this.key = password;
    this.load();
  }

  protected async load(pick?: string | null) {
    try {
      const state = await this.api.pick(this.code(), this.token, this.key, pick);
      this.names.set(state.names);
      this.pick.set(state.pick);
      this.error.set('');
      this.locked.set(false);
      if (this.key) localStorage.setItem('admin-key', this.key);
    } catch (e) {
      const forbidden = (e as { status?: number }).status === 403;
      this.locked.set(forbidden);
      this.error.set(forbidden ? (this.key ? 'Sai mật khẩu' : '') : (e as Error).message);
    }
  }

  protected async copy() {
    const link = `${location.origin}/x/${this.code()}#${this.token}`;
    try {
      await navigator.clipboard.writeText(link);
      this.copied.set(true);
    } catch {
      prompt('Link ẩn:', link);
    }
  }
}
