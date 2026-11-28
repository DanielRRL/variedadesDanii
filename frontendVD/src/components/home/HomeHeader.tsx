import { Link } from 'react-router-dom';
import { Search, ShoppingBag, User } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import styles from './HomeHeader.module.css';

interface HomeHeaderProps {
  cartCount: number;
}

export function HomeHeader({ cartCount }: HomeHeaderProps) {
  const user = useAuthStore((s) => s.user);
  const initials = user?.name
    ? user.name.split(' ').slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')
    : '';

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link to="/" className={styles.brand} aria-label="Variedades DANII, inicio">
          <img src="/logo.svg" alt="" className={styles.logo} />
          <span>
            <span className={styles.brandName}>Variedades DANII</span>
            <span className={styles.brandHint}>Perfumería · Armenia, Quindío</span>
          </span>
        </Link>

        <nav className={styles.nav} aria-label="Navegación de tienda">
          <Link className={styles.navLink} to="/catalogo">Catálogo</Link>
          <Link className={styles.navLink} to="/catalogo?tipo=essence">Esencias</Link>
          <Link className={styles.navLink} to="/catalogo?tipo=lotion">Lociones</Link>
          <Link className={styles.navLink} to="/juegos">Juegos</Link>
        </nav>

        <div className={styles.actions}>
          <Link to="/catalogo" className={styles.iconBtn} aria-label="Buscar productos">
            <Search size={20} />
          </Link>
          <Link to="/carrito" className={styles.iconBtn} aria-label={`Carrito, ${cartCount} productos`}>
            <ShoppingBag size={20} />
            {cartCount > 0 && <span className={styles.cartBadge}>{cartCount > 9 ? '9+' : cartCount}</span>}
          </Link>
          <Link to={user ? '/perfil' : '/login'} className={styles.iconBtn} aria-label={user ? 'Mi perfil' : 'Iniciar sesión'}>
            {initials ? <span className={styles.brandHint}>{initials}</span> : <User size={20} />}
          </Link>
        </div>
      </div>
    </header>
  );
}
