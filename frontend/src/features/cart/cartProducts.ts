/**
 * Les FICHES actuelles des produits du panier, demandées au serveur.
 *
 * Le panier (localStorage) ne garde que le strict nécessaire : id, nom, prix affiché. Tout ce qui peut changer
 * côté boutique (promotion, prix membre, PHOTO) vient de la fiche du jour, jamais d'une copie gardée dans le
 * navigateur : une photo remplacée dans l'ERP apparaît aussi dans les paniers déjà remplis.
 * Même clé de cache que la page produit : une fiche déjà vue n'est pas redemandée, et le prix membre
 * et la photo partagent la même requête.
 */
import { useQueries } from '@tanstack/react-query'
import { fetchProduct } from '@/features/catalog/api'
import { catalogKeys } from '@/features/catalog/hooks'
import type { ProductDetail } from '@/types/api'
import { useCart } from './store'

export function useCartProducts(): Map<number, ProductDetail | undefined> {
  const items = useCart((s) => s.items)
  const results = useQueries({
    queries: items.map((i) => ({ queryKey: catalogKeys.product(i.slug), queryFn: () => fetchProduct(i.slug), staleTime: 30_000 })),
  })
  return new Map(items.map((item, k) => [item.productId, results[k]?.data]))
}
