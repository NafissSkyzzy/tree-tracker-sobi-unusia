import bananaLeftSvg from '@/assets/kv/banana-left.svg'
import bananaRightSvg from '@/assets/kv/banana-right.svg'
import cornerLeavesLeftSvg from '@/assets/kv/corner-leaves-left.svg'
import cornerLeavesRightSvg from '@/assets/kv/corner-leaves-right.svg'
import fernLeftSvg from '@/assets/kv/fern-left.svg'
import fernRightSvg from '@/assets/kv/fern-right.svg'
import radialRaysSvg from '@/assets/kv/radial-rays.svg'
import sparkleSvg from '@/assets/kv/sparkle.svg'
import vineTopLeftSvg from '@/assets/kv/vine-top-left.svg'
import vineTopRightSvg from '@/assets/kv/vine-top-right.svg'

export interface RegisterCanopyHeroProps {
  mode: 'form' | 'result'
  resultTone?: 'complete' | 'pending' | 'partial'
}

export function RegisterCanopyHero({ mode, resultTone = 'partial' }: RegisterCanopyHeroProps) {
  const isResult = mode === 'result'

  let titleFirst = 'REGISTRASI '
  let titleSecond = 'PESERTA'
  let subtitle = 'Daftar sekali untuk pencatatan peserta dan penerbitan sertifikat resmi.'

  if (isResult) {
    if (resultTone === 'complete') {
      titleFirst = 'REGISTRASI '
      titleSecond = 'SELESAI!'
      subtitle = 'Data tercatat, sertifikat siap, dan email telah dilaporkan terkirim oleh server.'
    } else if (resultTone === 'pending') {
      titleFirst = 'REGISTRASI '
      titleSecond = 'DIPROSES'
      subtitle = 'Simpan nomor sertifikat Anda. Pengiriman email belum terkonfirmasi terkirim.'
    } else {
      titleFirst = 'STATUS '
      titleSecond = 'REGISTRASI'
      subtitle = 'Periksa detail status sertifikat dan email dari server di bawah ini.'
    }
  }

  return (
    <header className="kv-canopy-hero px-3.5 py-5 sm:px-5 sm:py-7">
      <img
        src={radialRaysSvg}
        alt=""
        aria-hidden="true"
        width={900}
        height={900}
        className="pointer-events-none absolute left-1/2 top-1/2 h-[640px] w-[640px] -translate-x-1/2 -translate-y-1/2 select-none object-cover opacity-35 sm:h-[820px] sm:w-[820px]"
      />
      <img
        src={vineTopLeftSvg}
        alt=""
        aria-hidden="true"
        width={180}
        height={146}
        className="pointer-events-none absolute -left-3 -top-2 w-24 select-none opacity-85 sm:w-36"
      />
      <img
        src={vineTopRightSvg}
        alt=""
        aria-hidden="true"
        width={120}
        height={136}
        className="pointer-events-none absolute -right-2 -top-2 w-20 select-none opacity-85 sm:w-28"
      />

      {isResult ? (
        <>
          <img
            src={bananaLeftSvg}
            alt=""
            aria-hidden="true"
            width={100}
            height={280}
            className="pointer-events-none absolute -bottom-16 -left-5 w-20 select-none opacity-90 sm:w-24"
          />
          <img
            src={bananaRightSvg}
            alt=""
            aria-hidden="true"
            width={108}
            height={316}
            className="pointer-events-none absolute -bottom-16 -right-5 w-20 select-none opacity-90 sm:w-28"
          />
        </>
      ) : (
        <>
          <img
            src={fernLeftSvg}
            alt=""
            aria-hidden="true"
            width={124}
            height={170}
            className="pointer-events-none absolute -bottom-12 -left-4 w-20 select-none opacity-85 sm:w-28"
          />
          <img
            src={fernRightSvg}
            alt=""
            aria-hidden="true"
            width={122}
            height={202}
            className="pointer-events-none absolute -bottom-14 -right-4 w-20 select-none opacity-85 sm:w-28"
          />
          <img
            src={cornerLeavesLeftSvg}
            alt=""
            aria-hidden="true"
            width={180}
            height={98}
            className="pointer-events-none absolute -bottom-7 left-0 hidden w-36 select-none opacity-80 sm:block"
          />
          <img
            src={cornerLeavesRightSvg}
            alt=""
            aria-hidden="true"
            width={200}
            height={126}
            className="pointer-events-none absolute -bottom-8 right-0 hidden w-40 select-none opacity-80 sm:block"
          />
        </>
      )}

      <div className="relative z-10 flex w-full flex-col items-center text-center">
        <span className="kv-event-pill inline-flex max-w-full flex-wrap items-center justify-center px-4 py-1.5 text-[0.6875rem] font-extrabold tracking-[0.05em] uppercase sm:text-xs">
          AKSI SOBAT BUMI • UNUSIA 2026
        </span>

        <div className="relative mt-3 flex w-full max-w-full items-center justify-center px-1">
          <img
            src={sparkleSvg}
            alt=""
            aria-hidden="true"
            width={28}
            height={28}
            className="pointer-events-none mr-1 mb-5 hidden h-5 w-5 shrink-0 select-none md:block"
          />
          <h1 className="kv-sticker-title max-w-full text-balance break-words text-[clamp(2rem,8.8vw,3.2rem)] tracking-tight sm:text-[clamp(2.5rem,6.4vw,3.35rem)]">
            <span className="block text-[#fffdeb] sm:inline">{titleFirst}</span>
            <span className="block whitespace-nowrap text-[#c9f347] sm:inline">{titleSecond}</span>
          </h1>
          <img
            src={sparkleSvg}
            alt=""
            aria-hidden="true"
            width={30}
            height={30}
            className="pointer-events-none ml-1 mt-4 hidden h-6 w-6 shrink-0 select-none md:block"
          />
        </div>

        <p className="mt-3 max-w-full rounded-xl bg-[#113f1c]/75 px-3 py-1.5 text-[0.75rem] font-bold leading-5 text-[#fffdeb] sm:px-3.5 sm:text-[0.8125rem]">
          {subtitle}
        </p>
      </div>
    </header>
  )
}
