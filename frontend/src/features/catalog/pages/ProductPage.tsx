/** FICHE PRODUIT : photos, prix, contenances (variantes), quantité, ajout au panier */
import { Check, Minus, Plus, ShoppingBag, Store, Truck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ImagePlaceholder } from '@/components/common/Placeholder'
import { Seo } from '@/components/common/Seo'
import { QueryError } from '@/components/common/States'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { MAX_QUANTITY_PER_ITEM, useCart } from '@/features/cart/store'
import { formatPrice } from '@/lib/format'
import { apiErrorMessage, apiErrorStatus } from '@/lib/http'
import { cn } from '@/lib/utils'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { hasMemberOffer, MemberCounter, MemberPriceBlock } from '../components/MemberOffer'
import { stockLabel, untilLabel } from '../components/ProductCard'
import type { ProductDetail } from '@/types/api'
import { useProduct } from '../hooks'

export function ProductPage() {
  const { slug = '' } = useParams()
  const { data: product, isPending, isError, error, refetch } = useProduct(slug)
  const add = useCart((s) => s.add)
  const [quantity, setQuantity] = useState(1)
  const [added, setAdded] = useState(false)
  // La confirmation « Ajouté » s'efface après 2,5 s. La minuterie est une ressource : elle est ANNULÉE si la cliente
  // quitte la page avant (fonction de nettoyage de useEffect, l'équivalent React du finally).
  useEffect(() => {
    if (!added) return
    const timer = window.setTimeout(() => setAdded(false), 2500)
    return () => window.clearTimeout(timer)
  }, [added])

  if (isError) {
    if (apiErrorStatus(error) === 404) return <NotFoundPage />
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <QueryError message={apiErrorMessage(error)} onRetry={() => refetch()} />
      </div>
    )
  }

  if (isPending) {
    return (
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-2" aria-busy="true">
        <Skeleton className="aspect-square" />
        <div className="flex flex-col gap-4">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-12 w-3/4" />
          <Skeleton className="h-10 w-40" />
          <Skeleton className="h-28" />
        </div>
      </div>
    )
  }

  const soldOut = product.stock_status === 'out_of_stock'
  const fullName = [product.name, product.unit_size].filter(Boolean).join(' ')

  const addToCart = () => {
    add({ productId: product.id, slug: product.slug, name: product.name, unitSize: product.unit_size, price: product.price, memberPrice: product.member_price ?? null }, quantity)
    setAdded(true)
  }

  return (
    <div className="px-4 pt-8 pb-24 sm:px-6">
      <Seo title={fullName} description={product.short_description ?? `${fullName} — ${formatPrice(product.price)}. Soin capillaire Dabo Hair.`} />
      <div className="mx-auto flex max-w-7xl flex-col gap-10">
        <nav aria-label="Fil d'Ariane" className="flex flex-wrap items-center gap-2 text-sm text-[#a3a3a3]">
          <Link to="/" className="py-2 hover:text-gold">Accueil</Link>
          <span aria-hidden="true">/</span>
          <Link to="/boutique" className="py-2 hover:text-gold">Boutique</Link>
          <span aria-hidden="true">/</span>
          <Link to={`/boutique?category=${product.category.slug}`} className="py-2 hover:text-gold">{product.category.name}</Link>
          <span aria-hidden="true">/</span>
          <span className="text-ivory" aria-current="page">{fullName}</span>
        </nav>

        <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
          <div className="flex flex-col gap-4">
            {product.images[0] ? (
              <img src={product.images[0].url} alt={product.images[0].alt} className="aspect-square w-full rounded-[20px] object-cover" />
            ) : (
              <ImagePlaceholder label="Photo principale" hint="1200 × 1200 px · fond uni" className="aspect-square rounded-[20px]" />
            )}
          </div>

          <div className="flex flex-col gap-6">
            {product.brand && <p className="text-[13px] font-semibold tracking-[0.16em] text-gold uppercase">{product.brand.name} · fabrication maison</p>}
            <h1 className="font-display text-4xl leading-tight font-semibold sm:text-5xl">{product.name}</h1>
            {hasMemberOffer(product) ? (
              <>
                <MemberPriceBlock product={product} />
                {product.member_offer!.status !== 'sold_out' && <MemberCounter remaining={product.member_offer!.remaining} limit={product.member_offer!.limit} />}
              </>
            ) : product.promotion?.applies ? (
              // Promotion en cours : prix promo, prix initial barré, date de fin (le prix initial ne change pas)
              <div className="flex flex-col gap-1">
                <p className="flex flex-wrap items-baseline gap-3">
                  <strong className="text-3xl font-semibold text-gold">{formatPrice(product.promotion.price)}</strong>
                  <s className="text-lg text-[#8a857b]">{formatPrice(product.price)}</s>
                  <span className="rounded-full bg-gold px-2.5 py-0.5 text-sm font-bold text-ink">−{product.promotion.percent} %</span>
                </p>
                <span className="text-sm text-[#a3a3a3]">Promotion {untilLabel(product.promotion.ends_on)}{product.unit_size && ` · ${product.unit_size}`}</span>
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                <p className="flex items-baseline gap-3">
                  <strong className="text-3xl font-semibold">{formatPrice(product.price)}</strong>
                  <span className="text-sm text-[#a3a3a3]">TTC{product.unit_size && ` · ${product.unit_size}`}</span>
                </p>
                {product.promotion && (
                  <p className="text-sm text-gold">
                    −{product.promotion.percent} % pour les membres {untilLabel(product.promotion.ends_on)} : <Link to={`/inscription?redirect=${encodeURIComponent(`/produits/${product.slug}`)}`} className="font-semibold underline underline-offset-4">créer mon compte gratuit</Link>
                  </p>
                )}
              </div>
            )}

            {product.variants.length > 0 && (
              <div className="flex flex-col gap-2.5">
                <p id="variant-label" className="text-sm text-muted">Contenance</p>
                <div role="group" aria-labelledby="variant-label" className="flex flex-wrap gap-2.5">
                  {product.variants.map((v) => (
                    <Link
                      key={v.slug}
                      to={`/produits/${v.slug}`}
                      aria-current={v.is_current ? 'true' : undefined}
                      onClick={() => setQuantity(1)}
                      className={cn(
                        'flex min-h-12 flex-col justify-center rounded-xl px-5 text-[15px]',
                        v.is_current ? 'border-2 border-gold bg-gold-soft font-semibold' : 'border border-[#3a3a3a] hover:border-gold',
                      )}
                    >
                      {v.unit_size}
                      <span className={cn('text-xs', v.is_current ? 'text-gold' : 'text-[#a3a3a3]')}>{formatPrice(v.price)}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <p className={cn('flex items-center gap-2.5 text-[15px]', soldOut ? 'text-[#a3a3a3]' : 'text-[#86efac]')}>
              <span aria-hidden="true" className={cn('size-2.5 rounded-full', soldOut ? 'bg-[#6b6b6b]' : 'bg-[#22c55e]')} />
              {stockLabel(product)}
            </p>

            <div className="flex flex-wrap items-center gap-3.5">
              <div role="group" aria-label="Quantité" className="flex min-h-[52px] items-center rounded-full border border-[#3a3a3a]">
                <Button variant="ghost" size="icon" aria-label="Diminuer la quantité" disabled={quantity <= 1 || soldOut} onClick={() => setQuantity((q) => q - 1)}>
                  <Minus aria-hidden="true" />
                </Button>
                <span aria-live="polite" className="min-w-9 text-center text-lg font-semibold">{quantity}</span>
                <Button variant="ghost" size="icon" aria-label="Augmenter la quantité" disabled={quantity >= MAX_QUANTITY_PER_ITEM || soldOut} onClick={() => setQuantity((q) => q + 1)}>
                  <Plus aria-hidden="true" />
                </Button>
              </div>
              {/* Une gamme le contient : le produit seul passe au second plan, la gamme est mise en avant juste dessous */}
              <Button className="min-h-[52px] flex-1 basis-60" variant={product.in_bundle ? 'outline' : undefined} disabled={soldOut} onClick={addToCart}>
                {added ? <Check aria-hidden="true" /> : <ShoppingBag aria-hidden="true" />}
                {soldOut ? 'Indisponible' : added ? 'Ajouté au panier' : product.in_bundle ? 'Ajouter ce produit seul' : 'Ajouter au panier'}
              </Button>
            </div>
            {/* Annonce vocale pour les lecteurs d'écran */}
            <p className="sr-only" aria-live="polite">{added ? `${quantity} ${fullName} ajouté au panier` : ''}</p>
            {added && (
              <Link to="/panier" className="w-fit text-sm font-semibold text-gold underline underline-offset-4">Voir le panier</Link>
            )}
            {product.in_bundle && <BundleOffer offer={product.in_bundle} productName={product.name} />}

            {product.bundle_items && product.bundle_items.length > 0 && (
              <div className="flex flex-col gap-2">
                <h2 className="text-sm font-semibold text-muted">Dans la gamme</h2>
                <ul className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[15px] text-[#e6e1d6]">
                  {product.bundle_items.map((i) => (
                    <li key={i.slug} className="flex items-center gap-2">
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-gold" />
                      <Link to={`/produits/${i.slug}`} className="py-1 hover:text-gold">{i.quantity > 1 ? `${i.quantity} × ` : ''}{i.name}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <ul className="flex flex-col gap-3.5 border-y border-ink-line py-5 text-[15px] text-[#d9d9d9]">
              <li className="flex items-center gap-3"><Store className="size-5 text-gold" aria-hidden="true" />Retrait gratuit en boutique</li>
              <li className="flex items-center gap-3"><Truck className="size-5 text-gold" aria-hidden="true" />Livraison à Dakar selon la zone</li>
              <li className="flex items-center gap-3"><Check className="size-5 text-gold" aria-hidden="true" />Paiement à la réception (espèces, Wave, Orange Money ou Free Money)</li>
            </ul>
            <p className="text-[13px] text-[#a3a3a3]">Référence : {product.sku} · Numéro de lot et date de péremption imprimés sur le flacon</p>
          </div>
        </div>

        <section aria-labelledby="description-title" className="flex max-w-3xl flex-col gap-4">
          <h2 id="description-title" className="font-display text-3xl font-semibold">Description</h2>
          {/* Texte affiché comme TEXTE (jamais en HTML brut) : protection contre le XSS */}
          <p className="leading-relaxed whitespace-pre-line text-[#d9d9d9]">
            {product.description ?? '[Description à fournir par l’entreprise : bienfaits, conseils d’utilisation, composition.]'}
          </p>
        </section>
      </div>
    </div>
  )
}

/**
 * « MIEUX EN ROUTINE » (maquette validée le 25 novembre 2026) : la gamme qui contient ce produit, avec l'économie.
 * Une seule proposition, choisie par le serveur (la moins chère en stock) : trop de choix ne fait pas vendre.
 */
function BundleOffer({ offer, productName }: { offer: NonNullable<ProductDetail['in_bundle']>; productName: string }) {
  const add = useCart((s) => s.add)
  const navigate = useNavigate()
  const take = () => {
    add({ productId: offer.id, slug: offer.slug, name: offer.name, unitSize: offer.unit_size, price: offer.price, memberPrice: offer.member_price })
    navigate('/panier')
  }
  return (
    <section aria-labelledby="mieux-en-routine" className="flex flex-col gap-2 rounded-2xl border-2 border-gold bg-[#1a1710] p-4">
      <span className="text-[11px] font-bold tracking-[0.12em] text-gold uppercase">Mieux en routine</span>
      <h2 id="mieux-en-routine" className="text-base font-semibold">
        {productName} est dans la <Link to={`/produits/${offer.slug}`} className="underline underline-offset-4 hover:text-gold">{offer.name}</Link>
      </h2>
      <p className="text-sm text-[#c9c4b8]">
        {offer.contents.join(' · ')} — {formatPrice(offer.price)}{offer.saving > 0 && <> au lieu de {formatPrice(offer.separate_price)} séparément</>}
      </p>
      {offer.saving > 0 && <span className="self-start rounded-full bg-gold px-2.5 py-0.5 text-xs font-bold text-ink">{formatPrice(offer.saving)} d’économie</span>}
      <Button className="min-h-[52px]" onClick={take}>Prendre la gamme</Button>
    </section>
  )
}
