import styles from './ScentProfile.module.css';

interface ScentProfileProps {
  topNotes?: string[];
  heartNotes?: string[];
  baseNotes?: string[];
  intensity?: number | null;
  durationHours?: number | null;
}

export function ScentProfile({ topNotes = [], heartNotes = [], baseNotes = [], intensity, durationHours }: ScentProfileProps) {
  const hasNotes = topNotes.length > 0 || heartNotes.length > 0 || baseNotes.length > 0;
  const hasMeters = typeof intensity === 'number' || typeof durationHours === 'number';
  if (!hasNotes && !hasMeters) return null;

  const tiers = [
    { label: 'Salida', notes: topNotes },
    { label: 'Corazón', notes: heartNotes },
    { label: 'Fondo', notes: baseNotes },
  ].filter((tier) => tier.notes.length > 0);

  return (
    <section className={styles.section} aria-labelledby="scent-profile-title">
      <h2 id="scent-profile-title" className={styles.title}>Perfil olfativo</h2>
      {tiers.length > 0 && (
        <div className={styles.tiers}>
          {tiers.map((tier) => (
            <div key={tier.label} className={styles.tier}>
              <span className={styles.tierLabel}>{tier.label}</span>
              <div className={styles.notes}>
                {tier.notes.map((note) => <span key={note} className={styles.note}>{note}</span>)}
              </div>
            </div>
          ))}
        </div>
      )}
      {hasMeters && (
        <div className={styles.meters}>
          {typeof intensity === 'number' && (
            <div>
              <div className={styles.meterLabel}><span>Intensidad</span><span className={styles.meterValue}>{intensity}/5</span></div>
              <div className={styles.meterTrack}><div className={styles.meterFill} style={{ width: `${Math.min(100, (intensity / 5) * 100)}%` }} /></div>
            </div>
          )}
          {typeof durationHours === 'number' && (
            <div>
              <div className={styles.meterLabel}><span>Duración</span><span className={styles.meterValue}>{durationHours} h</span></div>
              <div className={styles.meterTrack}><div className={styles.meterFill} style={{ width: `${Math.min(100, (durationHours / 12) * 100)}%` }} /></div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
