const mongoose = require('mongoose')

const clinicRequestSchema = new mongoose.Schema({
    clinicName: {
        type: String,
        required: true,
        trim: true,
        maxlength: 120
    },
    slug: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
        match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/
    },
    adminName: {
        type: String,
        required: true,
        trim: true,
        maxlength: 120
    },
    adminEmail: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
        maxlength: 254
    }
}, { timestamps: true })

clinicRequestSchema.index({ adminEmail: 1, slug: 1 }, { unique: true })
clinicRequestSchema.index({ createdAt: -1 })

module.exports = mongoose.model('ClinicRequest', clinicRequestSchema)
