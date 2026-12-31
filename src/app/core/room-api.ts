import { Injectable } from '@angular/core';
import { RoomState } from './models';

@Injectable({ providedIn: 'root' })
export class RoomApi {
  async create(names: string[]): Promise<string> {
    const { code, token } = await this.post<{ code: string; token: string }>('/api/rooms', { names });
    localStorage.setItem('host:' + code, token);
    return code;
  }

  hostToken(code: string): string | null {
    return localStorage.getItem('host:' + code);
  }

  send(code: string, command: 'names' | 'spin', names: string[]): Promise<unknown> {
    return this.post(`/api/rooms/${code}/${command}`, { names }, this.hostToken(code), this.member(code)?.id);
  }

  member(code: string): { id: string; name: string | null } | null {
    return JSON.parse(localStorage.getItem('member:' + code) ?? 'null');
  }

  /** Enters the room under a name (the host needs none). Throws if the name is taken. */
  async join(code: string, name: string | null): Promise<{ id: string; name: string | null }> {
    const body = { name, id: this.member(code)?.id };
    const member = await this.post<{ id: string; name: string | null }>(`/api/rooms/${code}/join`, body, this.hostToken(code));
    localStorage.setItem('member:' + code, JSON.stringify(member));
    return member;
  }

  allow(code: string, name: string, allow: boolean): Promise<unknown> {
    return this.post(`/api/rooms/${code}/allow`, { name, allow }, this.hostToken(code));
  }

  /** Reads the preset winner, or sets it when `pick` is given. Plain request, so it is not counted as a viewer. */
  pick(code: string, token: string, key: string, pick?: string | null): Promise<{ pick: string | null; names: string[] }> {
    return this.post(`/api/rooms/${code}/pick`, { pick, key: key || undefined }, token);
  }

  /** Live room updates. Returns a function that closes the stream. */
  watch(code: string, onState: (state: RoomState) => void, onError: (closed: boolean) => void): () => void {
    const events = new EventSource(`/api/rooms/${code}/events?m=${this.member(code)?.id}`);
    events.onmessage = (e) => onState(JSON.parse(e.data));
    events.onerror = () => onError(events.readyState === EventSource.CLOSED);
    return () => events.close();
  }

  private async post<T>(url: string, body: unknown, token?: string | null, member?: string): Promise<T> {
    const res = await fetch(url, { method: 'POST', headers: { 'X-Host-Token': token ?? '', 'X-Member': member ?? '' }, body: JSON.stringify(body) })
      .catch(() => null);
    const data = await res?.json().catch(() => null);
    if (!res?.ok || !data) throw Object.assign(new Error(data?.error ?? 'Không kết nối được máy chủ'), { status: res?.status });
    return data as T;
  }
}
