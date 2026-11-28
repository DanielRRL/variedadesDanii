import { MapPin, MessageCircle, Store, WalletCards } from 'lucide-react';
import { BUSINESS, whatsappUrl } from '../../config/business';
import styles from './HomeTrustBar.module.css';

export function HomeTrustBar() {
  return (
    <div className={styles.bar}>
      <div className={styles.inner}>
        <span className={styles.item}>
          <MapPin size={13} /> Domicilio en Armenia
        </span>
        <span className={styles.separator}>·</span>
        <span className={styles.item}>
          <Store size={13} /> Recoge en tienda
        </span>
        <span className={styles.separator}>·</span>
        <span className={styles.item}>
          <WalletCards size={13} /> Nequi / Bre-B
        </span>
        <span className={styles.separator}>·</span>
        <a
          className={`${styles.item} ${styles.link}`}
          href={whatsappUrl('Hola, quiero asesoría para elegir mi aroma.')}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircle size={13} /> Asesoría por WhatsApp
        </a>
        <span className={styles.separator}>·</span>
        <span className={styles.item}>{BUSINESS.address.split(',')[0]}</span>
      </div>
    </div>
  );
}
