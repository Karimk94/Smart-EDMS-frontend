"use client";

import React, { useEffect, useRef, useState } from 'react';
import type { CctvCamera } from '../../hooks/useCctv';

interface CctvVideoPlayerProps {
    camera: CctvCamera;
    autoPlay?: boolean;
    controls?: boolean;
    muted?: boolean;
    className?: string;
    onError?: () => void;
}

export function CctvVideoPlayer({
    camera,
    autoPlay = true,
    controls = true,
    muted = true,
    className = '',
    onError,
}: CctvVideoPlayerProps) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [source, setSource] = useState(
        camera.stream_type === 'video' ? camera.stream_url : undefined,
    );
    const onErrorRef = useRef(onError);

    useEffect(() => {
        onErrorRef.current = onError;
    }, [onError]);

    useEffect(() => {
        setSource(camera.stream_type === 'video' ? camera.stream_url : undefined);
        const video = videoRef.current;
        if (!video || camera.stream_type !== 'hls' || camera.status === 'offline') {
            return;
        }

        let cancelled = false;
        let hls: import('hls.js').default | null = null;

        if (video.canPlayType('application/vnd.apple.mpegurl')) {
            setSource(camera.stream_url);
            return;
        }

        import('hls.js')
            .then(({ default: Hls }) => {
                if (cancelled) {
                    return;
                }
                if (!Hls.isSupported()) {
                    onErrorRef.current?.();
                    return;
                }

                hls = new Hls({
                    enableWorker: true,
                    lowLatencyMode: true,
                });
                hls.loadSource(camera.stream_url);
                hls.attachMedia(video);
                hls.on(Hls.Events.ERROR, (_event, data) => {
                    if (data.fatal) {
                        onErrorRef.current?.();
                        hls?.destroy();
                    }
                });
            })
            .catch(() => onErrorRef.current?.());

        return () => {
            cancelled = true;
            hls?.destroy();
        };
    }, [
        camera.status,
        camera.stream_type,
        camera.stream_url,
    ]);

    return (
        <video
            ref={videoRef}
            src={source}
            poster={camera.poster_url || undefined}
            className={`bg-black object-contain ${className}`}
            autoPlay={autoPlay}
            muted={muted}
            playsInline
            controls={controls}
            onError={() => onError?.()}
        />
    );
}
