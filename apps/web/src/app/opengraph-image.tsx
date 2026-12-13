import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { SITE_ORIGIN } from '@/lib/site-info';

export const alt = 'ديوان | مكتبة الشعر العربي';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// Render the calligraphy once at build time, without a font or network dependency.
export default async function Image() {
  const logo = await readFile(
    join(process.cwd(), 'public/brand/diwan-wordmark-color.png'),
    'base64',
  );
  return new ImageResponse(
    <div
      style={{ display: 'flex', width: '100%', height: '100%', background: '#101e39', padding: 22 }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
          height: '100%',
          border: '5px solid #bf901f',
          background: 'linear-gradient(135deg, #fffaf0, #f1e4c4)',
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="" width={560} height={321} src={`data:image/png;base64,${logo}`} />
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            marginTop: 48,
            color: '#101e39',
            fontSize: 34,
            letterSpacing: 5,
          }}
        >
          <div style={{ width: 110, height: 2, background: '#bf901f', marginRight: 30 }} />
          {new URL(SITE_ORIGIN).hostname}
          <div style={{ width: 110, height: 2, background: '#bf901f', marginLeft: 30 }} />
        </div>
      </div>
    </div>,
    size,
  );
}
