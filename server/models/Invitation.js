const mongoose = require('mongoose')

const invitationSchema = new mongoose.Schema({
    name: {
        type: String,
        trim: true,
        maxlength: 120
    },
    email: {
        type: String,
        required: true,
        lowercase: true,
        trim: true
    },
    role: {
        type: String,
        required: true,
        enum: ['clinic-admin', 'doctor', 'receptionist']
    },
    clinicId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: 'Clinic'
    },
    tokenHash: {
        type: String,
        required: true,
        unique: true
    },
    expiresAt: {
        type: Date,
        required: true
    },
    acceptedAt: {
        type: Date,
        default: null
    }
}, { timestamps: true })

invitationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

module.exports = mongoose.model('Invitation', invitationSchema)
