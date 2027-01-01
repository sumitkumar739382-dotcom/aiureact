import { ChevronRight, Copy, Phone, ShieldAlert } from 'lucide-react';
import { BHU_EMERGENCY_GROUPS } from '../data/staticContent';
import { safeTelHref } from '../utils/helpers';

const PRIMARY_EMERGENCY_TILES = [
  { label: 'Police', number: '112', tel: 'tel:112', aria: 'Call Police Emergency 112' },
  { label: 'Ambulance', number: '108', tel: 'tel:108', aria: 'Call Ambulance Emergency 108' },
  {
    label: 'BHU Ambulance',
    number: '0542 2369 088',
    tel: 'tel:05422369088',
    aria: 'Call BHU Ambulance 0542 2369 088',
  },
] as const;

export interface EmergencyNumbersSectionProps {
  headingId: string;
  onCopyPhone: (num: string) => void | Promise<void>;
  className?: string;
  actionLink?: React.ReactNode;
}

export function EmergencyNumbersSection({
  headingId,
  onCopyPhone,
  className = '',
  actionLink,
}: EmergencyNumbersSectionProps) {
  return (
    <section
      className={`fest-card fest-card-alert fest-card-pad stack-sm emergency-section${className ? ` ${className}` : ''}`}
      aria-labelledby={headingId}
    >
      <div className="row-between-wrap">
        <div className="row-center">
          <span className="alert-icon-circle">
            <ShieldAlert size={19} aria-hidden="true" />
          </span>
          <h2 id={headingId} className="m-0 font-display text-lg">
            BHU Emergency Numbers
          </h2>
        </div>
        {actionLink || null}
      </div>

      <div className="emergency-tile-row" role="group" aria-label="Quick emergency call numbers">
        {PRIMARY_EMERGENCY_TILES.map((item) => (
          <a
            key={item.number}
            href={item.tel}
            className="emergency-call-tile"
            aria-label={item.aria}
          >
            <span className="emergency-call-tile-label">
              <Phone size={14} aria-hidden="true" />
              <span>{item.label}</span>
            </span>
            <span className="emergency-call-tile-num">{item.number}</span>
          </a>
        ))}
      </div>

      <details className="accordion-item emergency-more-details">
        <summary className="accordion-summary">
          <span>More BHU helplines</span>
          <ChevronRight size={16} aria-hidden="true" />
        </summary>
        <div className="accordion-body emergency-helpline-list">
          {BHU_EMERGENCY_GROUPS.map((group) => (
            <div key={group.title} className="emergency-helpline-group">
              <div className="emergency-helpline-group-title">{group.title}</div>
              <ul className="emergency-helpline-rows">
                {group.phones.map((num) => (
                  <li key={`${group.title}-${num}`} className="emergency-helpline-row">
                    <span className="emergency-helpline-num">{num}</span>
                    <div className="emergency-helpline-actions">
                      <a
                        href={safeTelHref(num)}
                        className="emergency-icon-btn emergency-icon-btn-call"
                        aria-label={`Call ${group.title} at ${num}`}
                        title={`Call ${num}`}
                      >
                        <Phone size={17} aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        className="emergency-icon-btn"
                        aria-label={`Copy ${group.title} number ${num}`}
                        title={`Copy ${num}`}
                        onClick={() => void onCopyPhone(num)}
                      >
                        <Copy size={17} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
