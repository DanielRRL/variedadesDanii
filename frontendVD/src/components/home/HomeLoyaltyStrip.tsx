import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import styles from './HomeLoyaltyStrip.module.css';

interface HomeLoyaltyStripProps {
  isAuthenticated: boolean;
  currentGrams: number;
}

export function HomeLoyaltyStrip({ isAuthenticated, currentGrams }: HomeLoyaltyStripProps) {
  return (
    <section className={styles.section} aria-label="Programa de gramos">
      <div className={styles.inner}>
        <div className={styles.copy}>
          <span className={styles.icon}><Sparkles size={17} /></span>
          <div>
            <p className={styles.title}>
              {isAuthenticated ? `Tienes ${currentGrams}g para canjear` : 'Acumula gramos con cada compra'}
            </p>
            <p className={styles.text}>
              {isAuthenticated
                ? 'Completa tus 13g y canjea 1 oz de esencia.'
                : 'Cada compra suma gramos y fichas para jugar.'}
            </p>
          </div>
        </div>
        <Link to={isAuthenticated ? '/mis-gramos' : '/register'} className={styles.action}>
          {isAuthenticated ? 'Ver mis gramos' : 'Crear cuenta'} <ArrowRight size={13} />
        </Link>
      </div>
    </section>
  );
}
