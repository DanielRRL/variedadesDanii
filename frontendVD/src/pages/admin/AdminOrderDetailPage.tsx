import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Download, MessageCircle } from 'lucide-react';
import { getInvoicePdf, getOrderById, getOrderHistory, updateOrderStatus } from '../../services/api';
import { formatCOP } from '../../utils/format';
import { AdminQueryError } from '../../components/admin/AdminQueryError';
import AdminStatusBadge from '../../components/admin/AdminStatusBadge';
import AdminConfirmDialog from '../../components/admin/AdminConfirmDialog';
import { useToastStore } from '../../stores/toastStore';
import { STATUS_LABELS, VALID_TRANSITIONS, TRANSITION_LABELS } from './adminShared';
import type { AdminOrder, OrderStatusHistory } from '../../types';
import styles from './AdminOrderDetailPage.module.css';

const PAYMENT_LABELS: Record<string, string> = {
  NEQUI: 'Nequi',
  BREB: 'Bre-B',
  CASH: 'Efectivo',
};

function formatDate(value: string) {
  return new Date(value).toLocaleString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AdminOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const addToast = useToastStore((state) => state.addToast);
  const [confirmStatus, setConfirmStatus] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const orderQuery = useQuery({
    queryKey: ['admin-order', id],
    queryFn: () => getOrderById(id!),
    enabled: Boolean(id),
  });
  const historyQuery = useQuery({
    queryKey: ['admin-order-history', id],
    queryFn: () => getOrderHistory(id!),
    enabled: Boolean(id),
  });

  const transition = useMutation({
    mutationFn: (status: string) => updateOrderStatus(id!, status),
    onSuccess: () => {
      addToast('Estado actualizado.', 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-order', id] });
      queryClient.invalidateQueries({ queryKey: ['admin-order-history', id] });
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      setConfirmStatus(null);
    },
    onError: () => addToast('No se pudo actualizar el estado.', 'error'),
  });

  if (orderQuery.isError || historyQuery.isError) return <AdminQueryError />;
  if (orderQuery.isLoading || !orderQuery.data) return <div className={styles.empty}>Cargando pedido…</div>;

  const order = (orderQuery.data?.data?.order ?? orderQuery.data?.data) as AdminOrder;
  const historyBody = historyQuery.data?.data;
  const history = (Array.isArray(historyBody) ? historyBody : (historyBody?.history ?? historyBody?.data ?? [])) as OrderStatusHistory[];
  const clientName = order.user?.name ?? order.walkInClient ?? 'Invitado';
  const clientEmail = order.user?.email ?? order.walkInClientEmail ?? '—';
  const clientPhone = order.user?.phone ?? order.walkInClientPhone ?? '—';
  const nextStatuses = VALID_TRANSITIONS[order.status] ?? [];

  const handleInvoice = async () => {
    if (!order.invoiceNumber) return;
    setDownloading(true);
    try {
      const res = await getInvoicePdf(order.id);
      const url = URL.createObjectURL(res.data as Blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `factura-${order.invoiceNumber}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      addToast('No se pudo descargar la factura.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className={styles.page}>
      <Link to="/admin/pedidos" className={styles.back}><ArrowLeft size={14} /> Volver a pedidos</Link>
      <div className={styles.card}>
        <div className={styles.header}>
          <div>
            <div className={styles.orderNumber}>{order.orderNumber}</div>
            <p className={styles.meta}>{formatDate(order.createdAt)} · {order.items.length} artículos</p>
          </div>
          <AdminStatusBadge label={STATUS_LABELS[order.status] ?? order.status} color={order.status === 'CANCELLED' ? 'danger' : order.status === 'DELIVERED' ? 'success' : 'info'} />
        </div>
        <div className={styles.actions}>
          {nextStatuses.map((status) => (
            <button
              key={status}
              type="button"
              className={`${styles.action} ${status === 'PAID' || status === 'READY' ? styles.actionPrimary : ''}`}
              onClick={() => status === 'CANCELLED' ? setConfirmStatus(status) : transition.mutate(status)}
              disabled={transition.isPending}
            >
              {TRANSITION_LABELS[status] ?? STATUS_LABELS[status] ?? status}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.grid} style={{ marginTop: '1rem' }}>
        <div>
          <div className={styles.card}>
            <h2 className={styles.cardTitle}>Artículos</h2>
            <div className={styles.items}>
              {order.items.map((item) => (
                <div key={item.id} className={styles.item}>
                  <div>
                    <p className={styles.itemName}>{item.itemName || item.product?.name || 'Producto'}</p>
                    <p className={styles.itemMeta}>{item.quantity} × {formatCOP(item.unitPrice)}{item.oz ? ` · ${item.oz} oz` : ''}</p>
                  </div>
                  <span className={styles.itemPrice}>{formatCOP(item.subtotal)}</span>
                </div>
              ))}
            </div>
            <div style={{ marginTop: '1rem' }}>
              <div className={styles.infoRow}><span className={styles.infoLabel}>Subtotal</span><span>{formatCOP(order.subtotal)}</span></div>
              {order.discount > 0 && <div className={styles.infoRow}><span className={styles.infoLabel}>Descuento</span><span>-{formatCOP(order.discount)}</span></div>}
              {(order.deliveryFee ?? 0) > 0 && <div className={styles.infoRow}><span className={styles.infoLabel}>Domicilio</span><span>+{formatCOP(order.deliveryFee ?? 0)}</span></div>}
              <div className={`${styles.infoRow} ${styles.totalRow}`}><span>Total</span><span>{formatCOP(order.total)}</span></div>
            </div>
          </div>

          <div className={styles.card}>
            <h2 className={styles.cardTitle}>Historial de estados</h2>
            {history.length === 0 ? <p className={styles.empty}>Sin transiciones registradas.</p> : (
              <div className={styles.timeline}>
                {history.map((entry) => (
                  <div key={entry.id} className={styles.historyItem}>
                    <p className={styles.historyLabel}>{STATUS_LABELS[entry.toStatus] ?? entry.toStatus}</p>
                    <p className={styles.historyDate}>{formatDate(entry.createdAt)}{entry.notes ? ` · ${entry.notes}` : ''}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <div className={styles.card}>
            <h2 className={styles.cardTitle}>Cliente</h2>
            <div className={styles.infoRow}><span className={styles.infoLabel}>Nombre</span><span>{clientName}</span></div>
            <div className={styles.infoRow}><span className={styles.infoLabel}>Correo</span><span>{clientEmail}</span></div>
            <div className={styles.infoRow}><span className={styles.infoLabel}>Teléfono</span><span>{clientPhone}</span></div>
            {clientPhone !== '—' && (
              <a href={`https://wa.me/${clientPhone.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer" className={styles.action} style={{ display: 'inline-flex', marginTop: '.7rem', textDecoration: 'none' }}>
                <MessageCircle size={13} /> WhatsApp
              </a>
            )}
          </div>

          <div className={styles.card}>
            <h2 className={styles.cardTitle}>Entrega y pago</h2>
            <div className={styles.infoRow}><span className={styles.infoLabel}>Entrega</span><span>{order.deliveryType === 'DELIVERY' ? 'Domicilio' : 'Recoger en tienda'}</span></div>
            {order.deliveryAddress && <div className={styles.infoRow}><span className={styles.infoLabel}>Dirección</span><span>{order.deliveryAddress}</span></div>}
            <div className={styles.infoRow}><span className={styles.infoLabel}>Pago</span><span>{PAYMENT_LABELS[order.payment?.method ?? order.paymentMethod] ?? order.payment?.method ?? order.paymentMethod}</span></div>
            <div className={styles.infoRow}><span className={styles.infoLabel}>Estado pago</span><span>{order.payment?.status ?? '—'}</span></div>
          </div>

          <div className={styles.card}>
            <h2 className={styles.cardTitle}>Factura</h2>
            {order.invoiceNumber ? (
              <div className={styles.invoice}>
                <span className={styles.orderNumber} style={{ fontSize: '.8rem' }}>{order.invoiceNumber}</span>
                <button type="button" className={styles.invoiceButton} onClick={handleInvoice} disabled={downloading}>
                  <Download size={13} /> {downloading ? 'Generando…' : 'PDF'}
                </button>
              </div>
            ) : <p className={styles.empty}>Se emite al confirmar el pago.</p>}
          </div>
        </div>
      </div>

      <AdminConfirmDialog
        open={Boolean(confirmStatus)}
        onClose={() => setConfirmStatus(null)}
        onConfirm={() => { if (confirmStatus) transition.mutate(confirmStatus); }}
        title="Cancelar pedido"
        message="¿Confirmas cancelar este pedido? Esta acción no se puede deshacer."
        confirmLabel="Cancelar pedido"
        variant="danger"
        loading={transition.isPending}
      />
    </div>
  );
}
