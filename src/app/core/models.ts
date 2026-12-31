export interface Spin {
  from: number;
  to: number;
  winner: number;
  duration: number;
  elapsed: number;
}

export interface Result {
  id: number;
  name: string;
}

export interface RoomState {
  names: string[];
  rotation: number;
  history: Result[];
  viewers: number;
  spin: Spin | null;
  last: (Result & { index: number }) | null;
}
