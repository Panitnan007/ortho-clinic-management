import axios, { AxiosError } from 'axios'

const TOKEN_KEY = 'ortho.token'
export const AUTH_EXPIRED_EVENT = 'auth:expired'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL ?? '/api' })

api.interceptors.request.use((config) => {
  const token = tokenStore.get()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (res) => res,
  (error: AxiosError) => {
    // Expired or invalid token anywhere except the login call itself → AuthProvider signs out,
    // and the route guard sends the user to the login page (works with both router modes).
    // (login: wrong password; logout: the session is ending anyway)
    if (error.response?.status === 401 && !/\/auth\/(login|logout)/.test(error.config?.url ?? '')) {
      tokenStore.clear()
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
