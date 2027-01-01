import { Link } from 'react-router-dom'

const contactEmail = import.meta.env.VITE_DEMO_EMAIL?.trim() || '[CONTACT EMAIL]'

function Footer() {
  return (
    <footer className="border-t border-gray-100 bg-white px-5 py-7 sm:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 text-center sm:flex-row sm:items-center sm:justify-between sm:text-left">
        <Link to="/" className="font-semibold tracking-tight text-purple-800">MediQueue.</Link>
        <p className="text-sm text-gray-600">Smarter queues for clinics.</p>
        {import.meta.env.VITE_DEMO_EMAIL?.trim() ? (
          <a href={`mailto:${contactEmail}`} className="text-sm text-gray-600 underline decoration-purple-300 underline-offset-4">{contactEmail}</a>
        ) : (
          <p className="text-sm text-gray-600">infomediq96gmail.com</p>
        )}
      </div>
    </footer>
  )
}

export default Footer
