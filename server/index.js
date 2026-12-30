const express = require('express')
const http = require('http')
const cors = require('cors')
const cookieParser = require('cookie-parser')
const helmet = require('helmet')
const mongoose = require('mongoose')
const compression = require('compression')
const mongoSanitize = require('express-mongo-sanitize')
const { Server } = require('socket.io')
const jwt = require('jsonwebtoken')
require('dotenv').config()

const app = express()
app.disable('x-powered-by')
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
const httpServer = http.createServer(app)
const io = new Server(httpServer, {
    cors: {
        origin: (origin, callback) => {
            if (!origin || allowedOrigins.includes(origin)) {
                return callback(null, true)
            }
            return callback(new Error('Origin is not allowed'))
        },
        credentials: true
    }
})
const { initializeQueueSocket } = require('./socket/queueSocket')
initializeQueueSocket(io)

io.on('connection', (socket) => {
    socket.on('queue:join-public', async (slug) => {
        if (typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
            slug.length > 120) {
            socket.emit('queue:error', { message: 'Invalid clinic code' })
            return
        }
        const clinic = await require('./models/Clinic').findOne({ slug, status: 'active' })
            .select('_id slug')
            .lean()
        if (!clinic) {
            socket.emit('queue:error', { message: 'Clinic not found' })
            return
        }
        socket.join(`clinic:${clinic.slug}`)
        socket.join(`clinic:${clinic._id}`)
    })

    const cookieHeader = socket.handshake.headers.cookie
    if (!cookieHeader) {
        return
    }
    const cookies = Object.fromEntries(cookieHeader.split(';').map((part) => {
        const separator = part.indexOf('=')
        return separator === -1
            ? [part.trim(), '']
            : [part.slice(0, separator).trim(), decodeURIComponent(part.slice(separator + 1).trim())]
    }))
    try {
        const decoded = jwt.verify(cookies.token, process.env.JWT_SECRET, { algorithms: ['HS256'] })
        require('./models/User').findById(decoded.id).select('role clinicId active').lean()
            .then((user) => {
                if (user && user.active && user.role === decoded.role && user.clinicId) {
                    socket.join(`clinic:${user.clinicId}`)
                }
            })
            .catch(() => {})
    } catch {
        // Public clients do not require staff authentication.
    }
})
app.use(compression())

const trustProxyHops = process.env.TRUST_PROXY_HOPS
    ? Number(process.env.TRUST_PROXY_HOPS)
    : 0
if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0) {
    throw new Error('TRUST_PROXY_HOPS must be a non-negative integer')
}
app.set('trust proxy', trustProxyHops || false)

const validateProductionConfiguration = (env = process.env) => {
    if (env.NODE_ENV !== 'production') {
        return
    }

    if (typeof env.JWT_SECRET !== 'string' ||
        Buffer.byteLength(env.JWT_SECRET) < 32 ||
        env.JWT_SECRET.includes('replace-with')) {
        throw new Error('Production JWT_SECRET must contain at least 32 bytes')
    }
    if (typeof env.MONGO_URI !== 'string' ||
        !env.MONGO_URI ||
        env.MONGO_URI.includes('replace-with')) {
        throw new Error('Production MONGO_URI must be configured')
    }
    if (!env.CLIENT_ORIGIN || !env.CLIENT_URL) {
        throw new Error('Production CLIENT_ORIGIN and CLIENT_URL must be configured')
    }
    if (env.TRUST_PROXY_HOPS !== '1') {
        throw new Error('Production TRUST_PROXY_HOPS must be 1 behind the Render proxy')
    }

    const origins = env.CLIENT_ORIGIN.split(',').map((origin) => origin.trim())
    if (origins.some((origin) => {
        try {
            const url = new URL(origin)
            return url.protocol !== 'https:' || url.origin !== origin
        } catch {
            return true
        }
    })) {
        throw new Error('Every production CLIENT_ORIGIN must be an exact HTTPS origin')
    }

    try {
        const clientUrl = new URL(env.CLIENT_URL)
        if (clientUrl.protocol !== 'https:' ||
            clientUrl.username ||
            clientUrl.password ||
            clientUrl.pathname !== '/' ||
            clientUrl.search ||
            clientUrl.hash ||
            !origins.includes(clientUrl.origin)) {
            throw new Error()
        }
    } catch {
        throw new Error('Production CLIENT_URL must use HTTPS and match a CLIENT_ORIGIN')
    }
}

