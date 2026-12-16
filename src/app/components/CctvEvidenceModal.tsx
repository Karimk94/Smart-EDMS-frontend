"use client";

import Image from 'next/image';
import React, { useState } from 'react';
import type { CctvAttachment, CctvCamera } from '../../hooks/useCctv';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import type { TFunction } from '../hooks/useTranslations';
import { CctvVideoPlayer } from './CctvVideoPlayer';

interface CctvEvidenceModalProps {
    attachment: CctvAttachment;
    t: TFunction;
    onClose: () => void;
}

export function CctvEvidenceModal({
    attachment,
    t,
    onClose,
}: CctvEvidenceModalProps) {
    const focusTrapRef = useFocusTrap(onClose);
    const [loadError, setLoadError] = useState(false);

    const camera: CctvCamera = {
        id: String(attachment.doc_id),
        name: attachment.filename,
        stream_url: attachment.content_url,
        poster_url: attachment.thumbnail_url,
        stream_type: 'video',
        status: 'online',
        is_live: false,
        document_id: attachment.doc_id,
        source: 'edms',
    };

    return (
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4"
            role="dialog"
            aria-modal="true"
            aria-label={attachment.filename}
            onClick={onClose}
        >
            <div
                ref={focusTrapRef}
                className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl dark:bg-[#222]"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="flex items-center justify-between gap-4 border-b border-gray-200 px-5 py-4 dark:border-gray-700">
                    <div className="min-w-0">
                        <h2 className="truncate font-semibold text-gray-900 dark:text-white">
                            {attachment.filename}
                        </h2>
                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                            #{attachment.incident_number}
                            {attachment.typist ? ` • ${attachment.typist}` : ''}
                        </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                        <a
                            href={attachment.content_url}
                            download={attachment.filename}
                            className="rounded-full p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
                            aria-label={t('download')}
                        >
                            <Image src="/download.svg" alt="" width={21} height={21} className="dark:invert" />
                        </a>
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-full p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
                            aria-label={t('close')}
                        >
                            <Image src="/icons/close.svg" alt="" width={21} height={21} className="dark:invert" />
                        </button>
                    </div>
                </div>

                <div className="min-h-0 flex-1 overflow-auto bg-black">
                    {loadError ? (
                        <div className="flex min-h-80 flex-col items-center justify-center gap-3 px-6 text-center text-gray-300">
                            <Image src="/icons/warning.svg" alt="" width={48} height={48} className="opacity-80" />
                            <p>{t('cctvEvidenceUnavailable')}</p>
                            <a
                                href={attachment.content_url}
                                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white"
                            >
                                {t('download')}
                            </a>
                        </div>
                    ) : attachment.media_type === 'video' ? (
                        <CctvVideoPlayer
                            camera={camera}
                            autoPlay
                            controls
                            muted={false}
                            className="max-h-[78vh] w-full"
                            onError={() => setLoadError(true)}
                        />
                    ) : attachment.media_type === 'image' ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                            src={attachment.content_url}
                            alt={attachment.filename}
                            className="mx-auto max-h-[78vh] max-w-full object-contain"
                            onError={() => setLoadError(true)}
                        />
                    ) : attachment.media_type === 'pdf' ? (
                        <iframe
                            src={attachment.content_url}
                            title={attachment.filename}
                            className="h-[78vh] w-full bg-white"
                            onError={() => setLoadError(true)}
                        />
                    ) : (
                        <div className="flex min-h-80 flex-col items-center justify-center gap-4 p-8 text-center text-gray-300">
                            <Image src="/file-document.svg" alt="" width={72} height={72} className="invert opacity-70" />
                            <p>{t('cctvUseDownload')}</p>
                            <a
                                href={attachment.content_url}
                                download={attachment.filename}
                                className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
                            >
                                {t('download')}
                            </a>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
