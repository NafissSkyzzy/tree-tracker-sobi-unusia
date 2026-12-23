import { useCallback, useEffect, useRef, useState } from 'react'
import { getPublicTreePins } from '@/features/plantings/api/publicTreePinsApi'
import type { PublicTreePin } from '@/types'
import { AboutEventSection } from '../components/AboutEventSection'
import { CollaboratorsSection } from '../components/CollaboratorsSection'
import { EventInfoSection } from '../components/EventInfoSection'
import { GoalsSection } from '../components/GoalsSection'
import { ImpactGallerySection } from '../components/ImpactGallerySection'
import type { LandingDataStatus } from '../components/ImpactStrip'
import { LandingFinalCta } from '../components/LandingFinalCta'
import { LandingFooter } from '../components/LandingFooter'
import { LandingHero } from '../components/LandingHero'
import { LandingMapShowcase } from '../components/LandingMapShowcase'
import { LandingNav } from '../components/LandingNav'
import { MissionTreesSection } from '../components/MissionTreesSection'
import { RundownTimelineSection } from '../components/RundownTimelineSection'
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
    document.title = 'Aksi Sobat Bumi UNUSIA 2026 | Tree Tracker'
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
        <AboutEventSection />
        <MissionTreesSection status={status} pins={pins} />
        <EventInfoSection />
        <RundownTimelineSection />
        <GoalsSection />
        <ImpactGallerySection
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
        <CollaboratorsSection />
        <LandingFinalCta />
      </main>

      <LandingFooter />
    </div>
  )
}
