import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, Loader2, SwitchCamera, X } from 'lucide-react';

interface WebcamCaptureProps {
  isPt: boolean;
  onCapture: (file: File) => void;
  onCancel: () => void;
}

/** Visualização ao vivo da webcam (desktop) com botão para fotografar a nota. */
export const WebcamCapture: React.FC<WebcamCaptureProps> = ({ isPt, onCapture, onCancel }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [cameraIndex, setCameraIndex] = useState(0);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setError(null);
    (async () => {
      try {
        const deviceId = cameras[cameraIndex]?.deviceId;
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: deviceId
            ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
            : { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        stopStream();
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setReady(true);
        if (!cameras.length) {
          const devices = await navigator.mediaDevices.enumerateDevices();
          if (!cancelled) setCameras(devices.filter((d) => d.kind === 'videoinput'));
        }
      } catch (err) {
        const name = (err as DOMException)?.name;
        setError(
          name === 'NotAllowedError' || name === 'SecurityError'
            ? isPt
              ? 'O navegador bloqueou a câmera. Clique no cadeado ao lado do endereço do site, permita a câmera e tente de novo — ou escolha um arquivo.'
              : 'The browser blocked the camera. Click the lock next to the site address, allow the camera and try again — or choose a file.'
            : name === 'NotFoundError' || name === 'OverconstrainedError'
              ? isPt
                ? 'Nenhuma webcam encontrada. Escolha um arquivo do computador.'
                : 'No webcam found. Choose a file from your computer.'
              : name === 'NotReadableError'
                ? isPt
                  ? 'A webcam está sendo usada por outro app. Feche-o e tente de novo.'
                  : 'Another app is using the webcam. Close it and try again.'
                : isPt
                  ? 'Não foi possível abrir a webcam.'
                  : 'Could not open the webcam.',
        );
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraIndex]);

  useEffect(() => stopStream, []);

  const capture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        stopStream();
        onCapture(new File([blob], `webcam-${Date.now()}.jpg`, { type: 'image/jpeg' }));
      },
      'image/jpeg',
      0.92,
    );
  };

  return (
    <div className="space-y-3">
      <div className="relative rounded-xl overflow-hidden bg-black aspect-video flex items-center justify-center">
        <video ref={videoRef} playsInline muted className={`w-full h-full object-contain ${ready ? '' : 'opacity-0'}`} />
        {!ready && !error && <Loader2 className="absolute w-6 h-6 text-white/70 animate-spin" />}
        {error && (
          <div role="alert" className="absolute inset-0 p-5 flex flex-col items-center justify-center gap-2 text-center text-xs text-white/90">
            <AlertCircle className="w-6 h-6 text-danger-300" />
            {error}
          </div>
        )}
        {ready && (
          <div className="pointer-events-none absolute inset-[8%] border-2 border-dashed border-accent-400/80 rounded-lg shadow-[0_0_0_9999px_rgba(0,0,0,0.25)]" aria-hidden="true" />
        )}
      </div>
      <p className="text-xs text-slate-400 text-center">
        {isPt ? 'Segure a nota dentro da moldura, reta e perto da câmera.' : 'Hold the receipt inside the frame, flat and close to the camera.'}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            stopStream();
            onCancel();
          }}
          className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-ink/5 hover:bg-ink/10 text-slate-300 text-sm font-semibold cursor-pointer"
        >
          <X className="w-4 h-4" />
          {isPt ? 'Voltar' : 'Back'}
        </button>
        {cameras.length > 1 && (
          <button
            type="button"
            onClick={() => setCameraIndex((i) => (i + 1) % cameras.length)}
            aria-label={isPt ? 'Trocar de câmera' : 'Switch camera'}
            className="px-3 py-2.5 rounded-lg border border-ink/15 hover:bg-ink/5 text-fg cursor-pointer"
          >
            <SwitchCamera className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={capture}
          disabled={!ready}
          className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-accent-600 hover:bg-accent-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
        >
          <Camera className="w-4 h-4" />
          {isPt ? 'Fotografar' : 'Take photo'}
        </button>
      </div>
    </div>
  );
};