app.use(helmet())
app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true)
        }
        return callback(null, false)
    },
    credentials: true
}))
app.use(express.json({ limit: '20kb' }))
app.use(cookieParser())
app.use('/api', (req, res, next) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
        return next()
    }
    if (!req.cookies?.token) {
        return next()
    }

    const origin = req.get('origin')
    const fetchSite = req.get('sec-fetch-site')
    if (!origin || !allowedOrigins.includes(origin) || fetchSite === 'cross-site') {
        return res.status(403).json({ message: 'CSRF validation failed' })
    }
    return next()
})
app.use((req, res, next) => {
    if (mongoSanitize.has(req.body) || mongoSanitize.has(req.params) ||
        mongoSanitize.has(req.query)) {
        return res.status(400).json({ message: 'Invalid input characters' })
    }
    if (req.body) {
        req.body = mongoSanitize.sanitize(req.body, { replaceWith: '_' })
    }
    if (req.params) {
        req.params = mongoSanitize.sanitize(req.params, { replaceWith: '_' })
    }
    return next()
})
app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    const origin = req.get('origin')
    if (!origin || allowedOrigins.includes(origin)) {
        return next()
    }
    return res.status(403).json({ message: 'Origin is not allowed' })
})

app.get('/', (req, res) => {
    res.send('Medi-Q backend is running')
})
app.get('/health/live', (req, res) => {
    res.status(200).json({ status: 'ok' })
})
app.get('/health/ready', (req, res) => {
    const ready = mongoose.connection.readyState === 1
    res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'not-ready' })
})

const authRoutes = require('./routes/authRoutes')
app.use('/api/auth', authRoutes)

const queueRoutes = require('./routes/queueRoutes')
app.use('/api/queue',queueRoutes)

const clinicRoutes = require('./routes/clinicRoutes')
app.use('/api/clinics', clinicRoutes)

const adminRoutes = require('./routes/adminRoutes')
app.use('/api/admin', adminRoutes)

const platformRoutes = require('./routes/platformRoutes')
app.use('/api/platform', platformRoutes)

app.use((req, res) => {
    res.status(404).json({ message: 'Route not found' })
})

app.use((error, req, res, next) => {
    console.error(error)
    if (res.headersSent) {
        return next(error)
    }
    return res.status(error.status || 500).json({
        message: error.status && error.status < 500 ? error.message : 'Internal server error'
    })
})

const startServer = async () => {
    validateProductionConfiguration()
    if (!process.env.MONGO_URI || !process.env.JWT_SECRET) {
        throw new Error('MONGO_URI and JWT_SECRET must be configured')
    }
    await mongoose.connect(process.env.MONGO_URI)
    const models = [
        require('./models/Clinic'),
        require('./models/User'),
        require('./models/Queue'),
        require('./models/QueueCounter'),
        require('./models/Invitation'),
        require('./models/ClinicRequest')
    ]
    await Promise.all(models.map((model) => model.createIndexes()))
    console.log('MongoDB connected')

    const PORT = process.env.PORT || 5000
    httpServer.listen(PORT, () => {
        console.log(`Server listening on port ${PORT}`)
    })
}

if (require.main === module) {
    startServer().catch((error) => {
        console.error('Unable to start Medi-Q server:', error.message)
        process.exitCode = 1
    })
}

module.exports = { app, httpServer, io, startServer, validateProductionConfiguration }
