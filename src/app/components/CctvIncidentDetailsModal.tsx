"use client";

import Image from 'next/image';
import React, { ChangeEvent, useMemo, useRef, useState } from 'react';
import {
    CctvAttachment,
    CctvIncident,
    CctvOptions,
    useCctvIncident,
    useUpdateCctvIncident,
    useUploadCctvEvidence,
} from '../../hooks/useCctv';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { apiClient } from '../../lib/apiClient';
import { useToast } from '../context/ToastContext';
import type { TFunction } from '../hooks/useTranslations';
import { CctvEvidenceModal } from './CctvEvidenceModal';
import { CctvIncidentFormModal } from './CctvIncidentFormModal';
import { Spinner } from './Spinner';

interface CctvIncidentDetailsModalProps {
    incidentNumber: string;
    options: CctvOptions;
    t: TFunction;
    onClose: () => void;
}

type EvidenceTab = 'all' | 'video' | 'image' | 'documents';

function attachmentIcon(attachment: CctvAttachment) {
    switch (attachment.media_type) {
        case 'video':
            return '/file-video.svg';
        case 'image':
            return '/file-image.svg';
        case 'pdf':
            return '/file-pdf.svg';
        case 'excel':
            return '/file-excel.svg';
        case 'powerpoint':
            return '/file-powerpoint.svg';
        case 'word':
            return '/file-word.svg';
        case 'cad':
            return '/file-cad.svg';
        case 'zip':
            return '/file-zip.svg';
        case 'text':
            return '/file-document.svg';
        default:
            return '/file.svg';
    }
}

function statusLabel(incident: CctvIncident, t: TFunction) {
    if (incident.status === '1') return t('cctvStatusUploaded');
    if (incident.status === '2') return t('cctvStatusReviewed');
    return t('cctvStatusNew');
}

