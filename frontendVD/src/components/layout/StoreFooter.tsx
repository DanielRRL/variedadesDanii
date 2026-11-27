import { Link } from 'react-router-dom';
import { Clock, MapPin, MessageCircle, ShieldCheck } from 'lucide-react';
import { BUSINESS, whatsappUrl } from '../../config/business';

export function StoreFooter() {
  return (
    <footer className="mx-auto w-full max-w-5xl px-5 pb-28 pt-8">
      <div className="rounded-3xl border border-border bg-surface p-5 shadow-sm">
        <p className="font-heading text-base font-bold text-text-primary">{BUSINESS.name}</p>
        <p className="mt-1 text-xs text-muted">Perfumería al granel en Armenia, Quindío.</p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="flex items-start gap-2 text-xs text-muted">
            <MapPin size={15} className="mt-0.5 flex-none text-brand-pink" />
            <span>{BUSINESS.address}</span>
          </div>
          <div className="flex items-start gap-2 text-xs text-muted">
            <Clock size={15} className="mt-0.5 flex-none text-brand-pink" />
            <span>
              {BUSINESS.schedule.map((s) => `${s.days}: ${s.hours}`).join(' · ')}
            </span>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <a
            href={whatsappUrl('Hola, quiero información sobre Variedades DANII.')}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-brand-pink px-4 py-2 text-xs font-semibold text-white"
          >
            <MessageCircle size={14} /> WhatsApp {BUSINESS.phone}
          </a>
          <Link
            to="/politicas/terminos"
            className="text-xs font-semibold text-muted hover:text-brand-pink"
          >
            Términos
          </Link>
          <Link
            to="/politicas/privacidad"
            className="text-xs font-semibold text-muted hover:text-brand-pink"
          >
            Privacidad
          </Link>
        </div>

        <p className="mt-5 flex items-center gap-1.5 border-t border-border pt-4 text-[11px] text-muted">
          <ShieldCheck size={13} className="text-brand-pink" />
          Pagos web con Nequi o Bre-B. Efectivo únicamente en el local.
        </p>
      </div>
    </footer>
  );
}
