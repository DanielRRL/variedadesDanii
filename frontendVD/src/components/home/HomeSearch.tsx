import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import styles from './HomeSearch.module.css';

const CHIPS = [
  { label: 'Mujer', to: '/catalogo?genero=mujer' },
  { label: 'Hombre', to: '/catalogo?genero=hombre' },
  { label: 'Unisex', to: '/catalogo?genero=unisex' },
  { label: 'Floral', to: '/catalogo?tipo=essence&familia=Floral' },
  { label: 'Amaderada', to: '/catalogo?tipo=essence&familia=Amaderada' },
  { label: 'Dulce', to: '/catalogo?tipo=essence&familia=Dulce' },
  { label: 'Cítrica', to: '/catalogo?tipo=essence&familia=Cítrica' },
];

export function HomeSearch() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/catalogo?q=${encodeURIComponent(trimmed)}` : '/catalogo');
  };

  return (
    <section className={styles.section} aria-labelledby="home-search-title">
      <div className={styles.inner}>
        <div className={styles.heading}>
          <h2 id="home-search-title" className={styles.title}>Encuentra tu aroma</h2>
          <p className={styles.hint}>
            Busca por nombre, marca, género o familia olfativa. Si no sabes cuál elegir, escríbenos.
          </p>
        </div>

        <form className={styles.form} onSubmit={onSubmit} role="search">
          <Search size={18} aria-hidden="true" />
          <input
            className={styles.input}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Ej. floral, amaderada, Expressions..."
            aria-label="Buscar productos"
          />
          <button className={styles.submit} type="submit">
            <span className={styles.submitText}>Buscar</span>
            <ArrowRight size={14} />
          </button>
        </form>

        <div className={styles.chips} aria-label="Filtros rápidos">
          <Link to="/catalogo" className={`${styles.chip} ${styles.chipPrimary}`}>Ver todo</Link>
          {CHIPS.map((chip) => (
            <Link key={chip.label} to={chip.to} className={styles.chip}>{chip.label}</Link>
          ))}
        </div>
      </div>
    </section>
  );
}
