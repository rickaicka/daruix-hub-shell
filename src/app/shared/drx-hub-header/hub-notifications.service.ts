import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { firstValueFrom } from 'rxjs';

export interface HubNotification {
  id: number; kind: string; title: string; message: string;
  route: string; created_at: string; read: boolean;
}
export interface HubNotificationList { unread: number; results: HubNotification[]; }

@Injectable({ providedIn: 'root' })
export class HubNotificationsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/notifications/`;
  list() { return this.http.get<HubNotificationList>(this.base); }

  /** Busca por número e exige correspondência exata para não abrir outra RM. */
  async findRmRevisionId(number: string): Promise<number | null> {
    const canonical = (value: string) => value.toUpperCase().replace(/^RM-PC(?=\d{5}-\d{3}$)/, 'RM');
    const expected = canonical(number);
    let page = 1;
    while (page <= 10) {
      const result = await firstValueFrom(this.http.get<{
        results: { id: number; number: string }[];
        next: string | null;
      }>(`${environment.apiUrl}/material-requisitions/`, {
        params: { search: number.replace(/^RM(?=\d)/i, 'RM-PC'), page, page_size: 15 }
      }));
      const matches = result.results.filter(row => canonical(row.number) === expected);
      if (matches.length > 0) return matches[0].id;
      if (!result.next) break;
      page++;
    }
    return null;
  }
  markRead(id: number) { return this.http.post<{ok: boolean}>(`${this.base}${id}/read/`, {}); }
}
