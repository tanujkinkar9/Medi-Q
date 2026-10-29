import Navbar from '../../components/landing/Navbar'
import Hero from '../../components/landing/Hero'
import Problem from '../../components/landing/Problem'
import HowItWorks from '../../components/landing/HowItWorks'
import Features from '../../components/landing/Features'
import Pilot from '../../components/landing/Pilot'
import Faq from '../../components/landing/Faq'
import DemoForm from '../../components/landing/DemoForm'
import Footer from '../../components/landing/Footer'

function Landing() {
  return (
    <main className="min-h-screen bg-white text-gray-900">
      <Navbar />
      <Hero />
      <Problem />
      <HowItWorks />
      <Features />
      <Pilot />
      <Faq />
      <DemoForm />
      <Footer />
    </main>
  )
}

export default Landing
