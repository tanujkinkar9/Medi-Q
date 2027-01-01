const mongoose = require('mongoose')

const clinicSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 120
    },
    slug: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true,
        match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/
    },
    timezone: {
        type: String,
        default: 'Asia/Kolkata'
    },
    averageConsultationMinutes: {
        type: Number,
        enum: [11, 12, 13, 14, 15],
        default: 15
    },
    status: {
        type: String,
        enum: ['active', 'suspended'],
        default: 'active'
    }
}, { timestamps: true })

module.exports = mongoose.model('Clinic', clinicSchema)
