"use client";

import Image from 'next/image';
import React, { useEffect, useState } from 'react';
import type { CctvIncident } from '../../hooks/useCctv';
import type { TFunction } from '../hooks/useTranslations';

interface CctvIncidentCardProps {
    incident: CctvIncident;
    lang: 'en' | 'ar';
    t: TFunction;
    canManage: boolean;
    isUploading: boolean;
    uploadDisabled: boolean;
    onOpen: (incident: CctvIncident) => void;
    onUpload: (incident: CctvIncident) => void;
}

function dateParts(value: string | null | undefined, lang: 'en' | 'ar') {
    const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (date.getFullYear() !== Number(match[1]) || date.getMonth() !== Number(match[2]) - 1 || date.getDate() !== Number(match[3])) return null;
    const parts = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-AE' : 'en-GB', {
        day: 'numeric', month: 'short', year: 'numeric',
    }).formatToParts(date);
    return {
        day: parts.find((part) => part.type === 'day')?.value,
        month: parts.find((part) => part.type === 'month')?.value,
        year: parts.find((part) => part.type === 'year')?.value,
    };
}

function formatTime(value: string | null | undefined, lang: 'en' | 'ar') {
    if (!value) return '—';
    const match = value.match(/(?:^|[T\s])(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(AM|PM)?/i);
    if (!match) return value;
    let hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (minutes > 59 || hours > 23 || (match[3] && (hours < 1 || hours > 12))) return value;
    if (match[3]) hours = hours % 12 + (match[3].toUpperCase() === 'PM' ? 12 : 0);
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-AE' : 'en-US', {
        hour: 'numeric', minute: '2-digit',
    }).format(new Date(2000, 0, 1, hours, minutes));
}

export function CctvIncidentCard({
    incident, lang, t, canManage, isUploading, uploadDisabled, onOpen, onUpload,
}: CctvIncidentCardProps) {
    const [thumbnailError, setThumbnailError] = useState(false);
    const thumbnailUrl = incident.cover_video_id
        ? `/api/cctv/evidence/${incident.cover_video_id}/thumbnail`
        : null;
    useEffect(() => setThumbnailError(false), [thumbnailUrl]);

    const date = dateParts(incident.incident_date, lang);
    const status = incident.status || '0';
    const statusLabel = {
        '0': t('cctvStatusNew'),
        '1': t('cctvStatusUploaded'),
        '2': t('cctvStatusReviewed'),
    }[status] || t('cctvStatusUnknown');
    const dateColor = {
        '0': 'bg-red-600',
        '1': 'bg-amber-500',
        '2': 'bg-emerald-600',
    }[status] || 'bg-blue-600';

    return (
        <article className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition hover:border-blue-300 hover:shadow-md dark:border-gray-700 dark:bg-[#303030] dark:hover:border-blue-700">
            <button
                type="button"
                onClick={() => onOpen(incident)}
                className="flex w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
                aria-label={`${t('open')} ${incident.incident_number}`}
            >
                <span className={`flex w-20 shrink-0 flex-col items-center justify-center px-2 py-4 text-center text-white sm:w-24 ${dateColor}`}>
                    {date ? (
                        <>
                            <span className="text-4xl font-bold leading-none">{date.day}</span>
                            <span className="mt-1 text-lg font-medium">{date.month}</span>
                            <span className="text-sm">{date.year}</span>
                        </>
                    ) : (
                        <span className="break-all text-sm">{incident.incident_date || '—'}</span>
                    )}
                </span>
                <span className="min-w-0 flex-1 p-4">
                    <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0">
                            <span className="block truncate text-base font-bold text-blue-700 dark:text-blue-400" title={incident.incident_number}>#{incident.incident_number}</span>
                            <span className="mt-1 block text-xs text-gray-500 dark:text-gray-400">{statusLabel}</span>
                        </span>
                        {thumbnailUrl && !thumbnailError && (
                            <span className="relative h-12 w-16 shrink-0 overflow-hidden rounded-md bg-gray-100 dark:bg-gray-800">
                                <Image src={thumbnailUrl} alt="" fill sizes="64px" unoptimized className="object-cover" onError={() => setThumbnailError(true)} />
                            </span>
                        )}
                    </span>
                    <span className="mt-3 grid gap-1 text-sm text-gray-700 dark:text-gray-200">
                        <span className="truncate"><strong>{t('cctvIncidentTime')}:</strong> {formatTime(incident.incident_time, lang)}</span>
                        <span className="truncate"><strong>{t('cctvBusPlate')}:</strong> {incident.bus_plate_number || '—'}</span>
                        <span className="truncate"><strong>{t('cctvBusDepot')}:</strong> {incident.bus_depot || '—'}</span>
                        <span className="truncate"><strong>{t('cctvLocation')}:</strong> {incident.location || '—'}</span>
                        <span className="truncate"><strong>{t('cctvBusBody')}:</strong> {incident.bus_body_number || '—'}</span>
                    </span>
                </span>
            </button>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 dark:border-gray-700">
                <div className="flex items-center gap-3 text-sm font-medium text-blue-700 dark:text-blue-400">
                    <button type="button" onClick={() => onOpen(incident)} className="hover:underline">{t('open')}</button>
                    {canManage && (
                        <button type="button" onClick={() => onUpload(incident)} disabled={uploadDisabled} className="hover:underline disabled:opacity-50">
                            {isUploading ? t('uploading') : t('cctvAddFiles')}
                        </button>
                    )}
                </div>
                <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
                    <span className="flex items-center gap-1" title={t('videos')}><Image src="/file-video.svg" alt="" width={16} height={16} />{incident.evidence_counts.videos}</span>
                    <span className="flex items-center gap-1" title={t('pictures')}><Image src="/file-image.svg" alt="" width={16} height={16} />{incident.evidence_counts.images}</span>
                    <span className="flex items-center gap-1" title={t('documents')}><Image src="/file-document.svg" alt="" width={16} height={16} />{incident.evidence_counts.documents}</span>
                </div>
            </div>
        </article>
    );
}
