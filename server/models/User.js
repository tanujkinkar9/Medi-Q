const mongoose = require('mongoose')

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 120
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true,
        maxlength: 254
    },
    password: {
        type: String,
        required: true
    },
    role: {
        type: String,
        required: true,
        enum: ['platform-admin', 'clinic-admin', 'doctor', 'receptionist']
    },
    clinicId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Clinic',
        default: null
    },
    active: {
        type: Boolean,
        default: true
    },
    breakUntil: {
        type: Date,
        default: null
    }
}, { timestamps: true})

const User = mongoose.model('User', userSchema)

module.exports = User 