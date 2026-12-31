import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { RoomApi } from '../../core/room-api';
import { Wheel } from '../../shared/wheel/wheel';

@Component({
  selector: 'app-home',
  imports: [Wheel],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  private readonly api = inject(RoomApi);
  private readonly router = inject(Router);

  protected readonly sample = ['An', 'Bình', 'Chi', 'Dũng', 'Hà', 'Khánh', 'Linh', 'Minh'];
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected async create() {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.router.navigate(['/r', await this.api.create(this.sample)]);
    } catch (e) {
      this.error.set((e as Error).message);
      this.busy.set(false);
    }
  }

  protected join(event: Event, value: string) {
    event.preventDefault();
    const code = value.trim().toUpperCase();
    if (/^[A-Z0-9]{6}$/.test(code)) this.router.navigate(['/r', code]);
    else this.error.set('Mã phòng gồm 6 chữ cái hoặc số.');
  }
}
