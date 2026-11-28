/**
 * Entidad de dominio: Esencia.
 * Representa una esencia (perfume) del catalogo de Variedades Danni.
 * Cada esencia pertenece a una familia olfativa principal y puede tener
 * etiquetas adicionales de familias olfativas (#cítrica #amaderada).
 * También puede pertenecer a una casa/marca (House).
 * El stock de esencias se controla en mililitros mediante movimientos
 * de inventario (EssenceMovement), no con un campo directo.
 */

/** Propiedades necesarias para construir una Esencia. */
export interface EssenceProps {
  id?: string;              // UUID generado por la BD.
  name: string;             // Nombre de la esencia.
  description?: string;     // Descripcion opcional del aroma.
  olfactiveFamilyId: string;// FK a la familia olfativa principal.
  /** Objeto de relacion incluido cuando el repositorio hace include. */
  olfactiveFamily?: { id: string; name: string };
  inspirationBrand?: string;// Marca de inspiracion (ej: "Carolina Herrera").
  /** FK a la casa / marca. */
  houseId?: string;
  /** Objeto de relacion de la casa. */
  house?: { id: string; name: string; handle: string };
  /** URL de la foto de la esencia. */
  photoUrl?: string;
  /** Género al que va dirigida: MUJER, HOMBRE o UNISEX. */
  gender?: string;
  /** Si el envío es gratuito en Armenia al incluir esta esencia. */
  freeShipping?: boolean;
  topNotes?: string[];
  heartNotes?: string[];
  baseNotes?: string[];
  intensity?: number | null;
  durationHours?: number | null;
  /** Saldo actual de esencia en mililitros. */
  stockMl?: number;
  /** Etiquetas de familias olfativas adicionales (many-to-many). */
  olfactiveTags?: { id: string; name: string }[];
  active: boolean;          // Si esta disponible en el catalogo.
  createdAt?: Date;
  updatedAt?: Date;
}

export enum Gender {
  MUJER = "MUJER",
  HOMBRE = "HOMBRE",
  UNISEX = "UNISEX",
}

/**
 * Clase de dominio Essence.
 * Modelo simple sin logica de negocio adicional;
 * la logica de stock reside en InventoryService.
 */
export class Essence {
  public readonly id?: string;
  public name: string;
  public description?: string;
  public olfactiveFamilyId: string;
  public olfactiveFamily?: { id: string; name: string };
  public inspirationBrand?: string;
  public houseId?: string;
  public house?: { id: string; name: string; handle: string };
  public photoUrl?: string;
  public gender: string;
  public freeShipping: boolean;
  public topNotes: string[];
  public heartNotes: string[];
  public baseNotes: string[];
  public intensity?: number | null;
  public durationHours?: number | null;
  public stockMl: number;
  public olfactiveTags?: { id: string; name: string }[];
  public active: boolean;
  public readonly createdAt?: Date;
  public readonly updatedAt?: Date;

  /** Construye la entidad a partir de las propiedades recibidas. */
  constructor(props: EssenceProps) {
    this.id = props.id;
    this.name = props.name;
    this.description = props.description;
    this.olfactiveFamilyId = props.olfactiveFamilyId;
    this.olfactiveFamily = props.olfactiveFamily;
    this.inspirationBrand = props.inspirationBrand;
    this.houseId = props.houseId;
    this.house = props.house;
    this.photoUrl = props.photoUrl;
    this.gender = props.gender ?? Gender.UNISEX;
    this.freeShipping = props.freeShipping ?? false;
    this.topNotes = props.topNotes ?? [];
    this.heartNotes = props.heartNotes ?? [];
    this.baseNotes = props.baseNotes ?? [];
    this.intensity = props.intensity ?? null;
    this.durationHours = props.durationHours ?? null;
    this.stockMl = props.stockMl ?? 0;
    this.olfactiveTags = props.olfactiveTags;
    this.active = props.active;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }
}
