import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Printer,
  QrCode,
} from 'lucide-react';
import type { TreeWithDetails } from '../types/models';
import { formatDisplayDate } from './StatusIndicator';

interface TreePassportCardProps {
  tree: TreeWithDetails;
  onOpenPublicPassport?: (tag: string) => void;
  compact?: boolean;
}

export function buildPassportUrl(tag: string): string {
  if (typeof window === 'undefined') {
    return `/?passport=${encodeURIComponent(tag)}`;
  }
  const url = new URL(window.location.href);
  url.search = `?passport=${encodeURIComponent(tag)}`;
  url.hash = '';
  return url.toString();
}

export function TreePassportCard({
  tree,
  onOpenPublicPassport,
  compact = false,
}: TreePassportCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const passportUrl = buildPassportUrl(tree.tag);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(passportUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: '#133123',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [passportUrl]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(passportUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadQrPng = async () => {
    if (!qrDataUrl) return;
    setDownloading(true);
    try {
      const canvas = document.createElement('canvas');
      const width = 560;
      const height = 740;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Background card
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);

      // Outer forest border
      ctx.strokeStyle = '#1B4332';
      ctx.lineWidth = 8;
      ctx.strokeRect(14, 14, width - 28, height - 28);

      // Header band
      ctx.fillStyle = '#1B4332';
      ctx.fillRect(14, 14, width - 28, 96);

      ctx.fillStyle = '#B7E4C7';
      ctx.font = '600 15px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GLA UNIVERSITY, MATHURA · CAMPUS TREE REGISTER', width / 2, 50);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 24px Georgia, serif';
      ctx.fillText('DIGITAL TREE PASSPORT', width / 2, 86);

      // QR image
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('QR image load failed'));
        img.src = qrDataUrl;
      });
      const qrSize = 310;
      ctx.drawImage(img, (width - qrSize) / 2, 134, qrSize, qrSize);

      // Tag ID
      ctx.fillStyle = '#133123';
      ctx.font = '700 40px monospace';
      ctx.fillText(tree.tag, width / 2, 496);

      // Divider
      ctx.strokeStyle = '#E3DFD3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(64, 520);
      ctx.lineTo(width - 64, 520);
      ctx.stroke();

      // Species & location
      ctx.fillStyle = '#18241E';
      ctx.font = '600 20px system-ui, -apple-system, sans-serif';
      const speciesLine =
        tree.species.length > 38
          ? `${tree.species.slice(0, 35)}...`
          : tree.species;
      ctx.fillText(speciesLine, width / 2, 560);

      ctx.fillStyle = '#4C5C53';
      ctx.font = '500 16px system-ui, -apple-system, sans-serif';
      const locationLine =
        tree.location.length > 44
          ? `${tree.location.slice(0, 41)}...`
          : tree.location;
      ctx.fillText(locationLine, width / 2, 594);

      ctx.fillStyle = '#64736A';
      ctx.font = '500 14px monospace';
      ctx.fillText(
        `Planted: ${formatDisplayDate(tree.planted_on)}  |  Status: ${tree.status}`,
        width / 2,
        632
      );

      // Footer instruction
      ctx.fillStyle = '#2D6A4F';
      ctx.font = '600 14px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        'Scan QR code to view live health, photos & care history',
        width / 2,
        686
      );

      const link = document.createElement('a');
      link.download = `tree-passport-${tree.tag.toLowerCase()}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <section
      aria-label={`Digital Tree Passport QR Code for ${tree.tag}`}
      className="bg-white border border-[#E3DFD3] rounded-2xl p-5 sm:p-6 flex flex-col justify-between"
    >
      <div>
        <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-[#EAE6DC]">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#E9F3EC] text-[#1B4332] flex items-center justify-center shrink-0">
              <QrCode className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[#133123]">
                Digital Tree Passport
              </h2>
              <p className="text-[11px] text-[#55635B]">
                Scannable campus field tag
              </p>
            </div>
          </div>
          <span className="font-mono text-xs font-semibold text-[#1B4332] bg-[#E9F3EC] px-2 py-0.5 rounded-md tabular-nums">
            {tree.tag}
          </span>
        </div>

        <div className="mt-4 flex flex-col items-center text-center">
          <div className="p-3 bg-white border border-[#DCD6C8] rounded-xl shadow-xs">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR Code linking to Digital Tree Passport for ${tree.tag}`}
                className={compact ? 'h-36 w-36' : 'h-44 w-44'}
              />
            ) : (
              <div
                className={`${compact ? 'h-36 w-36' : 'h-44 w-44'} bg-[#F6F4EE] rounded-lg animate-pulse`}
              />
            )}
          </div>
          <p className="mt-3 text-xs text-[#4C5C53] max-w-[230px] leading-relaxed">
            Scan to view species details, current survival health, care history,
            and growth photographs.
          </p>
        </div>
      </div>

      <div className="mt-4 pt-4 border-t border-[#EAE6DC] space-y-2 print:hidden">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!qrDataUrl || downloading}
            onClick={handleDownloadQrPng}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#1B4332] hover:bg-[#133123] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{downloading ? 'Saving...' : 'Download QR'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#18241E] bg-[#F6F4EE] hover:bg-[#EAE6DC] border border-[#DCD6C8] rounded-lg transition-colors cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print Card</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#4C5C53] hover:text-[#133123] hover:bg-[#FAF8F4] border border-[#EAE6DC] rounded-lg transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#1E6B43]" />
                <span className="text-[#1E6B43]">Link Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Link</span>
              </>
            )}
          </button>

          {onOpenPublicPassport && (
            <button
              type="button"
              onClick={() => onOpenPublicPassport(tree.tag)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1B4332] bg-[#E9F3EC] hover:bg-[#D8EBDD] rounded-lg transition-colors cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Preview Scan</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
