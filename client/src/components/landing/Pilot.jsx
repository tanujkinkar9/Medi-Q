function Pilot() {
  return (
    <section className="px-5 py-16 sm:px-8 sm:py-24">
      <div className="mx-auto grid max-w-7xl gap-8 overflow-hidden rounded-3xl bg-purple-800 p-7 text-white sm:p-10 lg:grid-cols-[1fr_0.8fr] lg:items-center lg:p-14">
        <div>
          <h2 className="mt-5 max-w-xl text-3xl font-semibold leading-tight tracking-[-0.035em] sm:text-4xl">Free pilot for our first clinics</h2>
          <p className="mt-4 max-w-xl text-sm leading-7 text-purple-100 sm:text-base">
            We set MediQueue up with you, watch it run for a few weeks, and fix what gets in your way. You tell us what works.
          </p>
        </div>
        <figure className="relative rounded-2xl border border-white/20 bg-white/10 p-6 sm:p-8">
          <span aria-hidden="true" className="font-serif text-5xl leading-none text-purple-200">“</span>
          <blockquote className="mt-2 text-lg font-medium leading-7 text-white sm:text-xl">
            [CLINIC TESTIMONIAL GOES HERE]
          </blockquote>
          <figcaption className="mt-6 border-t border-white/20 pt-4 text-sm text-purple-100">
            [Doctor name], [Clinic name], [City]
          </figcaption>
        </figure>
      </div>
    </section>
  )
}

export default Pilot
