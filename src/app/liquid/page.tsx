'use client';

import { GlassCard } from '@/liquid/GlassCard';
import { WebGLRefraction } from '@/liquid/WebGLRefraction';

export default function LiquidPage() {
  return (
    <div style={{ minHeight: '100dvh', background: '#050811', color: '#f1f5f9', position: 'relative' }}>
      <canvas id="webgl-canvas" style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none' }} />
      <WebGLRefraction />
      <div style={{ position: 'relative', zIndex: 1, padding: 16, maxWidth: 560, margin: '0 auto' }}>
        <GlassCard className="" style={{ padding: '14px 16px', marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: 12, background: 'linear-gradient(145deg,#38bdf8,#007aff)', display: 'grid', placeItems: 'center', fontWeight: 800 }}>N</div>
            <div>
              <b>NokosReceh</b>
              <div style={{ fontSize: 11, opacity: 0.7 }}>Liquid Glass · Next.js + Three.js</div>
            </div>
          </div>
          <span style={{ color: '#4ade80', fontWeight: 700, fontSize: 12 }}>● Live</span>
        </GlassCard>

        <GlassCard style={{ padding: 22, marginBottom: 12, background: 'linear-gradient(148deg,#08152e,#0d2554 52%,#113a7a)', color: '#fff' }}>
          <div style={{ fontSize: 12, opacity: 0.75 }}>Saldo Virtual</div>
          <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-0.03em', marginTop: 4 }}>Rp 128.450</div>
        </GlassCard>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <GlassCard style={{ padding: 16 }}>
            <div style={{ fontSize: 13, opacity: 0.7 }}>WhatsApp</div>
            <b style={{ fontSize: 18, display: 'block', marginTop: 6 }}>Rp 2.030</b>
          </GlassCard>
          <GlassCard style={{ padding: 16 }}>
            <div style={{ fontSize: 13, opacity: 0.7 }}>Telegram</div>
            <b style={{ fontSize: 18, display: 'block', marginTop: 6 }}>Rp 1.580</b>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
