import { Component, ElementRef, OnDestroy, effect, input, output, viewChild } from '@angular/core';
import { Spin } from '../../core/models';

const COLORS = ['#1d4e89', '#2a8c82', '#e0a43b', '#c2553f', '#64748b'];
const TAU = Math.PI * 2;

@Component({
  selector: 'app-wheel',
  template: `
    <canvas #canvas width="1000" height="1000" role="img" [attr.aria-label]="'Vòng quay ' + names().length + ' tên'"></canvas>
    @if (canSpin()) {
      <button type="button" class="hub" [disabled]="!!spin() || names().length < 2" (click)="spinClick.emit()">QUAY</button>
    } @else {
      <span class="hub" aria-hidden="true"></span>
    }
    <span class="pointer" aria-hidden="true"></span>
  `,
  styleUrl: './wheel.scss',
})
export class Wheel implements OnDestroy {
  readonly names = input.required<string[]>();
  readonly rotation = input(0);
  readonly spin = input<Spin | null>(null);
  readonly canSpin = input(false);
  readonly spinClick = output<void>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private frame = 0;

  constructor() {
    effect(() => {
      const spin = this.spin();
      const names = this.names();
      const rotation = this.rotation();
      cancelAnimationFrame(this.frame);
      if (!spin) return this.draw(names, rotation);

      const start = performance.now() - spin.elapsed;
      const step = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - start) / spin.duration));
        this.draw(names, spin.from + (spin.to - spin.from) * (1 - (1 - t) ** 4));
        if (t < 1) this.frame = requestAnimationFrame(step);
      };
      this.frame = requestAnimationFrame(step);
    });
    // Canvas text does not repaint by itself once the web font arrives.
    document.fonts?.ready.then(() => !this.spin() && this.draw(this.names(), this.rotation()));
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.frame);
  }

  private draw(names: string[], rotation: number) {
    const c = this.canvas().nativeElement.getContext('2d')!;
    const R = 488;
    const n = names.length;
    const a = TAU / (n || 1);
    c.clearRect(0, 0, 1000, 1000);
    c.save();
    c.translate(500, 500);
    c.rotate(rotation);
    for (let i = 0; i < (n || 1); i++) {
      // The last slice must not repeat the first colour.
      const color = n > 1 && i === n - 1 && i % COLORS.length === 0 ? 2 : i % COLORS.length;
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, R, i * a, (i + 1) * a);
      c.fillStyle = n ? COLORS[color] : '#dde1e7';
      c.fill();
      if (!n) break;
      if (n > 1 && n <= 100) {
        c.strokeStyle = '#fff';
        c.lineWidth = 3;
        c.stroke();
      }
      c.save();
      c.rotate((i + 0.5) * a);
      c.fillStyle = color === 2 ? '#18202b' : '#fff';
      c.textAlign = 'right';
      c.textBaseline = 'middle';
      c.font = `500 ${Math.max(9, Math.min(40, R * a * 0.5))}px 'Be Vietnam Pro', system-ui`;
      c.fillText(names[i].length > 20 ? names[i].slice(0, 19) + '…' : names[i], R - 28, 0);
      c.restore();
    }
    c.restore();
  }
}
