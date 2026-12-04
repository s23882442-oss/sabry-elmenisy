import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { embedUrl, type YtInfo } from '../lib/youtube';

const YT_ORIGINS = ['https://www.youtube-nocookie.com', 'https://www.youtube.com'];

export interface YouTubeHandle { time: () => number; seek: (s: number) => void }

/** مشغّل يوتيوب داخل التطبيق (youtube-nocookie)، يحفظ موضع المشاهدة ويستأنف منه */
export default forwardRef<YouTubeHandle, { info: YtInfo; start?: number; title: string; onTime?: (s: number, playing: boolean) => void }>(
  function YouTubePlayer({ info, start, title, onTime }, ref) {
    const frame = useRef<HTMLIFrameElement>(null);
    const now = useRef(start ?? info.start);
    const cb = useRef(onTime); cb.current = onTime;
    // رابط التشغيل يُبنى مرة واحدة حتى لا يُعاد تحميل الفيديو عند تحديث الموضع المحفوظ
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const src = useMemo(() => embedUrl(info, start ?? info.start), [info.id, info.list]);

    const post = (o: unknown) => frame.current?.contentWindow?.postMessage(JSON.stringify(o), '*');
    useImperativeHandle(ref, () => ({
      time: () => now.current,
      seek: (s) => { post({ event: 'command', func: 'seekTo', args: [s, true] }); post({ event: 'command', func: 'playVideo', args: [] }); },
    }));

    useEffect(() => {
      let ready = false;
      const listen = () => post({ event: 'listening', id: 'deen', channel: 'widget' });
      const iv = window.setInterval(() => { if (!ready) listen(); }, 400);
      const onMsg = (e: MessageEvent) => {
        if (!YT_ORIGINS.includes(e.origin) || e.source !== frame.current?.contentWindow) return;
        let d: { event?: string; info?: { currentTime?: number; playerState?: number } };
        try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
        ready = true;
        const t = d?.info?.currentTime;
        if (typeof t === 'number' && Number.isFinite(t)) { now.current = t; cb.current?.(t, d.info?.playerState === 1); }
        else if (d?.info?.playerState === 1) cb.current?.(now.current, true);
      };
      window.addEventListener('message', onMsg);
      return () => { clearInterval(iv); window.removeEventListener('message', onMsg); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [src]);

    return (
      <div className="relative w-full overflow-hidden rounded-xl bg-black" style={{ aspectRatio: '16 / 9' }}>
        <iframe
          ref={frame}
          src={src}
          title={title}
          className="absolute inset-0 h-full w-full"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={() => post({ event: 'listening', id: 'deen', channel: 'widget' })}
        />
      </div>
    );
  },
);
