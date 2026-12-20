import { useEffect } from 'react'
import { Board } from './landing/Board'
import { Checks } from './landing/Checks'
import { Closing } from './landing/Closing'
import { Cost } from './landing/Cost'
import { Crash } from './landing/Crash'
import { Credits } from './landing/Credits'
import { Header } from './landing/Header'
import { Hero } from './landing/Hero'
import { Privacy } from './landing/Privacy'
import { Problem } from './landing/Problem'
import { RoadTest } from './landing/RoadTest'
import { Steps } from './landing/Steps'

export default function LandingPage() {
  useEffect(() => {
    document.title = 'TRAZEAI: road safety from ordinary CCTV'
  }, [])
  return (
    <div className="bg-white text-fg">
      <a href="#main" className="sr-only-focusable fixed top-2 left-2 z-[100] rounded-md bg-asphalt px-3 py-2 font-semibold text-white">
        Skip to content
      </a>
      <Header />
      <main id="main" tabIndex={-1} className="outline-none">
        <Hero />
        <div aria-hidden className="kerb h-5" />
        <RoadTest />
        <Problem />
        <Checks />
        <Board />
        <Steps />
        <Crash />
        <Privacy />
        <Cost />
        <Credits />
      </main>
      <Closing />
    </div>
  )
}
