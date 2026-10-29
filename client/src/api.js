import axios from 'axios'

const baseURL = import.meta.env.VITE_API_URL?.trim() ||
    (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api')

const api = axios.create({
    baseURL,
    withCredentials: true
})

export default api
