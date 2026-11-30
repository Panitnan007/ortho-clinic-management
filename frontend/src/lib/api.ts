import axios, { AxiosError } from 'axios'

export const AUTH_EXPIRED_EVENT = 'auth:expired'

// Builds before the session cookie kept the token in localStorage; remove any copy left behind
localStorage.removeItem('ortho.token')

/**
 * The session lives in an httpOnly cookie set by POST /auth/login: page scripts never see the token,
 * the browser attaches it to every API call (`withCredentials` also covers the Live Server build on another port).
 */
export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL ?? '/api', withCredentials: true })

api.interceptors.response.use(
  (res) => res,
  (error: AxiosError) => {
    // Expired or missing session anywhere except the auth calls themselves → AuthProvider signs out,
    // and the route guard sends the user to the login page (works with both router modes).
    // (login: wrong password; logout: the session is ending anyway; me: "not signed in yet" at start-up)
    if (error.response?.status === 401 && !/\/auth\/(login|logout|me)/.test(error.config?.url ?? '')) {
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT))
    }
    return Promise.reject(error)
  },
)

/** Human-readable message from an API error (NestJS returns `message` as string or string[]). */
export function errorMessage(error: unknown): string {
  if (error instanceof AxiosError) {
    const msg = (error.response?.data as { message?: string | string[] } | undefined)?.message
    if (Array.isArray(msg)) return msg.join(', ')
    if (msg) return msg
    if (!error.response) return 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้'
  }
  return 'เกิดข้อผิดพลาด กรุณาลองใหม่'
}
