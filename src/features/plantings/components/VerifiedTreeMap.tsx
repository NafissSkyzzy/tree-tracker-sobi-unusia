import { useEffect, useRef } from 'react'
import L from 'leaflet'
import { CircleMarker, MapContainer, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet'
import { SPECIES_MARKER_COLORS } from '@/features/plantings/constants/mapStyles'
import type { PublicTreePin } from '@/types'
import { formatCoordinates, type CoordinateFormat } from '@/utils/coordinates'

interface ViewportControllerProps {
  pins: readonly PublicTreePin[]
  selectedPin: PublicTreePin | null
  defaultCenter: { lat: number; lng: number }
  defaultZoom: number
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function MapViewportController({
  pins,
  selectedPin,
  defaultCenter,
  defaultZoom,
}: ViewportControllerProps) {
  const map = useMap()
  const lastFitKeyRef = useRef<string | null>(null)
  const lastSelectedIdRef = useRef<string | null>(null)

  useEffect(() => {
    const container = map.getContainer()
    if (typeof ResizeObserver === 'undefined') {
      map.invalidateSize()
      return
    }
    const observer = new ResizeObserver(() => {
      map.invalidateSize()
    })
    observer.observe(container)
    return () => {
      observer.disconnect()
    }
  }, [map])

  useEffect(() => {
    const fitKey = pins.map((pin) => pin.id).join('|')
    if (lastFitKeyRef.current === fitKey) return
    lastFitKeyRef.current = fitKey

    const animate = !prefersReducedMotion()
    if (pins.length === 0) {
      map.setView([defaultCenter.lat, defaultCenter.lng], defaultZoom, { animate })
      return
    }

    if (pins.length === 1) {
      const onlyPin = pins[0]
      if (!onlyPin) return
      map.setView(
        [onlyPin.coordinates.latitude, onlyPin.coordinates.longitude],
        Math.max(defaultZoom, 15),
        { animate },
      )
      return
    }

    const bounds = L.latLngBounds(
      pins.map((pin) => [pin.coordinates.latitude, pin.coordinates.longitude] as [number, number]),
    )
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16, animate })
  }, [map, pins, defaultCenter.lat, defaultCenter.lng, defaultZoom])

  useEffect(() => {
    const nextId = selectedPin?.id ?? null
    if (lastSelectedIdRef.current === nextId) return
    lastSelectedIdRef.current = nextId

    if (!selectedPin) return
    const targetZoom = Math.max(map.getZoom(), 15)
    map.setView(
      [selectedPin.coordinates.latitude, selectedPin.coordinates.longitude],
      targetZoom,
      { animate: !prefersReducedMotion() },
    )
  }, [map, selectedPin])

  return null
}

export interface VerifiedTreeMapProps {
  pins: readonly PublicTreePin[]
  selectedPinId: string | null
  onSelectPin: (pinId: string) => void
  format: CoordinateFormat
  defaultCenter: { lat: number; lng: number }
  defaultZoom: number
}

export function VerifiedTreeMap({
  pins,
  selectedPinId,
  onSelectPin,
  format,
  defaultCenter,
  defaultZoom,
}: VerifiedTreeMapProps) {
  const selectedPin = selectedPinId
    ? pins.find((pin) => pin.id === selectedPinId) ?? null
    : null

  return (
    <div className="relative isolate z-0 h-[54dvh] min-h-[340px] max-h-[600px] w-full bg-surface-muted">
      <MapContainer
        center={[defaultCenter.lat, defaultCenter.lng]}
        zoom={defaultZoom}
        scrollWheelZoom
        className="h-full w-full font-sans"
        aria-label="Peta sebaran pohon terverifikasi"
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
          maxZoom={19}
        />

        <MapViewportController
          pins={pins}
          selectedPin={selectedPin}
          defaultCenter={defaultCenter}
          defaultZoom={defaultZoom}
        />

        {pins.map((pin) => {
          const isSelected = pin.id === selectedPinId
          const palette = SPECIES_MARKER_COLORS[pin.speciesCommonName]
          return (
            <CircleMarker
              key={pin.id}
              center={[pin.coordinates.latitude, pin.coordinates.longitude]}
              radius={isSelected ? 10 : 7}
              pathOptions={{
                color: isSelected ? '#141a16' : '#ffffff',
                weight: isSelected ? 3 : 2,
                fillColor: palette.fill,
                fillOpacity: isSelected ? 1 : 0.9,
              }}
              eventHandlers={{
                click: () => onSelectPin(pin.id),
              }}
            >
              <Tooltip direction="top" offset={[0, -8]}>
                <span className="text-xs font-medium">
                  {pin.speciesCommonName} ({pin.plantedAt})
                </span>
              </Tooltip>
              <Popup>
                <div className="space-y-1 text-xs text-ink">
                  <p className="font-semibold">{pin.speciesCommonName}</p>
                  <p className="tabular-nums">Tanggal tanam: {pin.plantedAt}</p>
                  <p className="font-mono">
                    {formatCoordinates(pin.coordinates.latitude, pin.coordinates.longitude, format)}
                  </p>
                  <p className="text-ink-muted">Status: Terverifikasi</p>
                </div>
              </Popup>
            </CircleMarker>
          )
        })}
      </MapContainer>
    </div>
  )
}
