import { useState } from 'react'

const demoEmail = import.meta.env.VITE_DEMO_EMAIL?.trim()
const whatsappNumber = (import.meta.env.VITE_DEMO_WHATSAPP || '').replace(/\D/g, '')

function DemoForm() {
  const [name, setName] = useState('')
  const [clinic, setClinic] = useState('')
  const [phone, setPhone] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = (event) => {
    event.preventDefault()
    setMessage('')

    if (!demoEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(demoEmail)) {
      setMessage('Demo requests are not connected yet. Please contact [CONTACT EMAIL] to arrange a demo.')
      return
    }

    setSubmitting(true)
    const subject = encodeURIComponent(`MediQueue demo request — ${clinic}`)
    const body = encodeURIComponent(`Name: ${name}\nClinic: ${clinic}\nPhone: ${phone}`)
    window.location.href = `mailto:${demoEmail}?subject=${subject}&body=${body}`
    setMessage('Your email app is opening with your demo request. Send the message there to contact us.')
    setSubmitting(false)
  }

  return (
    <section id="demo" className="scroll-mt-28 px-5 py-16 sm:px-8 sm:py-24">
      <div className="mx-auto grid max-w-7xl gap-10 rounded-3xl border border-purple-100 bg-[#f5efff] p-6 sm:p-9 lg:grid-cols-[1fr_0.85fr] lg:items-center lg:gap-16 lg:p-14">
        <div>
          <h2 className="mt-3 max-w-lg text-3xl font-bold leading-tight tracking-[-0.035em] text-gray-900 sm:text-4xl">See MediQueue in your clinic</h2>
          <p className="mt-4 max-w-lg text-sm leading-7 text-gray-600 sm:text-base">
            Leave your details and we will set up a free demo. Prefer chat? Message us on WhatsApp at [WHATSAPP NUMBER].
          </p>
          {whatsappNumber && (
            <a
              href={`https://wa.me/${whatsappNumber}`}
              target="_blank"
              rel="noreferrer"
              className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-purple-700 underline decoration-purple-300 underline-offset-4"
            >
              Message us on WhatsApp
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          )}
        </div>

        <form onSubmit={handleSubmit} className="rounded-2xl border border-purple-100 bg-white p-5 shadow-sm sm:p-7">
          <div className="space-y-4">
            <div>
              <label htmlFor="demo-name" className="mb-1.5 block text-sm font-medium text-gray-700">Your name</label>
              <input id="demo-name" name="name" autoComplete="name" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className="min-h-11 w-full rounded-xl border border-purple-100 bg-[#faf9ff] px-3.5 text-sm outline-none transition focus:border-purple-400 focus:ring-2 focus:ring-purple-100" />
            </div>
            <div>
              <label htmlFor="demo-clinic" className="mb-1.5 block text-sm font-medium text-gray-700">Clinic name</label>
              <input id="demo-clinic" name="clinic" autoComplete="organization" required maxLength={120} value={clinic} onChange={(event) => setClinic(event.target.value)} className="min-h-11 w-full rounded-xl border border-purple-100 bg-[#faf9ff] px-3.5 text-sm outline-none transition focus:border-purple-400 focus:ring-2 focus:ring-purple-100" />
            </div>
            <div>
              <label htmlFor="demo-phone" className="mb-1.5 block text-sm font-medium text-gray-700">Phone number</label>
              <input id="demo-phone" name="phone" type="tel" autoComplete="tel" inputMode="tel" required maxLength={30} pattern="[+]?[\d\s().-]{7,30}" value={phone} onChange={(event) => setPhone(event.target.value)} className="min-h-11 w-full rounded-xl border border-purple-100 bg-[#faf9ff] px-3.5 text-sm outline-none transition focus:border-purple-400 focus:ring-2 focus:ring-purple-100" />
            </div>
          </div>
          {message && (
            <p role={message.startsWith('Your email app') ? 'status' : 'alert'} className={`mt-4 text-sm leading-5 ${message.startsWith('Your email app') ? 'text-green-700' : 'text-red-700'}`}>
              {message}
            </p>
          )}
          <button type="submit" disabled={submitting} className="mt-5 min-h-12 w-full rounded-xl bg-[#7c3aed] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-purple-800 disabled:opacity-60">
            {submitting ? 'Opening email…' : 'Request free demo'}
          </button>
        </form>
      </div>
    </section>
  )
}

export default DemoForm
