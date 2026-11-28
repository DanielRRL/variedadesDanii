import { Link } from 'react-router-dom';
import { getImageSrc } from '../../utils/imageUtils';
import styles from './HomeCollections.module.css';

export interface HomeCollectionCard {
  eyebrow: string;
  title: string;
  count: number;
  href: string;
  photoUrl?: string | null;
}

export function HomeCollections({ cards }: { cards: HomeCollectionCard[] }) {
  return (
    <section className={styles.section} aria-labelledby="collections-title">
      <div className={styles.inner}>
        <div className={styles.heading}>
          <div>
            <p className={styles.label}>Explora</p>
            <h2 id="collections-title" className={styles.title}>Compra por categoría</h2>
          </div>
          <Link to="/catalogo" className={styles.link}>Todo el catálogo</Link>
        </div>
        <div className={styles.grid}>
          {cards.map((card) => (
            <Link key={card.title} to={card.href} className={styles.card}>
              {card.photoUrl && <img src={getImageSrc(card.photoUrl)} alt="" loading="lazy" />}
              <span className={styles.overlay} />
              <span className={styles.content}>
                <span className={styles.eyebrow}>{card.eyebrow}</span>
                <span className={styles.cardTitle}>{card.title}</span>
                <span className={styles.count}>{card.count} {card.count === 1 ? 'producto' : 'productos'}</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
