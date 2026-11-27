import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MessageCircle, ShieldCheck, FileText } from 'lucide-react';
import { AppBar } from '../components/layout/AppBar';
import { BottomTabBar } from '../components/layout/BottomTabBar';
import { Seo } from '../components/seo/Seo';
import { BUSINESS, whatsappUrl } from '../config/business';

type PolicyKey = 'terminos' | 'privacidad' | 'envios' | 'cambios';

const CONTENT: Record<PolicyKey, { title: string; intro: string; sections: { title: string; body: string }[] }> = {
  terminos: {
    title: 'Términos y condiciones',
    intro:
      'Estas condiciones resumen cómo funcionan los pedidos y compras en Variedades DANII. Si tienes dudas, escríbenos antes de comprar.',
    sections: [
      {
        title: 'Productos y disponibilidad',
        body:
          'Las esencias se venden al granel en las onzas seleccionadas. La disponibilidad depende del inventario vigente; si un producto se agota después de tu pedido, te contactaremos para ajustarlo o cancelarlo.',
      },
      {
        title: 'Precios y pagos',
        body:
          'Los precios se expresan en pesos colombianos (COP). En la web aceptamos Nequi y Bre-B a la llave Nequi del negocio. El pedido queda pendiente hasta que validemos el comprobante de pago. El efectivo se recibe únicamente en el local.',
      },
      {
        title: 'Entregas y recogida',
        body:
          'Puedes recoger en el local o solicitar domicilio. El costo de domicilio se muestra antes de confirmar el pedido. Coordinamos la entrega por WhatsApp con los datos que registres.',
      },
      {
        title: 'Cambios y cancelaciones',
        body:
          'Si necesitas cancelar o modificar un pedido, contáctanos lo antes posible. Los productos de perfumería abiertos o usados no tienen cambio, salvo error nuestro o producto defectuoso.',
      },
      {
        title: 'Atención',
        body:
          'Para consultas, novedades o solicitudes relacionadas con tu compra, escríbenos por WhatsApp al número oficial del negocio.',
      },
    ],
  },
  privacidad: {
    title: 'Política de privacidad',
    intro:
      'Usamos tus datos para gestionar tu cuenta, procesar pedidos, entregar productos y atenderte. No vendemos tus datos personales.',
    sections: [
      {
        title: 'Datos que recopilamos',
        body:
          'Nombre, teléfono, correo electrónico, dirección de entrega cuando la proporcionas y el historial de pedidos, puntos y gramos asociado a tu cuenta.',
      },
      {
        title: 'Para qué los usamos',
        body:
          'Para crear y proteger tu cuenta, confirmar pagos, coordinar entregas, responder solicitudes, gestionar beneficios y enviarte comunicaciones relacionadas con tus compras.',
      },
      {
        title: 'Conservación y seguridad',
        body:
          'Conservamos la información necesaria para operar el negocio y cumplir obligaciones aplicables. Aplicamos medidas técnicas y organizativas razonables para protegerla.',
      },
      {
        title: 'Tus derechos',
        body:
          'Puedes solicitar acceso, actualización, corrección o eliminación de tus datos, así como revocar autorizaciones, escribiendo al canal de atención oficial. También puedes solicitar la eliminación de tu cuenta.',
      },
      {
        title: 'Contacto',
        body:
          'El responsable del tratamiento es Variedades DANII. Para cualquier solicitud de privacidad, usa el WhatsApp oficial o el correo de contacto del negocio.',
      },
    ],
  },

  envios: {
    title: 'Envíos y entregas',
    intro:
      'Entregamos en Armenia y coordinas todo por WhatsApp. También puedes recoger tu pedido en el local sin costo.',
    sections: [
      {
        title: 'Domicilio en Armenia',
        body:
          'El domicilio tiene un costo de $5.000 COP y se muestra antes de confirmar el pedido. Coordinamos la entrega por WhatsApp una vez validemos el pago.',
      },
      {
        title: 'Recogida en tienda',
        body:
          `Puedes recoger en ${BUSINESS.address}. El horario es lunes a sábado de 9:00 a.m. a 7:00 p.m. y domingo de 10:00 a.m. a 2:00 p.m.`,
      },
      {
        title: 'Tiempos',
        body:
          'Preparamos el pedido después de confirmar el pago. Los tiempos pueden variar según disponibilidad y volumen de pedidos; te informamos por WhatsApp si hay alguna novedad.',
      },
    ],
  },
  cambios: {
    title: 'Cambios y devoluciones',
    intro:
      'Queremos que recibas tu pedido en buen estado. Si hay un error o un producto defectuoso, contáctanos para resolverlo.',
    sections: [
      {
        title: 'Reportar un problema',
        body:
          'Escríbenos por WhatsApp con tu número de pedido y una foto del producto. Revisaremos el caso y te indicaremos cómo proceder.',
      },
      {
        title: 'Productos de perfumería',
        body:
          'Por higiene, las esencias y productos abiertos o usados no tienen cambio, salvo defecto de fábrica o error en el pedido. Los productos sin abrir pueden evaluarse dentro de las primeras 48 horas.',
      },
      {
        title: 'Cancelaciones',
        body:
          'Puedes cancelar antes de que el pedido sea preparado. Si ya fue pagado, aplican las verificaciones del caso y el reembolso se coordina por el mismo medio de pago.',
      },
    ],
  },
};

export default function PoliciesPage() {
  const { policy } = useParams<{ policy: string }>();
  const key: PolicyKey =
    policy === 'privacidad' || policy === 'envios' || policy === 'cambios'
      ? policy
      : 'terminos';
  const content = CONTENT[key];

  return (
    <div className="min-h-screen bg-background font-body">
      <Seo
        title={`${content.title} | ${BUSINESS.name}`}
        description={content.intro}
      />
      <AppBar title={content.title} showBack variant="catalog" />

      <main className="mx-auto w-full max-w-3xl px-5 pb-28 pt-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-brand-pink"
        >
          <ArrowLeft size={14} /> Volver al inicio
        </Link>

        <div className="mt-5 rounded-3xl border border-border bg-surface p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-pink/10 text-brand-pink">
              {key === 'privacidad' ? <ShieldCheck size={20} /> : <FileText size={20} />}
            </span>
            <div>
              <h1 className="font-heading text-2xl font-bold text-text-primary">{content.title}</h1>
              <p className="text-xs text-muted">Actualizado en {new Date().getFullYear()}</p>
            </div>
          </div>
          <p className="text-sm leading-relaxed text-muted">{content.intro}</p>

          <div className="mt-6 space-y-5">
            {content.sections.map((section) => (
              <section key={section.title}>
                <h2 className="font-heading text-base font-semibold text-text-primary">{section.title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted">{section.body}</p>
              </section>
            ))}
          </div>

          <div className="mt-7 rounded-2xl bg-brand-pink/5 p-4">
            <p className="text-xs font-semibold text-text-primary">¿Necesitas ayuda?</p>
            <p className="mt-1 text-xs text-muted">
              {BUSINESS.address}. Horario: lunes a sábado 9:00 a.m. a 7:00 p.m. y domingo 10:00 a.m. a 2:00 p.m.
            </p>
            <a
              href={whatsappUrl('Hola, tengo una consulta sobre los términos y la privacidad.')}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-2 rounded-full bg-brand-pink px-4 py-2 text-xs font-semibold text-white"
            >
              <MessageCircle size={14} /> Escribir por WhatsApp
            </a>
          </div>
        </div>
      </main>

      <BottomTabBar />
    </div>
  );
}
