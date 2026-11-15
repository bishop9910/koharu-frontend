import http from '@/utils/request'
import type {
  ChangeLibraryPasswordRequest,
  ChangeLibraryPasswordResponse,
  ForceLibraryPasswordRequest,
  ForceLibraryPasswordResponse,
  LibraryStatus,
  RecoverLibraryRequest,
  RecoverLibraryResponse,
  ResetLibraryRequest,
  ResetLibraryResponse,
  RotateRecoveryKeyResponse,
  UnlockLibraryRequest
} from './types'

function reauthHeaders(reauthToken: string) {
  return {
    headers: {
      'X-Reauth-Token': reauthToken
    }
  }
}

export function getLibraryStatus() {
  return http.get<LibraryStatus>('/library/status')
}

export function changeLibraryPassword(payload: ChangeLibraryPasswordRequest) {
  return http.post<ChangeLibraryPasswordResponse>('/library/password', payload)
}

export function unlockLibrary(payload: UnlockLibraryRequest) {
  return http.post<LibraryStatus>('/library/unlock', payload)
}

/** 用恢复密钥解包数据密钥并更换图库密码，不重加密图片。需要 SUPER_ADMIN + 再认证。 */
export function recoverLibrary(payload: RecoverLibraryRequest, reauthToken: string) {
  return http.post<RecoverLibraryResponse>('/library/recover', payload, reauthHeaders(reauthToken))
}

/** 图库已解锁时绕过旧密码强制改密。需要 SUPER_ADMIN + 再认证。 */
export function forceChangeLibraryPassword(
  payload: ForceLibraryPasswordRequest,
  reauthToken: string
) {
  return http.post<ForceLibraryPasswordResponse>(
    '/library/password/force',
    payload,
    reauthHeaders(reauthToken)
  )
}

/** 生成/轮换恢复密钥，明文只返回一次。需要 SUPER_ADMIN + 再认证，且图库必须已解锁。 */
export function rotateRecoveryKey(reauthToken: string) {
  return http.post<RotateRecoveryKeyResponse>(
    '/library/recovery-key',
    undefined,
    reauthHeaders(reauthToken)
  )
}

/** 破坏性重置图库。需要 SUPER_ADMIN + 再认证。 */
export function resetLibrary(payload: ResetLibraryRequest, reauthToken: string) {
  return http.post<ResetLibraryResponse>('/library/reset', payload, reauthHeaders(reauthToken))
}
