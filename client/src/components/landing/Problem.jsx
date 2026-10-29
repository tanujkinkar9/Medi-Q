const problems = [
  {
    number: '01',
    title: 'Long, unclear waits',
    text: 'Patients do not know how long they will wait, so they crowd the desk and ask again and again.'
  },
  {
    number: '02',
    title: 'A stretched front desk',
    text: 'Your receptionist spends the day answering "Mera number kab aayega?" instead of helping people.'
  },
  {
    number: '03',
    title: 'Walk-ins and appointments clash',
    text: 'Two lists, one doctor, and nobody sure who is next. That is where arguments start.'
  }
]

function Problem() {
  return (
    <section className="border-y border-gray-100 bg-white px-5 py-16 sm:px-8 sm:py-20">
      <div className="mx-auto max-w-7xl">
        <div className="max-w-2xl">
          <h2 className="mt-3 text-3xl font-bold leading-tight tracking-[-0.035em] text-gray-900 sm:text-4xl">
            A crowded waiting room costs you more than space
          </h2>
        </div>
        <div className="mt-9 grid gap-4 md:grid-cols-3">
          {problems.map((problem) => (
            <article key={problem.number} className="rounded-2xl border border-purple-100 bg-[#faf9ff] p-6 sm:p-7">
              <span aria-hidden="true" className="text-xs font-semibold tracking-[0.15em] text-purple-600">{problem.number}</span>
              <h3 className="mt-5 text-lg font-semibold text-gray-900">{problem.title}</h3>
              <p className="mt-2 text-sm leading-6 text-gray-600">{problem.text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}

export default Problem
