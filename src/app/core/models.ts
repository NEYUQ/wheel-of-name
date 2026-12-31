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

export interface Member {
  name: string;
  canSpin: boolean;
}

export interface RoomState {
  members: Member[];
  names: string[];
  rotation: number;
  history: Result[];
  viewers: number;
  spin: Spin | null;
  last: (Result & { index: number }) | null;
}
