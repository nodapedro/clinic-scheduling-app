import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';

type ApiPath = `/api/${string}`;
type QueryValue = string | number | boolean | undefined;

@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);

  get<T>(path: ApiPath, query: Readonly<Record<string, QueryValue>> = {}): Observable<T> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) params = params.set(key, value);
    }
    return this.http.get<T>(path, { params });
  }

  post<T>(path: ApiPath, body: object): Observable<T> {
    return this.http.post<T>(path, body);
  }

  patch<T>(path: ApiPath, body: object): Observable<T> {
    return this.http.patch<T>(path, body);
  }
}