export function CctvIncidentDetailsModal({
    incidentNumber,
    options,
    t,
    onClose,
}: CctvIncidentDetailsModalProps) {
    const focusTrapRef = useFocusTrap(onClose);
    const { showToast } = useToast();
    const { data, isLoading, error, refetch } = useCctvIncident(incidentNumber);
    const updateIncident = useUpdateCctvIncident(incidentNumber);
    const uploadEvidence = useUploadCctvEvidence();
    const [activeTab, setActiveTab] = useState<EvidenceTab>('all');
    const [selectedEvidence, setSelectedEvidence] = useState<CctvAttachment | null>(null);
    const [isEditing, setIsEditing] = useState(false);
    const [thumbnailErrors, setThumbnailErrors] = useState<Record<number, boolean>>({});
    const [isUploading, setIsUploading] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const attachments = useMemo(
        () => data?.attachments || [],
        [data?.attachments],
    );
    const filteredAttachments = useMemo(
        () =>
            attachments.filter((attachment) => {
                if (activeTab === 'all') return true;
                if (activeTab === 'documents') {
                    return attachment.media_type !== 'video'
                        && attachment.media_type !== 'image';
                }
                return attachment.media_type === activeTab;
            }),
        [activeTab, attachments],
    );

    const tabs: { key: EvidenceTab; label: string; count: number }[] = [
        { key: 'all', label: t('all'), count: attachments.length },
        {
            key: 'video',
            label: t('videos'),
            count: attachments.filter((item) => item.media_type === 'video').length,
        },
        {
            key: 'image',
            label: t('pictures'),
            count: attachments.filter((item) => item.media_type === 'image').length,
        },
        {
            key: 'documents',
            label: t('documents'),
            count: attachments.filter(
                (item) => item.media_type !== 'video'
                    && item.media_type !== 'image',
            ).length,
        },
    ];

    const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(event.target.files || []);
        if (!files.length) return;
        setIsUploading(true);
        let uploaded = 0;
        try {
            for (const file of files) {
                await uploadEvidence.mutateAsync({ incidentNumber, file });
                uploaded += 1;
            }
            await refetch();
            showToast(
                t('cctvUploadComplete').replace('{count}', String(uploaded)),
                'success',
            );
        } catch (uploadError) {
            showToast(
                uploadError instanceof Error
                    ? uploadError.message
                    : t('cctvUploadFailed'),
                'error',
            );
        } finally {
            setIsUploading(false);
            event.target.value = '';
        }
    };

    const handleDownloadAll = async () => {
        setIsDownloading(true);
        try {
            const response = await apiClient.raw(
                `/api/cctv/incidents/${encodeURIComponent(incidentNumber)}/download`,
            );
            const blob = await response.blob();
            const objectUrl = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = objectUrl;
            link.download = `${incidentNumber}.zip`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(objectUrl);
        } catch (downloadError) {
            showToast(
                downloadError instanceof Error
                    ? downloadError.message
                    : t('cctvDownloadFailed'),
                'error',
            );
        } finally {
            setIsDownloading(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3 sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-label={`${t('cctvIncidentDetails')} ${incidentNumber}`}
            onClick={onClose}
        >
            <div
                ref={focusTrapRef}
                className="flex max-h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-2xl bg-gray-50 shadow-2xl dark:bg-[#1f1f1f]"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="flex items-center justify-between gap-4 border-b border-gray-200 bg-white px-5 py-4 dark:border-gray-700 dark:bg-[#2b2b2b]">
                    <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                            {t('cctvIncidentDetails')}
                        </p>
                        <h2 className="truncate text-xl font-bold text-gray-900 dark:text-white">
                            #{incidentNumber}
                        </h2>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                        {data?.can_manage && (
                            <>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    multiple
                                    className="hidden"
                                    onChange={handleUpload}
                                />
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={isUploading}
                                    className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-600 dark:bg-[#333] dark:text-gray-200 dark:hover:bg-gray-700"
                                >
                                    {isUploading ? <Spinner size="xs" /> : (
                                        <Image src="/upload.svg" alt="" width={18} height={18} className="dark:invert" />
                                    )}
                                    {isUploading ? t('uploading') : t('cctvUploadEvidence')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIsEditing(true)}
                                    className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-[#333] dark:text-gray-200 dark:hover:bg-gray-700"
                                >
                                    {t('edit')}
                                </button>
                            </>
                        )}
                        <button
                            type="button"
                            onClick={handleDownloadAll}
                            disabled={isDownloading || attachments.length === 0}
                            className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                        >
                            {isDownloading ? t('downloading') : t('cctvDownloadAll')}
                        </button>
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

                <div className="min-h-0 flex-1 overflow-y-auto p-5">
                    {isLoading ? (
                        <div className="flex min-h-80 items-center justify-center">
                            <Spinner size="lg" />
                        </div>
                    ) : error ? (
                        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-900/50 dark:bg-red-950/20">
                            <p className="font-medium text-red-700 dark:text-red-300">
                                {error instanceof Error ? error.message : t('cctvIncidentLoadFailed')}
                            </p>
                            <button
                                type="button"
                                onClick={() => refetch()}
                                className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white"
                            >
                                {t('retry')}
                            </button>
                        </div>
                    ) : data ? (
                        <>
                            <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-[#2a2a2a]">
                                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                                            {t('cctvIncidentDetails')}
                                        </h3>
                                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                                            {data.incident.incident_date}
                                            {data.incident.bus_depot ? ` • ${data.incident.bus_depot}` : ''}
                                        </p>
                                    </div>
                                    <span className="rounded-full bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
                                        {statusLabel(data.incident, t)}
                                    </span>
                                </div>
                                <dl className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-3 xl:grid-cols-4">
                                    {[
                                        [t('cctvBusBody'), data.incident.bus_body_number],
                                        [t('cctvBusPlate'), data.incident.bus_plate_number],
                                        [t('cctvBusMake'), data.incident.bus_make],
                                        [t('cctvBusType'), data.incident.bus_type],
                                        [t('cctvBusDepot'), data.incident.bus_depot],
                                        [t('cctvDriverId'), data.incident.driver_id],
                                        [t('cctvRoute'), data.incident.route_code],
                                        [t('cctvLocation'), data.incident.location],
                                        [t('cctvCause'), data.incident.cause],
                                    ].map(([label, value]) => (
                                        <div key={label}>
                                            <dt className="text-xs font-medium text-gray-400">{label}</dt>
                                            <dd className="mt-1 break-words text-sm font-medium text-gray-800 dark:text-gray-200">
                                                {value || '—'}
                                            </dd>
                                        </div>
                                    ))}
                                </dl>
                            </section>

                            <section className="mt-5 rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-[#2a2a2a]">
                                <div className="flex flex-wrap gap-2 border-b border-gray-200 p-3 dark:border-gray-700">
                                    {tabs.map((tab) => (
                                        <button
                                            key={tab.key}
                                            type="button"
                                            onClick={() => setActiveTab(tab.key)}
                                            className={`rounded-lg px-3 py-2 text-sm font-medium transition ${activeTab === tab.key ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700'}`}
                                        >
                                            {tab.label} ({tab.count})
                                        </button>
                                    ))}
                                </div>

                                <div className="p-5">
                                    {filteredAttachments.length > 0 ? (
                                        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
                                            {filteredAttachments.map((attachment) => (
                                                <button
                                                    key={attachment.doc_id}
                                                    type="button"
                                                    onClick={() => setSelectedEvidence(attachment)}
                                                    className="group overflow-hidden rounded-lg border border-gray-200 bg-gray-50 text-left transition hover:border-blue-300 hover:shadow-md dark:border-gray-700 dark:bg-[#222]"
                                                >
                                                    <div className="relative flex aspect-square items-center justify-center overflow-hidden bg-white dark:bg-[#161616]">
                                                        {attachment.media_type === 'video'
                                                            && !thumbnailErrors[attachment.doc_id] ? (
                                                            <video
                                                                src={attachment.content_url}
                                                                preload="metadata"
                                                                muted
                                                                playsInline
                                                                className="h-full w-full object-cover"
                                                                onError={() =>
                                                                    setThumbnailErrors((current) => ({
                                                                        ...current,
                                                                        [attachment.doc_id]: true,
                                                                    }))
                                                                }
                                                            />
                                                        ) : attachment.media_type !== 'file'
                                                            && !thumbnailErrors[attachment.doc_id] ? (
                                                            <Image
                                                                src={attachment.thumbnail_url}
                                                                alt={attachment.filename}
                                                                fill
                                                                sizes="220px"
                                                                unoptimized
                                                                className="object-cover"
                                                                onError={() =>
                                                                    setThumbnailErrors((current) => ({
                                                                        ...current,
                                                                        [attachment.doc_id]: true,
                                                                    }))
                                                                }
                                                            />
                                                        ) : (
                                                            <Image
                                                                src={attachmentIcon(attachment)}
                                                                alt=""
                                                                width={54}
                                                                height={54}
                                                                className="opacity-45"
                                                            />
                                                        )}
                                                        {attachment.media_type === 'video' && (
                                                            <span className="absolute inset-0 flex items-center justify-center bg-black/15">
                                                                <Image src="/play-icon.svg" alt="" width={34} height={34} />
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="p-3">
                                                        <p className="truncate text-sm font-medium text-gray-800 dark:text-gray-100">
                                                            {attachment.filename}
                                                        </p>
                                                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                                                            {attachment.extension?.toUpperCase() || attachment.media_type.toUpperCase()}
                                                        </p>
                                                    </div>
                                                </button>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="flex min-h-48 flex-col items-center justify-center text-center">
                                            <Image src="/cctv.svg" alt="" width={54} height={54} className="mb-3 opacity-35 dark:invert" />
                                            <p className="text-gray-500 dark:text-gray-400">
                                                {t('cctvNoEvidence')}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </section>
                        </>
                    ) : null}
                </div>
            </div>

            {isEditing && data && (
                <CctvIncidentFormModal
                    mode="edit"
                    incident={data.incident}
                    options={options}
                    t={t}
                    onClose={() => setIsEditing(false)}
                    onSubmit={async (values) => {
                        await updateIncident.mutateAsync(values);
                        setIsEditing(false);
                        showToast(t('cctvIncidentUpdated'), 'success');
                    }}
                />
            )}

            {selectedEvidence && (
                <CctvEvidenceModal
                    attachment={selectedEvidence}
                    t={t}
                    onClose={() => setSelectedEvidence(null)}
                />
            )}
        </div>
    );
}
