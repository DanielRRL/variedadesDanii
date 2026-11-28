import { MessageCircle } from 'lucide-react';
import { whatsappUrl } from '../../config/business';
import styles from './FloatingWhatsApp.module.css';

export function FloatingWhatsApp() {
  return (
    <a
      className={styles.button}
      href={whatsappUrl('Hola, quiero asesoría para elegir mi aroma.')}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Consultar por WhatsApp"
    >
      <MessageCircle size={23} />
    </a>
  );
}
