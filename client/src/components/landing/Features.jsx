const features = [
  {
    number: '01',
    title: 'Estimated wait time',
    text: 'Patients know how long to expect, so they stop asking.',
    icon: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></>
  },
  {
    number: '02',
    title: 'SMS and WhatsApp alerts',
    text: 'A nudge before their turn, no app needed.',
    icon: <><path d="M4.5 10.5a7.5 7.5 0 0 1 15 0c0 5-2.6 7.5-7.5 7.5s-7.5-2.5-7.5-7.5Z" /><path d="M9 21h6m-3-3v3m-4-9 2 2 4-4" /></>
  },
  {
    number: '03',
    title: 'Doctor dashboard',
    text: 'See who is waiting and call the next patient in one tap.',
    icon: <><rect x="4" y="4.5" width="16" height="15" rx="2" /><path d="M8 9h8m-8 4h5m-5 3h7" /></>
  },
  {
    number: '04',
    title: 'Walk-ins and appointments',
    text: 'One queue for everyone, in a clear order.',
    icon: <><path d="M7 3v3m10-3v3M4 9h16" /><rect x="4" y="5.5" width="16" height="15" rx="2" /><path d="m9 14 2 2 4-4" /></>
  },
  {
    number: '05',
    title: 'Works on any phone',
    text: 'Opens in the browser. Nothing to download or install.',
    icon: <><rect x="7" y="2.5" width="10" height="19" rx="2" /><path d="M10 5h4m-3 13h2" /></>
  },
  {
    number: '06',
    title: 'Private by design',
    text: 'Only the details needed to run the queue, kept secure.',
    icon: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" /></>
  }
]

function Features() {
  return (
    <section id="features" className="scroll-mt-28 bg-[#faf9ff] px-5 py-16 sm:px-8 sm:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="max-w-2xl">
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.035em] text-gray-900 sm:text-4xl">Built for the way clinics actually run</h2>
        </div>
        <div className="mt-9 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => (
            <article key={feature.number} className="rounded-2xl border border-purple-100 bg-white p-5 sm:p-6">
              <div className="flex items-start justify-between">
                <span aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-xl bg-purple-100 text-purple-700">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
                    {feature.icon}
                  </svg>
                </span>
                <span aria-hidden="true" className="text-xs font-medium text-purple-300">{feature.number}</span>
              </div>
              <h3 className="mt-5 font-semibold text-gray-900">{feature.title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-gray-600">{feature.text}</p>
            </article>
          ))}
        </div>
        <p className="mt-5 text-xs leading-5 text-gray-600 sm:text-sm">
          Features roll out with our early access clinics, and you help decide what comes next.
        </p>
      </div>
    </section>
  )
}

export default Features
