"use client";

import Image from 'next/image';
import React, { useEffect, useState } from 'react';
import type { CctvIncident } from '../../hooks/useCctv';
import type { TFunction } from '../hooks/useTranslations';

interface CctvIncidentCardProps {
    incident: CctvIncident;
    lang: 'en' | 'ar';
    t: TFunction;
    onOpen: (incident: CctvIncident) => void;
}

function formatIncidentDate(value: string | null | undefined, lang: 'en' | 'ar') {
    if (!value) {
        return tFallback(lang, 'No date');
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
        return value.slice(0, 10);
    }
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-AE' : 'en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    }).format(parsed);
}

function tFallback(_lang: 'en' | 'ar', value: string) {
    return value;
}

export function CctvIncidentCard({
    incident,
    lang,
    t,
    onOpen,
}: CctvIncidentCardProps) {
    const [thumbnailError, setThumbnailError] = useState(false);
    const thumbnailUrl = incident.cover_video_id
        ? `/api/cctv/evidence/${incident.cover_video_id}/thumbnail`
        : null;

    useEffect(() => {
        setThumbnailError(false);
    }, [thumbnailUrl]);

    const status = incident.status || '0';
    const statusLabel = {
        '0': t('cctvStatusNew'),
        '1': t('cctvStatusUploaded'),
        '2': t('cctvStatusReviewed'),
    }[status] || t('cctvStatusUnknown');
    const statusClass = {
        '0': 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800',
        '1': 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
        '2': 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
    }[status] || 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700';

    return (
        <button
            type="button"
            onClick={() => onOpen(incident)}
            className="group overflow-hidden rounded-xl border border-gray-200 bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-700 dark:bg-[#303030] dark:hover:border-blue-700"
            aria-label={`${t('open')} ${incident.incident_number}`}
        >
            <div className="relative aspect-video overflow-hidden bg-gray-100 dark:bg-gray-900">
                {thumbnailUrl && !thumbnailError ? (
                    <Image
                        src={thumbnailUrl}
                        alt={incident.incident_number}
                        fill
                        sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
                        unoptimized
                        className="object-cover transition-transform duration-300 group-hover:scale-105"
                        onError={() => setThumbnailError(true)}
                    />
                ) : (
                    <div className="flex h-full items-center justify-center">
                        <Image
                            src="/file-video.svg"
                            alt=""
                            width={64}
                            height={64}
                            className="opacity-35 dark:opacity-55"
                        />
                    </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
                <span className={`absolute left-3 top-3 rounded-full border px-2.5 py-1 text-xs font-semibold ${statusClass}`}>
                    {statusLabel}
                </span>
                <span className="absolute bottom-3 right-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 shadow-md transition group-hover:scale-105 dark:bg-gray-900/90">
                    <Image src="/play-icon.svg" alt="" width={25} height={25} />
                </span>
            </div>

            <div className="p-4">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h2 className="truncate text-base font-bold text-gray-900 dark:text-white">
                            #{incident.incident_number}
                        </h2>
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                            {formatIncidentDate(incident.incident_date, lang)}
                        </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
                        {incident.bus_depot || t('cctvNoDepot')}
                    </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    <div className="min-w-0">
                        <span className="block text-xs text-gray-400">{t('cctvBusPlate')}</span>
                        <span className="block truncate font-medium text-gray-700 dark:text-gray-200">
                            {incident.bus_plate_number || '—'}
                        </span>
                    </div>
                    <div className="min-w-0">
                        <span className="block text-xs text-gray-400">{t('cctvBusBody')}</span>
                        <span className="block truncate font-medium text-gray-700 dark:text-gray-200">
                            {incident.bus_body_number || '—'}
                        </span>
                    </div>
                    <div className="col-span-2 min-w-0">
                        <span className="block text-xs text-gray-400">{t('cctvLocation')}</span>
                        <span className="block truncate font-medium text-gray-700 dark:text-gray-200">
                            {incident.location || '—'}
                        </span>
                    </div>
                </div>

                <div className="mt-4 flex items-center gap-4 border-t border-gray-100 pt-3 text-xs text-gray-500 dark:border-gray-700 dark:text-gray-400">
                    <span className="flex items-center gap-1.5">
                        <Image src="/file-video.svg" alt="" width={16} height={16} />
                        {incident.evidence_counts.videos}
                    </span>
                    <span className="flex items-center gap-1.5">
                        <Image src="/file-image.svg" alt="" width={16} height={16} />
                        {incident.evidence_counts.images}
                    </span>
                    <span className="flex items-center gap-1.5">
                        <Image src="/file-document.svg" alt="" width={16} height={16} />
                        {incident.evidence_counts.documents}
                    </span>
                </div>
            </div>
        </button>
    );
}
