let ioInstance = null

const initializeQueueSocket = (io) => {
    ioInstance = io
}

const emitQueueUpdate = (clinicId, clinicSlug) => {
    if (!ioInstance) {
        return
    }
    ioInstance.to(`clinic:${clinicId}`).emit('queue:update')
    ioInstance.to(`clinic:${clinicSlug}`).emit('queue:update')
}

module.exports = { initializeQueueSocket, emitQueueUpdate }