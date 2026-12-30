const hasValidPasswordLength = (password) =>
    typeof password === 'string' &&
    Array.from(password).length >= 15 &&
    Buffer.byteLength(password, 'utf8') <= 72

module.exports = { hasValidPasswordLength }
