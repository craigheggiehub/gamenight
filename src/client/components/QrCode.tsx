import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** Renders a QR code as an inline image (generated locally, no network calls). */
export function QrCode({ text, size = 180, className, alt = 'QR code' }: { text: string; size?: number; className?: string; alt?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(text, {
      width: size * 2,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0B1026', light: '#FFFFFF' },
    })
      .then((data) => {
        if (!cancelled) setUrl(data);
      })
      .catch(() => {
        if (!cancelled) setUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [text, size]);
  if (!url) {
    return <div className={className} style={{ width: size, height: size, borderRadius: 16, background: 'rgba(255,255,255,0.08)' }} aria-hidden="true" />;
  }
  return <img src={url} width={size} height={size} alt={alt} className={className} style={{ borderRadius: 16 }} />;
}

/** Builds the short absolute URL that opens the public display in another browser. */
export function displayUrl(code: string, pairCode: string): string {
  return `${window.location.origin}/d/${encodeURIComponent(code)}/${encodeURIComponent(pairCode)}`;
}

/** Builds the short absolute URL for the player join page. */
export function joinUrl(code: string): string {
  return `${window.location.origin}/j/${encodeURIComponent(code)}`;
}

/** Drops the http(s):// prefix so an address is easier to read and type. */
export function prettyAddress(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}
