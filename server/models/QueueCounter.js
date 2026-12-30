const mongoose = require('mongoose')

const queueCounterSchema = new mongoose.Schema({
    clinicId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: 'Clinic'
    },
    serviceDate: {
        type: String,
        required: true
    },
    value: {
        type: Number,
        default: 0
    }
})

queueCounterSchema.index({ clinicId: 1, serviceDate: 1 }, { unique: true })

module.exports = mongoose.model('QueueCounter', queueCounterSchema)
