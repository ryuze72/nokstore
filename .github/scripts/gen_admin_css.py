#!/usr/bin/env python3
"""Generate premium NokStore admin.css v4 — no en-dashes, full brand colors."""
from pathlib import Path

CSS = r'''/* NOKSTORE ADMIN CONSOLE — PREMIUM v4 */
@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap");
:root{color-scheme:light;--ac-bg:#f0f2f7;--ac-bg-glow:#dbe4ff;--ac-surface:#fff;--ac-surface2:#f6f8fc;--ac-surface3:#eef1f8;--ac-border:rgba(15,23,42,.08);--ac-border-strong:rgba(15,23,42,.12);--ac-ink:#0f172a;--ac-muted:#64748b;--ac-subtle:#94a3b8;--ac-brand:#4f46e5;--ac-brand2:#6366f1;--ac-brand3:#818cf8;--ac-soft:rgba(79,70,229,.09);--ac-soft-strong:rgba(79,70,229,.16);--ac-ok:#059669;--ac-ok-bg:rgba(5,150,105,.1);--ac-bad:#e11d48;--ac-bad-bg:rgba(225,29,72,.1);--ac-warn:#d97706;--ac-warn-bg:rgba(217,119,6,.1);--ac-radius:18px;--ac-radius-sm:12px;--ac-sidebar:260px;--ac-sidebar-sm:80px;--ac-font:Inter,-apple-system,BlinkMacSystemFont,"SF Pro Display","Segoe UI",sans-serif;--ac-mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;--ac-edge:rgba(255,255,255,.9);--ac-soft-shadow:0 1px 2px rgba(15,23,42,.04),0 4px 16px rgba(15,23,42,.05);--ac-sh:0 2px 4px rgba(15,23,42,.04),0 8px 28px rgba(15,23,42,.07);--ac-sh-lg:0 8px 32px rgba(15,23,42,.1),0 2px 8px rgba(15,23,42,.04);--ac-ease:cubic-bezier(.22,1,.36,1);--ac-logo:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop stop-color='%236366f1'/%3E%3Cstop offset='1' stop-color='%234f46e5'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='64' height='64' rx='16' fill='url(%23g)'/%3E%3Ctext x='32' y='42' text-anchor='middle' font-size='28' font-family='system-ui' font-weight='800' fill='white'%3EN%3C/text%3E%3C/svg%3E")}
html.dark{color-scheme:dark;--ac-bg:#0b0f1a;--ac-bg-glow:#1e1b4b;--ac-surface:#121826;--ac-surface2:#1a2234;--ac-surface3:#222c42;--ac-border:rgba(255,255,255,.07);--ac-border-strong:rgba(255,255,255,.12);--ac-ink:#e8ecf6;--ac-muted:#94a3b8;--ac-subtle:#64748b;--ac-brand:#818cf8;--ac-brand2:#a5b4fc;--ac-brand3:#c7d2fe;--ac-soft:rgba(129,140,248,.12);--ac-soft-strong:rgba(129,140,248,.2);--ac-ok:#34d399;--ac-ok-bg:rgba(52,211,153,.12);--ac-bad:#fb7185;--ac-bad-bg:rgba(251,113,133,.12);--ac-warn:#fbbf24;--ac-warn-bg:rgba(251,191,36,.12);--ac-edge:rgba(255,255,255,.06);--ac-soft-shadow:0 1px 3px rgba(0,0,0,.2),0 6px 20px rgba(0,0,0,.18);--ac-sh:0 4px 16px rgba(0,0,0,.25);--ac-sh-lg:0 12px 40px rgba(0,0,0,.35)}
*,*::before,*::after{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html{min-height:100%;scroll-behavior:smooth;overflow-x:hidden}
body{margin:0;padding:0;min-height:100%;overflow-x:hidden;background:var(--ac-bg);color:var(--ac-ink);font-family:var(--ac-font);font-size:14px;line-height:1.55;letter-spacing:-.011em;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
body::before,body::after{display:none!important}
a{color:var(--ac-brand);text-decoration:none;transition:color .15s ease}a:hover{color:var(--ac-brand2)}
button{font:inherit;color:inherit;cursor:pointer;border:0;background:none}button:disabled{cursor:not-allowed}
:focus-visible{outline:2px solid color-mix(in srgb,var(--ac-brand) 55%,transparent);outline-offset:2px}
::selection{background:color-mix(in srgb,var(--ac-brand) 28%,transparent)}
input,select,textarea{width:100%;min-height:46px;padding:11px 14px;color:var(--ac-ink);background:var(--ac-surface);border:1.5px solid var(--ac-border-strong);border-radius:var(--ac-radius-sm);outline:none;font-family:var(--ac-font);font-size:15px;transition:border-color .2s ease,box-shadow .2s ease}
input[type=checkbox],input[type=radio]{width:auto;min-height:auto;accent-color:var(--ac-brand)}
input::placeholder,textarea::placeholder{color:var(--ac-subtle);opacity:1}
input:focus,select:focus,textarea:focus{border-color:var(--ac-brand);box-shadow:0 0 0 4px var(--ac-soft)}
select{cursor:pointer}textarea{resize:vertical;min-height:96px}
.ac-root{position:relative;z-index:1;min-height:100vh;min-height:100dvh;background:radial-gradient(1200px 600px at 10% -10%,var(--ac-bg-glow),transparent 55%),radial-gradient(900px 500px at 100% 0%,color-mix(in srgb,var(--ac-brand) 12%,transparent),transparent 50%),var(--ac-bg)}
.ac-login-wrap{min-height:100vh;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px 18px}
.ac-login-card{width:100%;max-width:400px;padding:36px 28px 28px;background:color-mix(in srgb,var(--ac-surface) 92%,transparent);border:1px solid var(--ac-border);border-radius:24px;box-shadow:var(--ac-sh-lg);backdrop-filter:blur(20px) saturate(140%);-webkit-backdrop-filter:blur(20px) saturate(140%);animation:ac-login-enter .5s var(--ac-ease)}
.ac-login-card::before{content:"";display:block;width:56px;height:56px;margin:0 auto 20px;background:var(--ac-logo) center/contain no-repeat;border-radius:16px;box-shadow:0 8px 24px color-mix(in srgb,var(--ac-brand) 35%,transparent)}
.ac-login-card h1{margin:0;text-align:center;font-size:24px;font-weight:800;letter-spacing:-.04em;line-height:1.2;background:linear-gradient(135deg,var(--ac-ink),var(--ac-brand));-webkit-background-clip:text;background-clip:text;color:transparent}
.ac-login-card p{margin:8px 0 20px;text-align:center;color:var(--ac-muted);font-size:13.5px;font-weight:500}
.ac-label{display:block;margin:14px 2px 7px;color:var(--ac-ink);font-size:12px;font-weight:700;letter-spacing:.02em;text-transform:uppercase}
.ac-input{width:100%;min-height:48px}
.ac-error{margin-top:12px;padding:11px 13px;color:var(--ac-bad);background:var(--ac-bad-bg);border:1px solid color-mix(in srgb,var(--ac-bad) 22%,transparent);border-radius:12px;font-size:13px;font-weight:600}
@keyframes ac-login-enter{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:none}}
.ac-shell{position:relative;z-index:1;display:flex;align-items:flex-start;min-height:100vh;min-height:100dvh}
.ac-shell.collapsed{--ac-sidebar:var(--ac-sidebar-sm)}
.ac-sidebar{width:var(--ac-sidebar);flex-shrink:0;display:flex;flex-direction:column;position:sticky;top:0;height:100vh;height:100dvh;padding:20px 14px;overflow-x:hidden;overflow-y:auto;background:color-mix(in srgb,var(--ac-surface) 88%,transparent);border-right:1px solid var(--ac-border);backdrop-filter:blur(18px) saturate(150%);-webkit-backdrop-filter:blur(18px) saturate(150%);box-shadow:4px 0 24px rgba(15,23,42,.03);transition:width .32s var(--ac-ease)}
.ac-brand{display:flex;align-items:center;gap:12px;padding:6px 10px 28px;color:var(--ac-ink);font-size:17px;font-weight:800;letter-spacing:-.04em;white-space:nowrap}
.ac-brand-mark{width:38px;height:38px;flex-shrink:0;overflow:hidden;border-radius:12px;background:var(--ac-logo) center/contain no-repeat;font-size:0;color:transparent;box-shadow:0 6px 16px color-mix(in srgb,var(--ac-brand) 30%,transparent)}
.ac-nav{display:flex;flex-direction:column;gap:4px;flex:1}
.ac-nav a{display:flex;align-items:center;gap:12px;min-height:44px;padding:10px 12px;overflow:hidden;color:var(--ac-muted);border:1px solid transparent;border-radius:12px;font-size:13.5px;font-weight:600;white-space:nowrap;transition:background .18s ease,color .18s ease,border-color .18s ease,transform .15s ease}
.ac-nav a svg,.ac-nav a .ac-i{width:19px;height:19px;flex-shrink:0}
.ac-nav a:hover{color:var(--ac-ink);background:var(--ac-surface2)}
.ac-nav a:active{transform:scale(.98)}
.ac-nav a.active{color:var(--ac-brand);background:linear-gradient(135deg,var(--ac-soft),var(--ac-soft-strong));border-color:color-mix(in srgb,var(--ac-brand) 18%,transparent);font-weight:700;box-shadow:inset 0 1px 0 var(--ac-edge)}
.ac-sidebar-foot{display:flex;flex-wrap:wrap;gap:8px;padding-top:16px;border-top:1px solid var(--ac-border)}
.ac-shell.collapsed .ac-brand{justify-content:center;padding-left:0;padding-right:0;font-size:0}
html.ac-ico .ac-shell.collapsed .ac-nav a{justify-content:center;gap:0;padding:12px;font-size:0}
html.ac-ico .ac-shell.collapsed .ac-nav a .ac-i{width:22px;height:22px}
.ac-shell.collapsed .ac-sidebar-foot{flex-direction:column}
.ac-shell.collapsed .ac-sidebar-foot .ac-btn{width:100%;padding:0 10px;justify-content:center;overflow:hidden;white-space:nowrap}
.ac-main{flex:1;min-width:0;padding:32px 36px 48px;animation:ac-content-enter .35s var(--ac-ease)}
@keyframes ac-content-enter{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.ac-top{display:flex;align-items:center;justify-content:space-between;gap:20px;margin-bottom:28px}
.ac-top h1{margin:0;color:var(--ac-ink);font-size:28px;font-weight:800;line-height:1.15;letter-spacing:-.045em}
.ac-top p{margin:6px 0 0;color:var(--ac-muted);font-size:13.5px;font-weight:500}
.ac-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:42px;padding:9px 18px;border:1.5px solid transparent;border-radius:999px;font-size:13px;font-weight:700;transition:transform .15s ease,background .18s ease,border-color .18s ease,box-shadow .18s ease;white-space:nowrap}
.ac-btn:active{transform:scale(.97)}.ac-btn:disabled{opacity:.45;cursor:not-allowed}
.ac-btn-primary{width:100%;margin-top:16px;color:#fff;background:linear-gradient(180deg,var(--ac-brand2),var(--ac-brand));box-shadow:0 4px 14px color-mix(in srgb,var(--ac-brand) 35%,transparent),inset 0 1px 0 rgba(255,255,255,.2)}
.ac-btn-primary:hover{background:linear-gradient(180deg,var(--ac-brand3),var(--ac-brand2));box-shadow:0 6px 18px color-mix(in srgb,var(--ac-brand) 40%,transparent)}
.ac-btn-ghost{color:var(--ac-ink);background:var(--ac-surface);border-color:var(--ac-border-strong);box-shadow:var(--ac-soft-shadow)}
.ac-btn-ghost:hover{background:var(--ac-surface2);border-color:color-mix(in srgb,var(--ac-brand) 25%,var(--ac-border-strong))}
.ac-btn-sm{width:auto;min-height:34px;margin-top:0;padding:7px 14px;font-size:12px}
.ac-btn-danger{color:var(--ac-bad);background:var(--ac-bad-bg);border-color:color-mix(in srgb,var(--ac-bad) 22%,transparent)}
.ac-btn-danger:hover{background:color-mix(in srgb,var(--ac-bad) 16%,var(--ac-surface))}
.ac-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px;margin-bottom:20px}
.ac-stat{min-width:0;padding:20px;background:color-mix(in srgb,var(--ac-surface) 90%,transparent);border:1px solid var(--ac-border);border-radius:16px;box-shadow:var(--ac-soft-shadow);transition:border-color .2s ease,box-shadow .2s ease,transform .2s ease;position:relative;overflow:hidden}
.ac-stat::before{content:"";position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(90deg,var(--ac-brand),var(--ac-brand3));opacity:0;transition:opacity .2s ease}
.ac-stat:hover{box-shadow:var(--ac-sh);transform:translateY(-2px);border-color:color-mix(in srgb,var(--ac-brand) 20%,var(--ac-border))}
.ac-stat:hover::before{opacity:1}
.ac-stat .lbl{color:var(--ac-muted);font-size:12px;font-weight:600;letter-spacing:.02em;text-transform:uppercase}
.ac-stat .val{margin-top:10px;color:var(--ac-ink);font-size:28px;font-weight:800;letter-spacing:-.04em;line-height:1.15;font-variant-numeric:tabular-nums}
.ac-stat.warn{border-color:color-mix(in srgb,var(--ac-warn) 35%,var(--ac-border));background:linear-gradient(180deg,var(--ac-warn-bg),var(--ac-surface))}
.ac-stat.warn .val{color:var(--ac-warn)}.ac-stat.warn::before{opacity:1;background:linear-gradient(90deg,var(--ac-warn),#fbbf24)}
.ac-card{margin-bottom:18px;padding:22px;background:color-mix(in srgb,var(--ac-surface) 92%,transparent);border:1px solid var(--ac-border);border-radius:18px;box-shadow:var(--ac-soft-shadow);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.ac-card h2{margin:0 0 16px;color:var(--ac-ink);font-size:15px;font-weight:700;letter-spacing:-.02em;display:flex;align-items:center;gap:8px}
.ac-empty{padding:40px 18px;color:var(--ac-muted);text-align:center;font-size:13.5px;font-weight:500}
.ac-table-wrap{width:100%;overflow-x:auto;background:var(--ac-surface);border:1px solid var(--ac-border);border-radius:14px;-webkit-overflow-scrolling:touch;box-shadow:var(--ac-soft-shadow)}
.ac-table{width:100%;border-collapse:collapse;font-size:13px}
.ac-table th{padding:13px 16px;color:var(--ac-muted);background:var(--ac-surface2);border-bottom:1px solid var(--ac-border);text-align:left;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap}
.ac-table td{padding:14px 16px;color:var(--ac-ink);border-bottom:1px solid var(--ac-border);vertical-align:middle}
.ac-table tr:last-child td{border-bottom:0}
.ac-table tr:hover td{background:color-mix(in srgb,var(--ac-soft) 40%,var(--ac-surface2))}
.ac-badge{display:inline-flex;align-items:center;justify-content:center;min-height:24px;padding:4px 10px;color:var(--ac-muted);background:var(--ac-surface2);border:1px solid var(--ac-border);border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap}
.ac-badge.ok{color:var(--ac-ok);background:var(--ac-ok-bg);border-color:color-mix(in srgb,var(--ac-ok) 22%,transparent)}
.ac-badge.bad{color:var(--ac-bad);background:var(--ac-bad-bg);border-color:color-mix(in srgb,var(--ac-bad) 22%,transparent)}
.ac-badge.warn{color:var(--ac-warn);background:var(--ac-warn-bg);border-color:color-mix(in srgb,var(--ac-warn) 22%,transparent)}
.ac-toast{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));z-index:100;max-width:calc(100% - 32px);padding:12px 20px;color:#fff;background:linear-gradient(180deg,#1e293b,#0f172a);border:1px solid rgba(255,255,255,.1);border-radius:999px;font-size:13px;font-weight:600;box-shadow:0 12px 40px rgba(0,0,0,.25);transform:translateX(-50%);animation:ac-toast-enter .3s var(--ac-ease)}
@keyframes ac-toast-enter{from{opacity:0;transform:translateX(-50%) translateY(12px)}to{opacity:1;transform:translateX(-50%)}}
.redis-toolbar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;margin-bottom:18px}
.redis-toolbar-left{display:flex;align-items:center;gap:12px}
.redis-dot{width:11px;height:11px;flex-shrink:0;border-radius:50%}
.redis-dot.on{background:var(--ac-ok);box-shadow:0 0 0 4px var(--ac-ok-bg);animation:redis-status-pulse 2s infinite}
.redis-dot.off{background:var(--ac-bad);box-shadow:0 0 0 4px var(--ac-bad-bg)}
@keyframes redis-status-pulse{0%,100%{box-shadow:0 0 0 4px var(--ac-ok-bg)}50%{box-shadow:0 0 0 8px transparent}}
.redis-status-title{color:var(--ac-ink);font-size:14px;font-weight:700}
.redis-status-sub{margin-top:3px;color:var(--ac-muted);font-size:12px}
.redis-toolbar-actions{display:flex;flex-wrap:wrap;gap:8px}
.redis-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px;margin-bottom:18px}
.redis-stat{margin:0!important;padding:16px!important;background:var(--ac-surface);border:1px solid var(--ac-border);border-radius:14px;box-shadow:var(--ac-soft-shadow)}
.redis-stat-label{color:var(--ac-muted);font-size:11.5px;font-weight:600;text-transform:uppercase;letter-spacing:.03em}
.redis-stat-value{margin-top:8px;color:var(--ac-ink);font-size:24px;font-weight:800;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.redis-stat-value.ok{color:var(--ac-ok)}.redis-stat-value.bad{color:var(--ac-bad)}
.redis-stat-endpoint{margin-top:8px;color:var(--ac-muted);font-family:var(--ac-mono);font-size:11px;word-break:break-all}
.redis-section-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px}
.redis-section-head h2{margin:0;font-size:15px;font-weight:700}
.redis-user-cell{display:flex;flex-direction:column;gap:3px}
.redis-user-cell span{color:var(--ac-muted);font-family:var(--ac-mono);font-size:11px}
.redis-balance{font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums}
.redis-muted{color:var(--ac-muted);font-size:12px;white-space:nowrap}
.redis-keys{display:flex;flex-direction:column;gap:8px}
.redis-key-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;background:var(--ac-surface2);border:1px solid var(--ac-border);border-radius:12px;transition:border-color .15s ease}
.redis-key-row:hover{border-color:color-mix(in srgb,var(--ac-brand) 25%,var(--ac-border))}
.redis-key-row code{color:var(--ac-ink);font-family:var(--ac-mono);font-size:12px;word-break:break-all}
.ac-i{width:20px;height:20px;flex-shrink:0;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.ac-ico-inl{display:inline-flex;vertical-align:-3px}.ac-ico-inl .ac-i{width:1.15em;height:1.15em}
@media (max-width:860px){
.ac-shell{flex-direction:column}
.ac-sidebar{width:100%!important;height:auto;position:sticky;top:0;z-index:50;display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:10px;padding:calc(10px + env(safe-area-inset-top)) 14px 10px;background:color-mix(in srgb,var(--ac-surface) 94%,transparent);border-right:0;border-bottom:1px solid var(--ac-border);overflow:visible;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px)}
.ac-brand{padding:0;font-size:15px}.ac-brand-mark{width:34px;height:34px}
.ac-sidebar-foot{flex-direction:row;flex-wrap:nowrap;padding:0;border:0}
.ac-sidebar-foot>:first-child:not(:last-child){display:none}
.ac-nav{position:fixed;left:12px;right:12px;bottom:calc(10px + env(safe-area-inset-bottom));z-index:60;width:auto;max-width:560px;margin:0 auto;display:grid;grid-template-columns:repeat(4,1fr);gap:4px;padding:8px;background:color-mix(in srgb,var(--ac-surface) 92%,transparent);border:1px solid var(--ac-border);border-radius:20px;box-shadow:var(--ac-sh-lg);backdrop-filter:blur(20px) saturate(160%);-webkit-backdrop-filter:blur(20px) saturate(160%);overflow-x:auto;flex:none}
.ac-nav a{flex-direction:column;justify-content:center;gap:3px;min-height:52px;padding:8px 4px;font-size:10px;text-align:center;border-radius:14px}
.ac-nav a span:first-child{font-size:18px;line-height:1}
.ac-main{padding:20px 16px calc(90px + env(safe-area-inset-bottom))}
.ac-top{flex-direction:column;align-items:flex-start;gap:12px;margin-bottom:20px}.ac-top h1{font-size:24px}
.ac-grid{grid-template-columns:repeat(2,1fr);gap:10px}
.ac-stat{padding:14px}.ac-stat .val{font-size:22px}
.ac-card{padding:16px;border-radius:16px}
}
@media (max-width:400px){.ac-grid{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
.ac-sidebar::-webkit-scrollbar,.ac-table-wrap::-webkit-scrollbar{width:6px;height:6px}
.ac-sidebar::-webkit-scrollbar-thumb,.ac-table-wrap::-webkit-scrollbar-thumb{background:var(--ac-border-strong);border-radius:999px}
.ac-sidebar::-webkit-scrollbar-track,.ac-table-wrap::-webkit-scrollbar-track{background:transparent}
'''

def main():
    out = Path('src/app/admin/admin.css')
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(CSS, encoding='utf-8')
    text = out.read_text(encoding='utf-8')
    assert '--ac-bg:' in text and 'var(--ac-brand)' in text
    assert '\u2013' not in text
    print(f'wrote {out} ({len(text)} bytes)')

if __name__ == '__main__':
    main()
