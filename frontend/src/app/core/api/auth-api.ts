import { Injectable, inject } from '@angular/core';
import { ApiClient } from './api-client';
import type { LoginRequest, LoginResponse, RegisterRequest, UserResponse } from './api-contracts';

@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly api = inject(ApiClient);
  register(body: RegisterRequest) { return this.api.post<UserResponse>('/api/auth/register', body); }
  login(body: LoginRequest) { return this.api.post<LoginResponse>('/api/auth/login', body); }
  me() { return this.api.get<UserResponse>('/api/auth/me'); }
  logout() { return this.api.post<void>('/api/auth/logout', {}); }
}
