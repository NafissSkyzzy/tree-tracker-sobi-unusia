import { useState } from 'react'
import { ChevronDown, ClipboardList, Clock, Mic, Sprout } from 'lucide-react'
import {
  EVENT_INFO,
  RUNDOWN_SESSIONS,
  type RundownSessionIcon,
} from '../constants/eventContent'

const SESSION_ICONS: Record<RundownSessionIcon, typeof ClipboardList> = {
  preparation: ClipboardList,
  ceremony: Mic,
  action: Sprout,
}

export function RundownTimelineSection() {
  const [openSessionId, setOpenSessionId] = useState<string>(
    RUNDOWN_SESSIONS[0]?.id ?? '',
  )

  const handleToggleSession = (sessionId: string) => {
    setOpenSessionId((current) => (current === sessionId ? '' : sessionId))
  }

  return (
    <section
      id="rundown"
      aria-labelledby="rundown-heading"
      className="mx-auto max-w-6xl scroll-mt-16 px-4 py-12 sm:scroll-mt-20 sm:px-6 sm:py-16 lg:px-8 lg:py-20"
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:items-start lg:gap-12">
        <div className="min-w-0 space-y-4 sm:space-y-5">
          <span className="tt-sticker-tab">Rundown Acara</span>
          <h2
            id="rundown-heading"
            className="tt-display text-[clamp(1.625rem,3.4vw,2.375rem)] font-bold leading-[1.12] text-[#123d1b]"
          >
            Rangkaian kegiatan hari pelaksanaan
          </h2>
          <p className="text-[0.9375rem] font-semibold leading-[1.65] text-[#37523b] sm:text-base">
            Susunan acara dibagi menjadi tiga sesi berurutan. Pilih sesi untuk melihat urutan
            kegiatannya.
          </p>

          <div className="tt-leaf-tile flex items-center gap-3.5 p-4 sm:gap-4 sm:p-5">
            <span className="tt-icon-disc" aria-hidden="true">
              <Clock className="h-5 w-5" strokeWidth={2.25} />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-black tracking-[0.04em] uppercase text-[#164f20]">
                Waktu Acara
              </p>
              <p className="tt-display mt-0.5 text-xl font-bold leading-snug text-[#123d1b] tabular-nums sm:text-2xl">
                {EVENT_INFO.timeRangeLabel}
              </p>
            </div>
          </div>

          <p className="text-xs font-semibold leading-5 text-[#435e47] sm:text-[0.8125rem]">
            Berikut rangkaian kegiatan Aksi Sobat Bumi UNUSIA 2026. Kenali dan ikuti setiap sesi sesuai jadwal yang telah ditentukan.
          </p>
        </div>

        <div className="min-w-0 space-y-3.5 sm:space-y-4">
          {RUNDOWN_SESSIONS.map((session) => {
            const isOpen = openSessionId === session.id
            const triggerId = `rundown-trigger-${session.id}`
            const panelId = `rundown-panel-${session.id}`
            const SessionIcon = SESSION_ICONS[session.icon]

            return (
              <div
                key={session.id}
                className={`overflow-hidden rounded-[22px] bg-[#fffdeb] transition-colors duration-150 motion-reduce:transition-none ${
                  isOpen
                    ? 'border-2 border-[#164f20]'
                    : 'border-[1.5px] border-[#4b634e]'
                }`}
              >
                <h3>
                  <button
                    id={triggerId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => handleToggleSession(session.id)}
                    className={`flex min-h-[68px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#164f20] motion-reduce:transition-none sm:gap-4 sm:px-5 sm:py-4 ${
                      isOpen
                        ? 'bg-[#eef8d2] text-[#123d1b]'
                        : 'bg-[#fffdeb] text-[#123d1b] hover:bg-[#e8f4e5] active:bg-[#eef8d2]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-3 sm:gap-3.5">
                      <span
                        aria-hidden="true"
                        className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#164f20] sm:h-11 sm:w-11 ${
                          isOpen
                            ? 'bg-[#c9f347] text-[#123d1b]'
                            : 'bg-[#e8f4e5] text-[#164f20]'
                        }`}
                      >
                        <SessionIcon className="h-[18px] w-[18px] sm:h-5 sm:w-5" strokeWidth={2.25} />
                      </span>

                      <span className="min-w-0">
                        <span className="block tt-mono text-[0.75rem] font-medium leading-4 text-[#164f20] tabular-nums">
                          Sesi {session.order} &middot; {session.timeRange}
                        </span>
                        <span className="mt-0.5 block tt-display text-[1.0625rem] font-bold leading-snug text-[#123d1b] sm:text-xl">
                          {session.title}
                        </span>
                      </span>
                    </span>

                    <ChevronDown
                      aria-hidden="true"
                      strokeWidth={2.5}
                      className={`h-5 w-5 shrink-0 text-[#164f20] transition-transform duration-150 motion-reduce:transition-none ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </h3>

                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={triggerId}
                  hidden={!isOpen}
                  className="border-t border-[#c8ddaa] px-4 py-4 sm:px-5 sm:py-5"
                >
                  <ol className="relative pl-7 sm:pl-8">
                    <span
                      aria-hidden="true"
                      className="absolute bottom-3 left-[9px] top-3 w-[2px] rounded-full bg-[#72ac3d] sm:left-[10px]"
                    />

                    {session.activities.map((activity, idx) => {
                      const isLast = idx === session.activities.length - 1
                      return (
                        <li
                          key={activity.id}
                          className={`relative flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 sm:flex-nowrap ${
                            isLast ? 'pb-1' : 'border-b border-[#c8ddaa]/70'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`absolute -left-[24px] top-[15px] h-3 w-3 rounded-full border-2 border-[#164f20] sm:-left-[27px] ${
                              idx === 0 ? 'bg-[#c9f347]' : 'bg-[#fffdeb]'
                            }`}
                          />

                          {activity.timeLabel ? (
                            <span className="tt-mono shrink-0 text-xs font-medium text-[#164f20] tabular-nums sm:text-[0.8125rem]">
                              {activity.timeLabel}
                            </span>
                          ) : null}

                          <span className="min-w-0 flex-1 text-[0.9375rem] font-bold leading-[1.45] text-[#123d1b] sm:text-base">
                            {activity.title}
                          </span>
                        </li>
                      )
                    })}
                  </ol>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
