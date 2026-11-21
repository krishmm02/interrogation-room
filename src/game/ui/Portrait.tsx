import { ImageOff, RotateCw } from 'lucide-react'
import { cn } from '@/lib/utils'

/** A generated image slot: shimmer while developing, retry on failure. */
export function Portrait({
  src,
  alt,
  failed,
  onRetry,
  className,
  label,
}: {
  src?: string
  alt: string
  failed?: boolean
  onRetry?: () => void
  className?: string
  label?: string
}) {
  return (
    <div className={cn('relative overflow-hidden bg-secondary', className)}>
      {src ? (
        <img src={src} alt={alt} className="h-full w-full object-cover rise" />
      ) : failed ? (
        <button
          type="button"
          onClick={onRetry}
          className="flex h-full w-full flex-col items-center justify-center gap-2 text-xs text-muted-foreground hover:text-foreground"
        >
          <ImageOff className="h-5 w-5" />
          <span className="inline-flex items-center gap-1">
            <RotateCw className="h-3 w-3" /> Retake photo
          </span>
        </button>
      ) : (
        <div className="flex h-full w-full animate-pulse items-center justify-center bg-gradient-to-b from-secondary to-accent">
          <span className="font-type text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Developing…</span>
        </div>
      )}
      {label && (
        <span className="absolute bottom-1.5 left-1.5 rounded-sm bg-black/70 px-1.5 py-0.5 font-type text-[10px] uppercase tracking-widest text-paper">
          {label}
        </span>
      )}
    </div>
  )
}

export function StressMeter({ value, compact }: { value: number; compact?: boolean }) {
  const color = value >= 75 ? 'bg-blood' : value >= 45 ? 'bg-primary' : 'bg-muted-foreground'
  return (
    <div className={cn('w-full', compact ? '' : 'space-y-1')}>
      {!compact && (
        <div className="flex justify-between font-type text-[11px] uppercase tracking-widest text-muted-foreground">
          <span>Stress</span>
          <span className={value >= 75 ? 'text-blood' : ''}>{value}%</span>
        </div>
      )}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary" role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label="Stress">
        <div className={cn('h-full transition-all duration-700', color)} style={{ width: `${value}%` }} />
      </div>
    </div>
  )
}
