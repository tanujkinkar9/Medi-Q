const mongoose = require('mongoose')


const queueSchema = new mongoose.Schema({
    clinicId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: 'Clinic'
    },
    serviceDate: {
        type: String,
        required: true
    },
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 120
    },
    phone: {
        type: String,
        required: true,
        trim: true,
        maxlength: 30
    },
    normalizedPhone: {
        type: String
    },
    phoneUniqueKey: {
        type: String
    },
    token: {
        type: String,
        required: true
    },
    status: {
        type: String,
        enum: ['waiting', 'in-consultation', 'done', 'skipped', 'cancelled'],
        default: 'waiting'
    },
    consultationStartedAt: {
        type: Date
    },
    consultationDoctorId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }
    
},{ timestamps: true })

queueSchema.index(
    { clinicId: 1, serviceDate: 1, token: 1 },
    { unique: true, partialFilterExpression: { clinicId: { $exists: true } } }
)
queueSchema.index({ clinicId: 1, serviceDate: 1, status: 1, createdAt: 1 })
queueSchema.index(
    { clinicId: 1, serviceDate: 1 },
    { unique: true, partialFilterExpression: { status: 'in-consultation' } }
)
queueSchema.index(
    { clinicId: 1, serviceDate: 1, phoneUniqueKey: 1 },
    {
        unique: true,
        partialFilterExpression: {
            phoneUniqueKey: { $type: 'string' },
            status: { $in: ['waiting', 'in-consultation'] }
        }
    }
)

const Queue = mongoose.model('Queue', queueSchema)

module.exports = Queue