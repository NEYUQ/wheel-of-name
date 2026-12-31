import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  template: `
    <header>
      <a routerLink="/"><img src="favicon.svg" alt="" width="28" height="28">Vòng quay tên</a>
    </header>
    <router-outlet />
  `,
  styles: `
    header { height: 60px; display: flex; align-items: center; padding: 0 24px; background: var(--surface); border-bottom: 1px solid var(--line); }
    a { display: flex; align-items: center; gap: 10px; color: inherit; text-decoration: none; font-weight: 700; font-size: 17px; }
  `,
})
export class App {}
