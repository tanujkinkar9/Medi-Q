import { io } from 'socket.io-client'

export function createQueueSocket() {
  const apiUrl = import.meta.env.VITE_API_URL?.trim()
  let socketUrl

  if (apiUrl) {
    socketUrl = new URL(apiUrl).origin
  } else if (import.meta.env.DEV) {
    socketUrl = 'http://localhost:5000'
  } else {
    socketUrl = window.location.origin
  }

  return io(socketUrl, {
    withCredentials: true,
    transports: ['websocket', 'polling']
  })
}
