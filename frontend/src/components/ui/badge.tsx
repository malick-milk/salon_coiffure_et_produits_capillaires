import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** Étiquette de statut : la couleur ne suffit jamais, le libellé est toujours présent */
const badgeVariants = cva('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold', {
  variants: {
    tone: {
      gold: 'bg-gold text-ink',
      // Fonds `badge-*` : valeurs boutique, redéfinies pour l'ERP dans `.erp-light` (index.css)
      warning: 'bg-badge-warn text-gold-text',
      neutral: 'bg-badge-neutral text-badge-neutral-text',
      success: 'bg-badge-ok text-ok',
      info: 'bg-badge-info text-info',
      danger: 'bg-badge-bad text-bad',
    },
  },
  defaultVariants: { tone: 'neutral' },
})

export function Badge({ className, tone, ...props }: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />
}
