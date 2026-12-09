import { ImageResponse } from 'next/og';

export const alt = 'songillion. — how deep is your rotation?';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function SocialImage() {
  return new ImageResponse(<div style={{ display: 'flex', background: '#121017', color: '#f6f1fc', width: '100%', height: '100%', padding: 72, alignItems: 'center', justifyContent: 'space-between' }}>
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <div style={{ color: '#b594ff', fontSize: 36, fontWeight: 800, marginBottom: 32 }}>songillion.</div>
      <div style={{ display: 'flex', flexDirection: 'column', fontSize: 86, fontWeight: 800, lineHeight: 0.95 }}><span>how deep is</span><span style={{ color: '#c8aeff' }}>your rotation?</span></div>
      <div style={{ fontSize: 26, marginTop: 34 }}>10 questions • 20 seconds each</div>
    </div>
    <div style={{ display: 'flex', width: 325, height: 325, borderRadius: '50%', border: '4px solid #413257', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ display: 'flex', width: 276, height: 276, borderRadius: '50%', border: '4px solid #413257', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ display: 'flex', width: 130, height: 130, borderRadius: '50%', background: '#b594ff', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ width: 20, height: 20, borderRadius: '50%', background: '#121017' }} />
        </div>
      </div>
    </div>
  </div>, size);
}
