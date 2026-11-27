import { Link } from 'react-router-dom';
import { Seo } from '../components/seo/Seo';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background px-6 text-center font-body">
      <Seo
        title="Página no encontrada | Variedades DANII"
        description="La página que buscas no existe o fue movida."
        noindex
      />
      <p className="font-heading text-5xl font-bold text-brand-pink">404</p>
      <h1 className="font-heading text-xl font-semibold text-text-primary">
        Página no encontrada
      </h1>
      <p className="text-sm text-muted max-w-sm">
        La página que buscas no existe o cambió de dirección. Te invitamos a
        seguir explorando el catálogo.
      </p>
      <Link
        to="/catalogo"
        className="rounded-full bg-brand-pink px-6 py-3 font-heading text-sm font-semibold text-white hover:bg-brand-pink/90 transition-colors"
      >
        Ir al catálogo
      </Link>
    </div>
  );
}
