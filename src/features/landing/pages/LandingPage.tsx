import { useCallback, useEffect, useRef, useState } from 'react'
import { getPublicTreePins } from '@/features/plantings/api/publicTreePinsApi'
import type { PublicTreePin } from '@/types'
import { ImpactStrip, type LandingDataStatus } from '../components/ImpactStrip'
import { LandingFinalCta } from '../components/LandingFinalCta'
import { LandingFooter } from '../components/LandingFooter'
import { LandingHero } from '../components/LandingHero'
import { LandingMapShowcase } from '../components/LandingMapShowcase'
import { LandingNav } from '../components/LandingNav'
import { PlantingProcessSection } from '../components/PlantingProcessSection'
import '../styles/landingCanopy.css'

export function LandingPage() {
  const [status, setStatus] = useState<LandingDataStatus>('loading')
  const [pins, setPins] = useState<PublicTreePin[]>([])
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const requestIdRef = useRef(0)

  const fetchPins = useCallback(async (requestId: number) => {
    try {
      const records = await getPublicTreePins()
      if (requestIdRef.current !== requestId) return
      setPins(records)
      setErrorMessage(null)
      setStatus('synced')
    } catch (error) {
      if (requestIdRef.current !== requestId) return
      setPins([])
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Data penanaman belum dapat dimuat saat ini.',
      )
      setStatus('error')
    }
  }, [])

  const handleRefresh = useCallback(() => {
    const requestId = ++requestIdRef.current
    setStatus('loading')
    setErrorMessage(null)
    void fetchPins(requestId)
  }, [fetchPins])

  useEffect(() => {
    const requestId = ++requestIdRef.current
    void fetchPins(requestId)
    return () => {
      requestIdRef.current += 1
    }
  }, [fetchPins])

  useEffect(() => {
    const previousTitle = document.title
    document.title = 'Tree Tracker | Aksi Sobat Bumi UNUSIA 2026'
    return () => {
      document.title = previousTitle
    }
  }, [])

  return (
    <div className="tt-landing flex flex-col">
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>

      <LandingNav />

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        <LandingHero />
        <ImpactStrip
          status={status}
          pins={pins}
          errorMessage={errorMessage}
          onRetry={handleRefresh}
        />
        <LandingMapShowcase
          status={status}
          pins={pins}
          errorMessage={errorMessage}
          onRetry={handleRefresh}
        />
        <PlantingProcessSection />
        <LandingFinalCta />
      </main>

      <LandingFooter />
    </div>
  )
}
