const steps = [
  {
    number: '01',
    title: 'Patient takes a token',
    text: 'Scan the clinic QR or open the link. No long line at the desk.'
  },
  {
    number: '02',
    title: 'Watches the live queue',
    text: 'They see their position and estimated wait on their own phone.'
  },
  {
    number: '03',
    title: 'Gets alerted, walks in',
    text: 'A message arrives before their turn. They reach the clinic just in time.'
  }
]

function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-28 px-5 py-16 sm:px-8 sm:py-24" style={{ background: 'linear-gradient(180deg,#f5efff 0%,#ffffff 100%)' }}>
      <div className="mx-auto max-w-7xl">
        <div className="text-center">
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.035em] text-gray-900 sm:text-4xl">How MediQueue works</h2>
        </div>
        <div className="relative mt-12 grid gap-8 md:grid-cols-3 md:gap-6">
          <div aria-hidden="true" className="absolute left-[16%] right-[16%] top-6 hidden border-t border-dashed border-purple-200 md:block" />
          {steps.map((step) => (
            <article key={step.number} className="relative text-center">
              <span className="relative mx-auto grid h-12 w-12 place-items-center rounded-full border border-purple-200 bg-white text-sm font-semibold text-purple-700">
                {step.number}
              </span>
              <h3 className="mt-5 text-lg font-semibold text-gray-900">{step.title}</h3>
              <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-gray-600">{step.text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}

export default HowItWorks
