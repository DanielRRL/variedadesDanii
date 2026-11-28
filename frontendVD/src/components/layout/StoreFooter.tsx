import { Link } from 'react-router-dom';
import { Clock, MapPin, MessageCircle } from 'lucide-react';
import { BUSINESS, whatsappUrl } from '../../config/business';
import styles from './StoreFooter.module.css';

export function StoreFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.grid}>
          <div>
            <div className={styles.brand}>
              <img src="/logo.svg" alt="" className={styles.logo} />
              <div>
                <p className={styles.name}>{BUSINESS.name}</p>
                <p className={styles.tagline}>Perfumería en Armenia, Quindío.</p>
              </div>
            </div>
            <div className={styles.actions}>
              <a
                href={whatsappUrl('Hola, quiero información sobre Variedades DANII.')}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.whatsapp}
              >
                <MessageCircle size={14} /> {BUSINESS.phone}
              </a>
            </div>
          </div>

          <div>
            <p className={styles.title}>Visítanos</p>
            <p className={styles.text}><MapPin size={12} /> {BUSINESS.address}</p>
            <p className={styles.text}><Clock size={12} /> {BUSINESS.schedule.map((s) => `${s.days}: ${s.hours}`).join(' · ')}</p>
          </div>

          <div>
            <p className={styles.title}>Compra segura</p>
            <p className={styles.text}>Nequi y Bre-B para pedidos web.</p>
            <p className={styles.text}>Efectivo únicamente en el local.</p>
            <Link to="/politicas/terminos" className={styles.link}>Términos y condiciones</Link>
            <Link to="/politicas/privacidad" className={styles.link}>Política de privacidad</Link>
            <Link to="/politicas/envios" className={styles.link}>Envíos y entregas</Link>
          </div>
        </div>
        <div className={styles.meta}>
          <span>© {new Date().getFullYear()} {BUSINESS.name}</span>
          <span>Hecho en Armenia, Quindío</span>
        </div>
      </div>
    </footer>
  );
}
