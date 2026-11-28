import { ArrowRight, MessageCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { HomeCatalogItem } from '../../types';
import { getImageSrc } from '../../utils/imageUtils';
import { whatsappUrl } from '../../config/business';
import styles from './HomeHero.module.css';

interface HomeHeroProps {
  items: HomeCatalogItem[];
}

export function HomeHero({ items }: HomeHeroProps) {
  const visuals = items.slice(0, 3);

  return (
    <section className={styles.hero} aria-labelledby="home-hero-title">
      <div className={styles.inner}>
        <div className={styles.copy}>
          <p className={styles.eyebrow}>Perfumería en Armenia</p>
          <h1 id="home-hero-title" className={styles.title}>
            Encuentra tu <em>aroma</em> ideal.
          </h1>
          <p className={styles.copyText}>
            Lociones de laboratorios nacionales colombianos, esencias preparadas
            en onzas e inspiraciones seleccionadas. Marcas originales por encargo
            en tienda.
          </p>
          <div className={styles.actions}>
            <Link to="/catalogo" className={styles.primary}>
              Ver catálogo <ArrowRight size={16} />
            </Link>
            <a
              className={styles.secondary}
              href={whatsappUrl('Hola, quiero asesoría para elegir mi aroma.')}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={16} /> Consultar por WhatsApp
            </a>
          </div>
          <div className={styles.trustLine}>
            <span>Elige en Armenia</span>
            <span className={styles.trustDot} />
            <span>Recoge en tienda</span>
            <span className={styles.trustDot} />
            <span>Paga con Nequi o Bre-B</span>
          </div>
        </div>

        <div className={styles.media} aria-label="Selección de lociones y esencias">
          {visuals.map((item, index) => (
            <div key={`${item.kind}-${item.id}`} className={styles.photo}>
              {item.photoUrl ? (
                <img src={getImageSrc(item.photoUrl)} alt={item.name} loading={index === 0 ? 'eager' : 'lazy'} />
              ) : null}
              <span className={styles.caption}>
                <span className={styles.captionLabel}>
                  {item.freeShipping ? 'Envío gratis Armenia' : item.kind === 'ESSENCE' ? 'Esencia en onzas' : 'Selección DANII'}
                </span>
                <span className={styles.captionName}>{item.name}</span>
              </span>
            </div>
          ))}
          <div className={styles.stamp} aria-hidden="true">
            <strong>DANII</strong>
            <span>Aromas con<br />carácter</span>
          </div>
        </div>
      </div>
    </section>
  );
}
