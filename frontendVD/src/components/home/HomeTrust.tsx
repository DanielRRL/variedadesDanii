import { MapPin, MessageCircle, ShieldCheck, WalletCards } from 'lucide-react';
import styles from './HomeTrust.module.css';

const ITEMS = [
  {
    Icon: MessageCircle,
    title: 'Asesoría real',
    text: 'Te ayudamos a elegir por WhatsApp, sin compromiso.',
  },
  {
    Icon: MapPin,
    title: 'Cerca de ti',
    text: 'Recoge en tienda o recibe en Armenia.',
  },
  {
    Icon: ShieldCheck,
    title: 'Compra con confianza',
    text: 'Laboratorios nacionales y marcas originales por encargo.',
  },
  {
    Icon: WalletCards,
    title: 'Pago fácil',
    text: 'Nequi, Bre-B o efectivo en el local.',
  },
];

export function HomeTrust() {
  return (
    <section className={styles.section} aria-label="Motivos para comprar en Variedades DANII">
      <div className={styles.inner}>
        {ITEMS.map(({ Icon, title, text }) => (
          <div key={title} className={styles.item}>
            <span className={styles.icon}><Icon size={17} /></span>
            <p className={styles.title}>{title}</p>
            <p className={styles.text}>{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
