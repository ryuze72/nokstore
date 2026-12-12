import { motion } from 'framer-motion';
import { useState } from 'react';

interface GlassCardProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

export function GlassCard({ children, className = '', style = {} }: GlassCardProps) {
  const [lit, setLit] = useState({ x: '30%', y: '20%' });
  return (
    <motion.div
      className={`glass ${className}`}
      style={{ ...style, '--mx': lit.x, '--my': lit.y } as any}
      whileHover={{ scale: 1.015, y: -2 }}
      whileTap={{ scale: 0.975 }}
      transition={{ type: 'spring', stiffness: 380, damping: 22 }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setLit({
          x: `${((e.clientX - r.left) / r.width) * 100}%`,
          y: `${((e.clientY - r.top) / r.height) * 100}%`,
        });
      }}
    >
      {children}
    </motion.div>
  );
}
