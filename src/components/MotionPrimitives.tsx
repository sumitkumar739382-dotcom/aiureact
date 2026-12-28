import React from 'react';
import { motion, type Variants } from 'motion/react';

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const heroStaggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.09,
      delayChildren: 0.05,
    },
  },
};

export const heroStaggerItem: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: EASE_OUT_EXPO },
  },
};

export const gridStaggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.06,
    },
  },
};

export const gridStaggerItem: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: EASE_OUT_EXPO },
  },
};

export function RevealSection({
  children,
  className = '',
  ariaLabel,
}: {
  children: React.ReactNode;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <motion.section
      className={className}
      aria-label={ariaLabel}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
    >
      {children}
    </motion.section>
  );
}

export function StaggerGrid({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      variants={gridStaggerContainer}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.08 }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div className={className} variants={gridStaggerItem}>
      {children}
    </motion.div>
  );
}

const MARQUEE_ITEMS_EN = [
  'KASHI YUVA MAHOTSAV 2027',
  '40TH AIU NORTH CENTRAL ZONE YOUTH FESTIVAL',
  '6–10 JANUARY 2027',
  'BANARAS HINDU UNIVERSITY · VARANASI',
  'MUSIC · DANCE · THEATRE · LITERARY · FINE ARTS',
];

const MARQUEE_ITEMS_HI = [
  'काशी युवा महोत्सव 2027',
  '40वाँ एआईयू उत्तर मध्य क्षेत्रीय युवा महोत्सव',
  '6–10 जनवरी 2027',
  'काशी हिन्दू विश्वविद्यालय · वाराणसी',
  'संगीत · नृत्य · रंगमंच · साहित्य · ललित कला',
];

export function FestMarquee({ isHi }: { isHi: boolean }) {
  const items = isHi ? MARQUEE_ITEMS_HI : MARQUEE_ITEMS_EN;
  return (
    <div
      className="fest-marquee"
      role="region"
      aria-label={isHi ? 'महोत्सव झलक पट्टी' : 'Festival highlights ticker'}
    >
      <div className="fest-marquee-track">
        {[0, 1].map((dup) => (
          <div key={dup} className="fest-marquee-group" aria-hidden={dup === 1 ? true : undefined}>
            {items.map((text) => (
              <span key={`${dup}-${text}`} className="fest-marquee-item">
                <span className="fest-marquee-dot" aria-hidden="true" />
                <span>{text}</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
