/**
 * Bouton du design system, écrit à la manière de shadcn/ui :
 * le code du composant vit DANS le projet (on le possède et on l'adapte), il n'est pas
 * caché dans une bibliothèque. cva (class-variance-authority) déclare les variantes.
 */
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-colors disabled:pointer-events-none disabled:bg-[#2a2a2a] disabled:text-[#8a8a8a] [&_svg]:size-5 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        gold: 'bg-gold text-ink hover:bg-gold-hover', // action principale : UNE seule par zone
        outline: 'border border-gold text-gold hover:bg-gold-soft',
        ghost: 'text-ivory hover:bg-ink-soft',
        dark: 'bg-ink text-ivory hover:bg-ink-soft', // sur fond clair
        link: 'text-ivory underline underline-offset-4 hover:text-gold',
        // Variantes pour les zones CLAIRES (ERP) : l'or en texte sur blanc n'est pas assez contrasté
        subtle: 'border border-[#d4d4d8] bg-white text-ink hover:bg-[#f4f4f5] disabled:bg-[#f4f4f5] disabled:text-[#a1a1aa]',
        danger: 'bg-bad-strong text-white hover:bg-bad-hover disabled:bg-erp-soft disabled:text-erp-subtle',
        // ERP « Ivoire et or » (21 décembre 2026) : variantes propres à l'ERP, la boutique ne change pas.
        // Un bouton désactivé devient beige clair : il ne doit pas avoir l'air actif au milieu de l'ivoire.
        erpPrimary: 'bg-gold text-ink hover:bg-gold-hover disabled:bg-erp-soft disabled:text-erp-subtle', // UNE action principale par zone
        erpDark: 'bg-ink text-ivory hover:bg-ink-soft disabled:bg-erp-soft disabled:text-erp-subtle', // actions répétées sur chaque ligne
        erpSubtle: 'border border-erp-line-strong bg-white text-ink hover:bg-erp-soft disabled:bg-erp-soft disabled:text-erp-subtle',
      },
      size: {
        md: 'min-h-12 px-7 text-[15px]', // 48 px : cible tactile confortable
        sm: 'min-h-11 px-5 text-sm', // 44 px : minimum recommandé
        icon: 'size-11', // bouton carré à icône seule (aria-label obligatoire)
      },
    },
    defaultVariants: { variant: 'gold', size: 'md' },
  },
)

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    /** asChild : applique le style à l'enfant (ex. un <Link>) au lieu de créer un <button> */
    asChild?: boolean
  }

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : 'button'
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />
}
