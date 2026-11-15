import http from '@/utils/request'
import type {
  LoginRequest,
  LoginResponse,
  MessageResponse,
  PublicKeyResponse,
  RefreshTokenRequest,
  RefreshTokenResponse,
  RevokeSessionsResponse,
  SessionItem,
  VerifyPasswordRequest,
  VerifyPasswordResponse
} from './types'

export function getPublicKey() {
  return http.get<PublicKeyResponse>('/auth/public-key')
}

export function login(payload: LoginRequest) {
  return http.post<LoginResponse>('/auth/login', payload, {
    skipAuthRefresh: true
  })
}

export function refreshAccessToken(payload: RefreshTokenRequest) {
  return http.post<RefreshTokenResponse>('/auth/refresh', payload, {
    skipAuthRefresh: true
  })
}

export function verifyPassword(payload: VerifyPasswordRequest) {
  return http.post<VerifyPasswordResponse>('/auth/verify-password', payload, {
    skipAuthRefresh: true
  })
}

export function logout() {
  return http.post<MessageResponse>('/auth/logout')
}

export function getSessions() {
  return http.get<SessionItem[]>('/auth/sessions')
}

export function revokeSession(sessionId: string) {
  return http.delete<MessageResponse>(`/auth/sessions/${sessionId}`)
}

export function revokeOtherSessions() {
  return http.post<RevokeSessionsResponse>('/auth/sessions/revoke-others')
}
