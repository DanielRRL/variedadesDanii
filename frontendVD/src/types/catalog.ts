export type CatalogKind = 'PRODUCT' | 'ESSENCE';

export interface CatalogEntry {
  id: string;
  kind: CatalogKind;
  name: string;
  productType: string;
  gender: string;
  price: number;
  stock: number;
  freeShipping: boolean;
  photoUrl?: string | null;
  brand?: string | null;
  family?: string | null;
  familyTags?: string[];
  createdAt?: string;
}
