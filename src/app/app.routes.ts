import { Routes } from '@angular/router';
import { Home } from './features/home/home';
import { Room } from './features/room/room';
import { Pick } from './features/pick/pick';

export const routes: Routes = [
  { path: '', component: Home },
  { path: 'r/:code', component: Room },
  { path: 'x/:code', component: Pick },
  { path: '**', redirectTo: '' },
];
