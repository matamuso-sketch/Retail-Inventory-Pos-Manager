import { Product, ProductSupplierLink } from '../types/retail';

export const MAX_SUPPLIERS_PER_PRODUCT = 5;

export function normalizeSupplierLinks(
  links: ProductSupplierLink[] | undefined | null,
  fallbackSupplierId?: string
): ProductSupplierLink[] {
  const seen = new Set<string>();
  const cleaned: ProductSupplierLink[] = [];

  if (Array.isArray(links) && links.length > 0) {
    for (const raw of links) {
      const sid = (raw?.supplierId || '').trim();
      if (!sid || seen.has(sid)) continue;
      seen.add(sid);
      const parsedCost =
        raw.costPrice !== undefined && Number.isFinite(Number(raw.costPrice)) && Number(raw.costPrice) >= 0
          ? Math.round(Number(raw.costPrice) * 100) / 100
          : undefined;
      const code = typeof raw.supplierProductCode === 'string' ? raw.supplierProductCode.trim() : '';
      cleaned.push({
        supplierId: sid,
        isPrimary: Boolean(raw.isPrimary),
        ...(parsedCost !== undefined ? { costPrice: parsedCost } : {}),
        ...(code ? { supplierProductCode: code } : {}),
      });
      if (cleaned.length >= MAX_SUPPLIERS_PER_PRODUCT) break;
    }
  }

  if (cleaned.length === 0 && fallbackSupplierId && fallbackSupplierId.trim()) {
    cleaned.push({
      supplierId: fallbackSupplierId.trim(),
      isPrimary: true,
    });
  }

  if (cleaned.length > 0) {
    const primaryIdx = cleaned.findIndex((l) => l.isPrimary);
    const resolvedIdx = primaryIdx >= 0 ? primaryIdx : 0;
    return cleaned.map((l, idx) => ({
      ...l,
      isPrimary: idx === resolvedIdx,
    }));
  }

  return [];
}

export function getProductSupplierLinks(
  product: Pick<Product, 'supplierId' | 'supplierLinks'> | undefined | null
): ProductSupplierLink[] {
  if (!product) return [];
  return normalizeSupplierLinks(product.supplierLinks, product.supplierId);
}

export function getPrimarySupplierId(links: ProductSupplierLink[]): string {
  if (links.length === 0) return '';
  const primary = links.find((l) => l.isPrimary) || links[0];
  return primary?.supplierId || '';
}

export function isProductLinkedToSupplier(
  product: Pick<Product, 'supplierId' | 'supplierLinks'> | undefined | null,
  supplierId: string
): boolean {
  const sid = (supplierId || '').trim();
  if (!product || !sid) return false;
  return getProductSupplierLinks(product).some((l) => l.supplierId === sid);
}

export function getSupplierLinkForProduct(
  product: Pick<Product, 'supplierId' | 'supplierLinks'> | undefined | null,
  supplierId: string
): ProductSupplierLink | undefined {
  const sid = (supplierId || '').trim();
  if (!product || !sid) return undefined;
  return getProductSupplierLinks(product).find((l) => l.supplierId === sid);
}

export function getLinkedProductsForSupplier(
  products: Product[],
  supplierId: string
): Product[] {
  const sid = (supplierId || '').trim();
  if (!sid) return [];
  return products.filter((p) => isProductLinkedToSupplier(p, sid));
}

export function setPrimaryInSupplierLinks(
  links: ProductSupplierLink[],
  supplierId: string
): ProductSupplierLink[] {
  const normalized = normalizeSupplierLinks(links);
  if (!normalized.some((l) => l.supplierId === supplierId)) return normalized;
  return normalized.map((l) => ({
    ...l,
    isPrimary: l.supplierId === supplierId,
  }));
}

export function removeSupplierFromLinks(
  links: ProductSupplierLink[],
  supplierIdToRemove: string
): ProductSupplierLink[] {
  const filtered = normalizeSupplierLinks(links).filter(
    (l) => l.supplierId !== supplierIdToRemove
  );
  return normalizeSupplierLinks(filtered);
}

export function addSupplierToLinks(
  links: ProductSupplierLink[],
  newLink: ProductSupplierLink
): { ok: boolean; links: ProductSupplierLink[]; reason?: 'DUPLICATE' | 'MAX_REACHED' } {
  const normalized = normalizeSupplierLinks(links);
  const sid = (newLink.supplierId || '').trim();
  if (!sid) return { ok: false, links: normalized };
  if (normalized.some((l) => l.supplierId === sid)) {
    return { ok: false, links: normalized, reason: 'DUPLICATE' };
  }
  if (normalized.length >= MAX_SUPPLIERS_PER_PRODUCT) {
    return { ok: false, links: normalized, reason: 'MAX_REACHED' };
  }
  const next = normalizeSupplierLinks([
    ...normalized,
    {
      ...newLink,
      supplierId: sid,
      isPrimary: normalized.length === 0 ? true : Boolean(newLink.isPrimary),
    },
  ]);
  return { ok: true, links: next };
}

export function migrateProductSuppliers(product: Product): Product {
  const normalized = normalizeSupplierLinks(product.supplierLinks, product.supplierId);
  const primaryId = getPrimarySupplierId(normalized);
  return {
    ...product,
    supplierId: primaryId,
    supplierLinks: normalized,
  };
}
