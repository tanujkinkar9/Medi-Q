const normalizePhone = require('../utils/queue').normalizePhone

const backfillActiveQueuePhones = async (Queue) => {
    const seenPhoneKeys = new Set()
    const updates = []
    const cursor = Queue.find({
        status: { $in: ['waiting', 'in-consultation'] },
        normalizedPhone: { $exists: false }
    })
        .select('_id clinicId serviceDate phone')
        .sort({ clinicId: 1, serviceDate: 1, createdAt: 1, _id: 1 })
        .lean()
        .cursor()

    for await (const entry of cursor) {
        const normalizedPhone = normalizePhone(entry.phone)
        const groupKey = `${entry.clinicId}:${entry.serviceDate}:${normalizedPhone}`
        const update = {
            updateOne: {
                filter: { _id: entry._id, normalizedPhone: { $exists: false } },
                update: {
                    $set: {
                        normalizedPhone,
                        ...(normalizedPhone && !seenPhoneKeys.has(groupKey)
                            ? { phoneUniqueKey: normalizedPhone }
                            : {})
                    }
                }
            }
        }
        seenPhoneKeys.add(groupKey)
        updates.push(update)
        if (updates.length === 500) {
            await Queue.bulkWrite(updates)
            updates.length = 0
        }
    }

    if (updates.length) {
        await Queue.bulkWrite(updates)
    }
}

module.exports = { backfillActiveQueuePhones }
