import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { Camera, Check, ClipboardPaste, Copy, QrCode, X } from 'lucide-react';

interface LanQrDisplayProps {
  value: string;
  title?: string;
  subtitle?: string;
  accentBg?: string;
}

export const LanQrDisplay: React.FC<LanQrDisplayProps> = ({
  value,
  title = 'Scan QR Code',
  subtitle,
  accentBg = 'bg-[#FFE14D]',
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      errorCorrectionLevel: 'L',
      margin: 2,
      width: 320,
      color: {
        dark: '#151515',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className={`border-2 border-[#151515] ${accentBg} p-3 sm:p-4 space-y-3`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-display font-black text-sm flex items-center gap-1.5">
            <QrCode className="w-4 h-4 shrink-0" /> {title}
          </div>
          {subtitle && <p className="font-mono text-[11px] text-[#151515]/80 mt-0.5">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="nb-btn bg-white px-2.5 py-1.5 text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-green-700" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy Code'}
        </button>
      </div>

      {dataUrl ? (
        <div className="bg-white border-2 border-[#151515] p-2 flex items-center justify-center">
          <img
            src={dataUrl}
            alt={title}
            className="w-48 h-48 sm:w-56 sm:h-56 object-contain"
          />
        </div>
      ) : (
        <div className="bg-white border-2 border-[#151515] p-4 font-mono text-xs text-center">
          Generating QR...
        </div>
      )}

      <details className="text-[11px] font-mono">
        <summary className="cursor-pointer font-bold underline">Show / Copy Text Token</summary>
        <textarea
          readOnly
          value={value}
          rows={2}
          onClick={(e) => (e.target as HTMLTextAreaElement).select()}
          className="mt-1.5 w-full border-2 border-[#151515] bg-white p-2 font-mono text-[10px] break-all"
        />
      </details>
    </div>
  );
};

interface LanQrScannerProps {
  onDecoded: (rawText: string) => void;
  placeholder?: string;
  submitLabel?: string;
}

export const LanQrScanner: React.FC<LanQrScannerProps> = ({
  onDecoded,
  placeholder = 'Paste ARC-O:... or ARC-A:... token here',
  submitLabel = 'Connect Token',
}) => {
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualText, setManualText] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is unavailable on this browser. Paste the token below instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);

      const scanFrame = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video && canvas && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
              inversionAttempts: 'attemptBoth',
            });
            if (decoded?.data && (decoded.data.startsWith('ARC-O:') || decoded.data.startsWith('ARC-A:'))) {
              stopCamera();
              onDecoded(decoded.data.trim());
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      });
    } catch {
      setCameraError('Could not open camera (permission denied or no camera). Paste the token below.');
      stopCamera();
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualText.trim();
    if (!cleaned) return;
    onDecoded(cleaned);
    setManualText('');
  };

  return (
    <div className="space-y-3">
      {!cameraOpen ? (
        <button
          type="button"
          onClick={startCamera}
          className="nb-btn bg-[#FFE14D] w-full py-2.5 px-3 text-xs font-black flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Camera className="w-4 h-4 shrink-0" /> Scan QR With Camera
        </button>
      ) : (
        <div className="border-2 border-[#151515] bg-[#151515] p-2 space-y-2">
          <div className="flex items-center justify-between text-white font-mono text-[11px] font-bold px-1">
            <span>Point camera at QR code...</span>
            <button
              type="button"
              onClick={stopCamera}
              className="bg-[#FF4545] text-white px-2 py-0.5 border border-white flex items-center gap-1"
            >
              <X className="w-3 h-3" /> Close
            </button>
          </div>
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full max-h-60 object-cover bg-black border border-neutral-700"
          />
          <canvas ref={canvasRef} className="hidden" />
        </div>
      )}

      {cameraError && (
        <div className="border-2 border-[#151515] bg-[#FF70A6] px-3 py-2 text-xs font-bold">
          {cameraError}
        </div>
      )}

      <form onSubmit={handleManualSubmit} className="space-y-2">
        <textarea
          value={manualText}
          onChange={(e) => setManualText(e.target.value)}
          rows={2}
          placeholder={placeholder}
          className="w-full border-2 border-[#151515] bg-white p-2 font-mono text-[11px]"
        />
        <button
          type="submit"
          disabled={!manualText.trim()}
          className="nb-btn bg-[#B7F7A8] w-full py-2 text-xs font-black flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
        >
          <ClipboardPaste className="w-3.5 h-3.5 shrink-0" /> {submitLabel}
        </button>
      </form>
    </div>
  );
};
