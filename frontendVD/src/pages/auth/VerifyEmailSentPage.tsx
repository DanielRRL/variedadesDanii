import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Mail, Check, Loader2 } from 'lucide-react';
import { useToastStore } from '../../stores/toastStore';
import { resendVerification } from '../../services/api';
import AuthLayout from '../../components/auth/AuthLayout';
import '../../css/VerifyEmailSentPage.css';

interface VerifyEmailState {
  email?: string;
}

export default function VerifyEmailSentPage() {
  const location = useLocation();
  const addToast = useToastStore((s) => s.addToast);
  const state = (location.state ?? {}) as VerifyEmailState;
  const email =
    state.email ?? sessionStorage.getItem('danii_pending_email') ?? '';

  const [resendCooldown, setResendCooldown] = useState(45);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (email) sessionStorage.setItem('danii_pending_email', email);
  }, [email]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = setInterval(
      () => setResendCooldown((s) => Math.max(0, s - 1)),
      1000,
    );
    return () => clearInterval(id);
  }, [resendCooldown]);

  async function handleResend() {
    if (!email) {
      addToast('No encontramos tu correo. Vuelve a registrarte.', 'error');
      return;
    }
    setResending(true);
    try {
      await resendVerification(email);
      addToast('Correo reenviado. Revisa tu bandeja y spam.', 'success');
      setResendCooldown(45);
    } catch {
      addToast('No se pudo reenviar el correo. Intenta más tarde.', 'error');
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthLayout
      headline="Casi listo, solo falta verificar tu correo"
      description="Te enviamos un enlace de verificación. Ábrelo desde tu correo para activar la cuenta."
      seoTitle="Verifica tu correo | Variedades DANII"
      features={[
        {
          icon: <Mail size={18} />,
          title: 'Enviado a:',
          description: email || 'tu correo electrónico',
        },
        {
          icon: <span className="text-xs font-mono">⏱</span>,
          title: 'El enlace vence en 24 horas',
          description: 'Revisa también la carpeta de spam',
        },
      ]}
    >
      <h1 className="heading-title">Revisa tu correo</h1>
      <p className="heading-subtitle">
        Haz clic en el enlace que enviamos a{' '}
        <strong>{email || 'tu correo'}</strong> para activar tu cuenta.
      </p>

      <div className="alert-warning">
        <p className="alert-warning-text">
          Si no lo ves, revisa <strong>Spam</strong> o promociones. El enlace es
          de un solo uso y vence en 24 horas.
        </p>
      </div>

      <div className="resend-container">
        <p className="resend-text">¿No recibiste el correo?</p>
        {resendCooldown > 0 ? (
          <p className="resend-line">
            <span className="resend-highlight">Reenviar correo</span>
            <span className="resend-muted">
              {' '}
              — disponible en {resendCooldown} segundos
            </span>
          </p>
        ) : (
          <button
            onClick={handleResend}
            disabled={resending || !email}
            className="resend-button"
          >
            {resending ? (
              <>
                <Loader2 size={14} className="spin" /> Reenviando...
              </>
            ) : (
              'Reenviar correo de verificación'
            )}
          </button>
        )}
      </div>

      <p className="auth-footer">
        ¿Ya verificaste?{' '}
        <Link to="/login" className="auth-link">
          Inicia sesión
        </Link>
      </p>
      <p className="auth-footer">
        <Check size={12} /> También puedes volver al{' '}
        <Link to="/" className="auth-link">
          inicio
        </Link>
      </p>
    </AuthLayout>
  );
}
