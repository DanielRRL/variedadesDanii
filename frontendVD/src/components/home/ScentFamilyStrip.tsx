import { Link } from 'react-router-dom';
import styles from './ScentFamilyStrip.module.css';

export interface ScentFamilyCount {
  name: string;
  count: number;
}

export function ScentFamilyStrip({ families }: { families: ScentFamilyCount[] }) {
  if (families.length === 0) return null;

  return (
    <section className={styles.section} aria-labelledby="families-title">
      <div className={styles.inner}>
        <div className={styles.header}>
          <div>
            <p className={styles.eyebrow}>Mapa olfativo</p>
            <h2 id="families-title" className={styles.title}>Elige por familia</h2>
          </div>
          <Link to="/catalogo?tipo=essence" className={styles.link}>Todas las esencias</Link>
        </div>
        <div className={styles.list}>
          {families.slice(0, 10).map((family) => (
            <Link
              key={family.name}
              to={`/catalogo?tipo=essence&familia=${encodeURIComponent(family.name)}`}
              className={styles.item}
            >
              <span className={styles.name}>{family.name}</span>
              <span className={styles.count}>{family.count}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
