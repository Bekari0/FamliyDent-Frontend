import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ImgHTMLAttributes, type VideoHTMLAttributes } from "react";
import { isSafeLocalMediaPath, localFallback, mediaUrl } from "../../lib/media";

export const NEUTRAL_MEDIA_IMAGE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='9'%3E%3Cpath fill='%23e8e8e8' d='M0 0h16v9H0z'/%3E%3C/svg%3E";

// Source identity resets the failure chain; ordinary renders never reset playback.
export function mediaCandidates(source: string, image: boolean): string[] {
  const resolved = mediaUrl(source);
  const original = resolved !== source && (/^https:\/\//.test(source) || isSafeLocalMediaPath(source)) ? source : undefined;
  return [...new Set([resolved, localFallback(source), original, image ? NEUTRAL_MEDIA_IMAGE : undefined]
    .filter((value): value is string => Boolean(value)))];
}

function useMediaCandidate(source: string | undefined, image: boolean) {
  const candidates = source ? mediaCandidates(source, image) : [];
  const identity = JSON.stringify(candidates);
  const [failure, setFailure] = useState({ identity, index: 0 });
  // Reset during the source transition, not in an effect after an early error.
  if (failure.identity !== identity) setFailure({ identity, index: 0 });
  const index = failure.identity === identity ? failure.index : 0;
  return {
    current: candidates[Math.min(index, candidates.length - 1)],
    exhausted: candidates.length > 0 && index >= candidates.length,
    advance: () => setFailure((previous) => ({ identity, index: (previous.identity === identity ? previous.index : 0) + 1 })),
    hasNext: index + 1 < candidates.length,
  };
}

export const MediaImage = forwardRef<HTMLImageElement, ImgHTMLAttributes<HTMLImageElement>>(
  function MediaImage({ src, onError, ...props }, ref) {
    const state = useMediaCandidate(src, true);
    return <img {...props} ref={ref} src={state.current} onError={(event) => {
      if (state.hasNext) state.advance();
      else onError?.(event);
    }} />;
  },
);

export const MediaVideo = forwardRef<HTMLVideoElement, VideoHTMLAttributes<HTMLVideoElement>>(
  function MediaVideo({ src, poster, onError, onLoadedMetadata, onLoadStart, onPlay, onPlaying, onPause, onEnded, onTimeUpdate, onStalled, onWaiting, controls, ...props }, ref) {
    const video = useMediaCandidate(src, false);
    const preview = useMediaCandidate(poster, true);
    const elementRef = useRef<HTMLVideoElement>(null);
    useImperativeHandle(ref, () => elementRef.current!);
    const playback = useRef<{ time: number; playing: boolean } | null>(null);
    const wantsPlayback = useRef(false);
    const progressedTime = useRef(-1);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const stopTimer = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
    const advance = (element: HTMLVideoElement) => {
      stopTimer();
      playback.current = { time: element.currentTime, playing: wantsPlayback.current || !element.paused };
      video.advance();
    };
    const watchMetadata = (element: HTMLVideoElement) => {
      stopTimer();
      if (!video.hasNext || element.readyState >= 1 || (props.preload === "none" && element.paused && !element.autoplay)) return;
      // Some browsers retry a failed media request without emitting `error`.
      // This timer starts with loading/playback, never merely with preload="none".
      timer.current = setTimeout(() => { if (element.readyState === 0) advance(element); }, 8000);
    };
    const watchPlayback = (element: HTMLVideoElement) => {
      stopTimer();
      if (!video.hasNext || !wantsPlayback.current || element.paused || element.ended) return;
      const time = element.currentTime;
      timer.current = setTimeout(() => {
        if (!wantsPlayback.current || element.paused || element.ended) return;
        if (element.currentTime <= time + 0.05) advance(element);
        else watchPlayback(element);
      }, 8000);
    };
    const watchLoading = (element: HTMLVideoElement) => element.readyState === 0 ? watchMetadata(element) : watchPlayback(element);
    useEffect(() => {
      const element = elementRef.current;
      if (element?.error && video.hasNext) advance(element);
      else if (element) watchMetadata(element);
      return () => stopTimer();
    }, [video.current]);
    // Video error events do not report failed posters. Probe that resource separately.
    useEffect(() => {
      if (!preview.current || typeof Image === "undefined") return;
      const probe = new Image();
      probe.onerror = () => { if (preview.hasNext) preview.advance(); };
      probe.src = preview.current;
      return () => { probe.onerror = null; };
    }, [preview.current]);
    return <video {...props} ref={elementRef} src={video.exhausted ? undefined : video.current}
      poster={preview.current} controls={video.exhausted ? false : controls}
      aria-invalid={video.exhausted || undefined} data-media-error={video.exhausted || undefined}
      onLoadStart={(event) => { watchMetadata(event.currentTarget); onLoadStart?.(event); }}
      onPlay={(event) => { wantsPlayback.current = true; watchLoading(event.currentTarget); onPlay?.(event); }}
      onPlaying={(event) => { wantsPlayback.current = true; watchPlayback(event.currentTarget); onPlaying?.(event); }}
      onPause={(event) => { wantsPlayback.current = false; stopTimer(); onPause?.(event); }}
      onEnded={(event) => { wantsPlayback.current = false; stopTimer(); onEnded?.(event); }}
      onTimeUpdate={(event) => {
        if (event.currentTarget.currentTime !== progressedTime.current) {
          progressedTime.current = event.currentTarget.currentTime;
          watchPlayback(event.currentTarget);
        }
        onTimeUpdate?.(event);
      }}
      onStalled={(event) => { watchLoading(event.currentTarget); onStalled?.(event); }}
      onWaiting={(event) => { watchLoading(event.currentTarget); onWaiting?.(event); }}
      onLoadedMetadata={(event) => {
        stopTimer();
        const saved = playback.current;
        if (saved) {
          const element = event.currentTarget;
          if (saved.time > 0) element.currentTime = Math.min(saved.time, Number.isFinite(element.duration) ? element.duration : saved.time);
          if (saved.playing) void element.play().catch(() => {});
          playback.current = null;
        }
        onLoadedMetadata?.(event);
      }}
      onError={(event) => {
        if (video.exhausted) return;
        advance(event.currentTarget);
        if (!video.hasNext) onError?.(event);
      }} />;
  },
);
