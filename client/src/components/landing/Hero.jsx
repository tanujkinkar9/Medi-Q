import { Link } from 'react-router-dom'

function Hero() {
  return (
    <section className="px-5 py-16 sm:px-8 sm:py-24 lg:py-28" style={{ background: 'linear-gradient(180deg,#f5efff 0%,#ffffff 100%)' }}>
      <div className="mx-auto max-w-6xl">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-purple-200 bg-white px-3.5 py-2 text-xs font-semibold tracking-wide text-purple-700 sm:text-sm">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-purple-500" />
            Queue management for clinics
          </span>
          <h1 className="mt-7 text-5xl font-bold leading-[1.06] tracking-tight text-gray-900 sm:text-6xl">
            Empty your waiting room. <span className="text-purple-700">Keep your patients.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-7 text-gray-600 sm:text-lg sm:leading-8">
            MediQueue gives every patient a digital token and a live queue. They wait wherever they like and arrive when it is their turn.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <a href="#demo" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#7c3aed] px-6 py-3 font-semibold text-white transition-colors hover:bg-purple-800">
              Get early access
            </a>
            <Link to="/join" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-purple-200 bg-white px-6 py-3 font-semibold text-purple-700 transition-colors hover:bg-purple-50">
              Join or view queue
            </Link>
            <a href="#how-it-works" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-purple-200 bg-white px-6 py-3 font-semibold text-purple-700 transition-colors hover:bg-purple-50">
              See how it works
            </a>
          </div>
          <p className="mt-5 text-sm text-gray-500">Runs in any browser. Patients do not need to install an app.</p>
        </div>
      </div>
    </section>
  )
}

export default Hero
