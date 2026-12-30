import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import request from 'supertest'
import mongoose from 'mongoose'
import { MongoMemoryReplSet } from 'mongodb-memory-server'
import { createRequire } from 'node:module'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'

const require = createRequire(import.meta.url)
const { app } = require('../index')
const Clinic = require('../models/Clinic')
const Queue = require('../models/Queue')

describe('clinic queue integration', () => {
    let replSet

    beforeAll(async () => {
        replSet = await MongoMemoryReplSet.create({
            replSet: { count: 1 }
        })
        await mongoose.connect(replSet.getUri())
        await Clinic.createIndexes()
        await Queue.createIndexes()
    }, 300000)

    afterAll(async () => {
        await mongoose.disconnect()
        if (replSet) {
            await replSet.stop()
        }
    })

    test('concurrent joins reserve unique clinic-local tokens', async () => {
        const clinic = await Clinic.create({
            name: 'Integration Clinic',
            slug: 'integration-clinic',
            timezone: 'UTC'
        })

        const responses = await Promise.all(Array.from({ length: 6 }, (_, index) =>
            request(app)
                .post('/api/clinics/integration-clinic/queue')
                .set('Origin', 'http://localhost:5173')
                .send({ name: `Patient ${index + 1}`, phone: `987654321${index}` })
        ))

        expect(responses.every((response) => response.status === 201)).toBe(true)
        const tokens = responses.map((response) => response.body.token)
        expect(new Set(tokens).size).toBe(6)
        expect(tokens.sort()).toEqual([
            'MQ-001',
            'MQ-002',
            'MQ-003',
            'MQ-004',
            'MQ-005',
            'MQ-006'
        ])
        expect(await Queue.countDocuments({ clinicId: clinic._id })).toBe(6)
    }, 300000)

    test('role checks and cross-clinic access are enforced', async () => {
        const clinicA = await Clinic.create({
            name: 'Clinic A',
            slug: 'clinic-a',
            timezone: 'UTC'
        })
        const clinicB = await Clinic.create({
            name: 'Clinic B',
            slug: 'clinic-b',
            timezone: 'UTC'
        })
        const doctor = await require('../models/User').create({
            name: 'Clinic A Doctor',
            email: 'doctor-a@example.com',
            password: await bcrypt.hash('a-strong-passphrase', 12),
            role: 'doctor',
            clinicId: clinicA._id,
            active: true
        })
        const receptionist = await require('../models/User').create({
            name: 'Clinic A Receptionist',
            email: 'reception-a@example.com',
            password: await bcrypt.hash('a-strong-passphrase', 12),
            role: 'receptionist',
            clinicId: clinicA._id,
            active: true
        })
        const clinicBEntry = await Queue.create({
            clinicId: clinicB._id,
            serviceDate: '2026-12-30',
            name: 'Private B Patient',
            phone: '9876543210',
            token: 'MQ-001',
            status: 'waiting'
        })

        process.env.JWT_SECRET = 'integration-secret-that-is-at-least-32-bytes'
        const doctorToken = jwt.sign(
            { id: doctor._id.toString(), role: 'doctor' },
            process.env.JWT_SECRET,
            { expiresIn: '8h', algorithm: 'HS256' }
        )
        const receptionistToken = jwt.sign(
            { id: receptionist._id.toString(), role: 'receptionist' },
            process.env.JWT_SECRET,
            { expiresIn: '8h', algorithm: 'HS256' }
        )

        const crossClinicResponse = await request(app)
            .patch(`/api/queue/${clinicBEntry._id}/status`)
            .set('Cookie', `token=${doctorToken}`)
            .set('Origin', 'http://localhost:5173')
            .send({ status: 'done' })
        expect(crossClinicResponse.status).toBe(404)

        const clinicAEntry = await Queue.create({
            clinicId: clinicA._id,
            serviceDate: '2026-12-30',
            name: 'Private A Patient',
            phone: '9876543211',
            token: 'MQ-001',
            status: 'waiting'
        })

        const receptionistResponse = await request(app)
            .patch(`/api/queue/${clinicAEntry._id}/status`)
            .set('Cookie', `token=${receptionistToken}`)
            .set('Origin', 'http://localhost:5173')
            .send({ status: 'done' })
        expect(receptionistResponse.status).toBe(403)

        const doctorResponse = await request(app)
            .patch(`/api/queue/${clinicAEntry._id}/status`)
            .set('Cookie', `token=${doctorToken}`)
            .set('Origin', 'http://localhost:5173')
            .send({ status: 'in-consultation' })
        expect(doctorResponse.status).toBe(200)
    }, 300000)
})
