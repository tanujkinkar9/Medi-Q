const questions = [
  {
    question: 'How long does setup take?',
    answer: '[SETUP TIME]. You share your doctors and timings, and we give you a QR code for the front desk.'
  },
  {
    question: 'Do patients need to download an app?',
    answer: 'No. They scan the QR code or open a link in their phone browser.'
  },
  {
    question: 'What if a patient has no smartphone?',
    answer: 'Your front desk can issue a token for them, and they still show up in the same live queue.'
  },
  {
    question: 'How much does it cost?',
    answer: 'Early access clinics start with a free pilot. [PRICING AFTER PILOT]'
  }
]

function Faq() {
  return (
    <section id="faq" className="scroll-mt-28 border-y border-gray-100 bg-white px-5 py-16 sm:px-8 sm:py-24">
      <div className="mx-auto max-w-3xl">
        <div className="text-center">
          <h2 className="text-3xl font-bold tracking-[-0.035em] text-gray-900 sm:text-4xl">Questions clinics ask</h2>
        </div>
        <div className="mt-9 divide-y divide-gray-100 border-y border-gray-100">
          {questions.map((item, index) => (
            <details key={item.question} className="group py-5" open={index === 0}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left font-semibold text-gray-900 marker:hidden focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-purple-600 [&::-webkit-details-marker]:hidden">
                {item.question}
                <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-purple-50 text-lg font-normal text-purple-700 transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="max-w-2xl pr-8 pt-3 text-sm leading-6 text-gray-600">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

export default Faq
