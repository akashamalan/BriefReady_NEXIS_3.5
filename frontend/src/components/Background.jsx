import { Component, useState } from 'react'
import HeroGeometric from '@/components/ui/hero-geometric'
import swirl from '@/assets/swirl.jpg'

function canUseWebGL() {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'))
  } catch {
    return false
  }
}

function StillBackground() {
  return <div aria-hidden="true" className="fixed inset-0 -z-10 bg-cover bg-center" style={{ backgroundImage: `url(${swirl})` }} />
}

class BackgroundBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export default function Background({ color1, color2, speed }) {
  const [supported] = useState(canUseWebGL)
  const still = <StillBackground />

  if (!supported) return still

  return (
    <BackgroundBoundary fallback={still}>
      <HeroGeometric color1={color1} color2={color2} speed={speed} className="fixed inset-0 -z-10 min-h-0" />
    </BackgroundBoundary>
  )
}
