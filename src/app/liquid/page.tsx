'use client';

import { GlassCard } from '@/liquid/GlassCard';
import { WebGLRefraction } from '@/liquid/WebGLRefraction';
import { useState } from 'react';

const services = [
  { name: 'WhatsApp', price: 'Rp 2.030', tag: 'Reseller ID' },
  { name: 'Telegram', price: 'Rp 1.580', tag: 'Cepat' },
  { name: 'Google', price: 'Rp 200', tag: 'Hemat' },
  { name: 'Shopee', price: 'Rp 140', tag: 'Termurah' },
  { name: 'OpenAI', price: 'Rp 551', tag: 'PH' },
  { name: 'Instagram', price: 'Rp 200', tag: 'Sosial' },
];

export default function LiquidPage() {
  const [tab, setTab] = useState<'home' | 'beli'>('home');

  return (
    <div style={{ minHeight: '100dvh', background: '#050811', color: '#f1f5f9', position: 'relative', paddingBottom: 100 }}>
      <canvas id="webgl-canvas" style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none' }} />
      <WebGLRefraction />

      <div style={{ position: 'relative', zIndex: 1, padding: 16, maxWidth: 560, margin: '0 auto' }}>
        {/* Top Bar */}
        <GlassCard style={{ padding: '12px 16px', marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 38, height: 38, borderRadius: 12, background: 'linear-gradient(145deg,#38bdf8,#007aff)', display: 'grid', placeItems: 'center', fontWeight: 800, color: '#fff' }}>N</div>
            <div>
              <b style={{ fontSize: 15 }}>NokosReceh</b>
              <div style={{ fontSize: 11, opacity: 0.65 }}>Liquid Glass · Ready</div>
            </div>
          </div>
          <span style={{ color: '#4ade80', fontWeight: 700, fontSize: 12, background: 'rgba(74,222,128,0.12)', padding: '4px 10px', borderRadius: 999 }}>● Live</span>
        </GlassCard>

        {/* Wallet */}
        <GlassCard style={{ padding: 22, marginBottom: 14, background: 'linear-gradient(148deg,#08152e,#0d2554 52%,#113a7a)', color: '#fff' }}>
          <div style={{ fontSize: 12, opacity: 0.75, marginBottom: 4 }}>Saldo Virtual</div>
          <div style={{ fontSize: 38, fontWeight: 800, letterSpacing: '-0.03em' }}>Rp 128.450</div>
          <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ padding: '5px 12px', borderRadius: 999, background: 'rgba(255,255,255,0.12)', fontSize: 12 }}>OTP ~3.2 dtk</span>
            <span style={{ padding: '5px 12px', borderRadius: 999, background: 'rgba(255,255,255,0.12)', fontSize: 12 }}>400+ layanan</span>
          </div>
        </GlassCard>

        {/* Search */}
        <GlassCard style={{ padding: '10px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ opacity: 0.6 }}>⌕</span>
          <input
            placeholder="Cari layanan atau negara..."
            style={{ flex: 1, background: 'transparent', border: 0, outline: 0, color: '#fff', fontSize: 15 }}
          />
        </GlassCard>

        {tab === 'home' && (
          <>
            <div style={{ fontSize: 17, fontWeight: 800, margin: '8px 4px 10px' }}>Pintas Cepat</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
              {services.slice(0, 4).map((s) => (
                <GlassCard key={s.name} style={{ padding: 16 }}>
                  <div style={{ fontSize: 13, opacity: 0.7 }}>{s.name}</div>
                  <b style={{ fontSize: 18, display: 'block', marginTop: 6 }}>{s.price}</b>
                  <div style={{ fontSize: 11, opacity: 0.55, marginTop: 2 }}>{s.tag}</div>
                </GlassCard>
              ))}
            </div>

            <GlassCard style={{ padding: 16, marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <b>Pilih Negara Termurah</b>
                  <div style={{ fontSize: 12, opacity: 0.65, marginTop: 2 }}>Stok aman · Refraction aktif</div>
                </div>
                <span style={{ color: '#38bdf8', fontWeight: 700 }}>→</span>
              </div>
            </GlassCard>
          </>
        )}

        {tab === 'beli' && (
          <div style={{ display: 'grid', gap: 10 }}>
            {services.map((s) => (
              <GlassCard key={s.name} style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <b>{s.name}</b>
                  <div style={{ fontSize: 12, opacity: 0.65 }}>{s.tag}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <b>{s.price}</b>
                  <div style={{ fontSize: 11, color: '#38bdf8', marginTop: 2 }}>Beli</div>
                </div>
              </GlassCard>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Nav */}
      <GlassCard style={{ position: 'fixed', bottom: 16, left: 16, right: 16, maxWidth: 528, margin: '0 auto', padding: '10px 8px', display: 'flex', justifyContent: 'space-around', zIndex: 10 }}>
        {(['home', 'beli'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            style={{
              background: 'none',
              border: 0,
              color: tab === t ? '#fff' : '#94a3b8',
              fontWeight: tab === t ? 700 : 500,
              fontSize: 13,
              padding: '8px 16px',
              borderRadius: 999,
            }}
          >
            {t === 'home' ? 'Home' : 'Beli'}
          </button>
        ))}
      </GlassCard>
    </div>
  );
}
