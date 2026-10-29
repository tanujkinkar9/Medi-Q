import { Link } from 'react-router-dom'

function Navbar() {
  return (
    <header className="border-b border-gray-100 bg-white">
      <nav aria-label="Main navigation" className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <Link to="/" aria-label="MediQueue home" className="shrink-0 text-xl font-bold tracking-tight text-purple-800">MediQueue</Link>
        <div className="hidden items-center gap-6 md:flex">
          <a href="#how-it-works" className="text-sm font-medium text-gray-600 hover:text-purple-700">How it works</a>
          <a href="#features" className="text-sm font-medium text-gray-600 hover:text-purple-700">Features</a>
          <a href="#faq" className="text-sm font-medium text-gray-600 hover:text-purple-700">FAQ</a>
          <a href="#demo" className="text-sm font-medium text-gray-600 hover:text-purple-700">Book a free demo</a>
        </div>
        <div className="flex items-center gap-2 sm:gap-4">
          <Link to="/login" className="hidden text-sm font-semibold text-purple-700 hover:text-purple-900 md:inline">Clinic login</Link>
          <Link to="/join" className="rounded-xl bg-[#7c3aed] px-4 py-2.5 text-center text-xs font-semibold text-white transition-colors hover:bg-purple-800 sm:text-sm">
            Join queue
          </Link>
        </div>
      </nav>
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-gray-100 px-4 py-2.5 md:hidden">
        <a href="#how-it-works" className="text-xs font-medium text-gray-600">How it works</a>
        <a href="#features" className="text-xs font-medium text-gray-600">Features</a>
        <a href="#faq" className="text-xs font-medium text-gray-600">FAQ</a>
        <Link to="/login" className="text-xs font-semibold text-purple-700">Clinic login</Link>
        <a href="#demo" className="text-xs font-semibold text-purple-700">Book a free demo</a>
      </div>
    </header>
  )
}

export default Navbar
