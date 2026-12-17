"use client";

import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { ChangeEvent, FormEvent, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
    CctvIncident,
    CctvIncidentCreateValues,
    CctvIncidentFilters,
    CctvOptions,
    getCctvIncidentExportUrl,
    useCctvIncidents,
    useCctvOptions,
    useCreateCctvIncident,
    useUploadCctvEvidence,
} from '../../hooks/useCctv';
import { apiClient } from '../../lib/apiClient';
import { CctvIncidentCard } from '../components/CctvIncidentCard';
import { CctvIncidentDetailsModal } from '../components/CctvIncidentDetailsModal';
import { CctvIncidentFormModal } from '../components/CctvIncidentFormModal';
import { Header } from '../components/Header';
import { Pagination } from '../components/Pagination';
import { Sidebar } from '../components/Sidebar';
import { PageSpinner, Spinner } from '../components/Spinner';
import { useToast } from '../context/ToastContext';
import { useUser } from '../context/UserContext';
import { useTranslations } from '../hooks/useTranslations';

const EMPTY_OPTIONS: CctvOptions = {
    bus_makes: [],
    bus_types: [],
    depots: [],
    routes: [],
    causes: [],
};

const INITIAL_FILTERS: CctvIncidentFilters = {
    quick_field: 'incident_number',
    quick_query: '',
};

function SelectControl({
    label,
    value,
    onChange,
    children,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    children: React.ReactNode;
}) {
    return (
        <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {label}
            </span>
            <select
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-gray-600 dark:bg-[#444] dark:text-white dark:focus:ring-blue-900"
            >
                {children}
            </select>
        </label>
    );
}

function InputControl({
    label,
    value,
    onChange,
    type = 'text',
    placeholder,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    type?: string;
    placeholder?: string;
}) {
    return (
        <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {label}
            </span>
            <input
                type={type}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder={placeholder}
                className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-gray-600 dark:bg-[#444] dark:text-white dark:focus:ring-blue-900"
            />
        </label>
    );
}

function CctvPageContent() {
    const {
        user,
        isAuthenticated,
        isLoading: isLoadingUser,
        currentLang,
        allowedSections,
        writableSections,
    } = useUser();
    const router = useRouter();
    const searchParams = useSearchParams();
    const t = useTranslations(currentLang);
    const { showToast } = useToast();
    const uploadInputRef = useRef<HTMLInputElement>(null);
    const uploadIncidentRef = useRef<string | null>(null);
    const [isClient, setIsClient] = useState(false);
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);
    const [draftFilters, setDraftFilters] = useState<CctvIncidentFilters>(INITIAL_FILTERS);
    const [filters, setFilters] = useState<CctvIncidentFilters>(INITIAL_FILTERS);
    const [page, setPage] = useState(1);
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [selectedIncident, setSelectedIncident] = useState<string | null>(null);
    const [isCreating, setIsCreating] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [uploadingIncident, setUploadingIncident] = useState<string | null>(null);
    const hasCctvAccess = allowedSections.includes('cctv');

    const optionsQuery = useCctvOptions(isAuthenticated && hasCctvAccess);
    const incidentsQuery = useCctvIncidents(
        filters,
        page,
        18,
        isAuthenticated && hasCctvAccess,
    );
    const createIncident = useCreateCctvIncident();
    const uploadEvidence = useUploadCctvEvidence();
    const options = optionsQuery.data || EMPTY_OPTIONS;

    useEffect(() => {
        setIsClient(true);
    }, []);

    useEffect(() => {
        const incidentNumber = searchParams.get('incident');
        if (incidentNumber) setSelectedIncident(incidentNumber);
    }, [searchParams]);

    useEffect(() => {
        if (!isAuthenticated && !isLoadingUser) {
            const params = new URLSearchParams();
            const lang = searchParams.get('lang');
            const theme = searchParams.get('theme');
            if (lang) params.set('lang', lang);
            if (theme) params.set('theme', theme);
            params.set('redirect', window.location.pathname + window.location.search);
            router.push(`/login?${params.toString()}`);
        }
    }, [isAuthenticated, isLoadingUser, router, searchParams]);

    useEffect(() => {
        if (user && !isLoadingUser && !hasCctvAccess) {
            router.replace('/');
        }
    }, [hasCctvAccess, isLoadingUser, router, user]);

    const allSections = ['recent', 'favorites', 'folders', 'profilesearch', 'cctv'] as const;
    const hiddenSections = allSections.filter(
        (section) => !allowedSections.includes(section),
    );
    const handleSectionChange = (
        section: 'recent' | 'favorites' | 'folders' | 'profilesearch' | 'cctv',
    ) => {
        const routes = {
            recent: '/dashboard',
            favorites: '/favorites',
            folders: '/folders',
            profilesearch: '/profilesearch',
            cctv: '/cctv',
        };
        if (section !== 'cctv') router.push(routes[section]);
    };

    const updateDraft = (key: keyof CctvIncidentFilters, value: string) => {
        setDraftFilters((current) => ({ ...current, [key]: value }));
    };

    const handleSearch = (event: FormEvent) => {
        event.preventDefault();
        setFilters({ ...draftFilters });
        setPage(1);
    };

    const handleClear = () => {
        setDraftFilters(INITIAL_FILTERS);
        setFilters(INITIAL_FILTERS);
        setPage(1);
    };

    const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(event.target.files || []);
        const incidentNumber = uploadIncidentRef.current;
        event.target.value = '';
        if (!files.length || !incidentNumber) return;
        setUploadingIncident(incidentNumber);
        let uploaded = 0;
        try {
            for (const file of files) {
                await uploadEvidence.mutateAsync({ incidentNumber, file });
                uploaded += 1;
            }
            showToast(t('cctvUploadComplete').replace('{count}', String(uploaded)), 'success');
        } catch (error) {
            showToast(error instanceof Error ? error.message : t('cctvUploadFailed'), 'error');
        } finally {
            setUploadingIncident(null);
        }
    };

    const handleExport = async () => {
        setIsExporting(true);
        try {
            const response = await apiClient.raw(getCctvIncidentExportUrl(filters));
            const blob = await response.blob();
            const objectUrl = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = objectUrl;
            link.download = 'cctv-incidents.xls';
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(objectUrl);
        } catch (exportError) {
            showToast(
                exportError instanceof Error
                    ? exportError.message
                    : t('cctvExportFailed'),
                'error',
            );
        } finally {
            setIsExporting(false);
        }
    };

    const canManage = Boolean(
        incidentsQuery.data?.can_manage || writableSections.includes('cctv'),
    );
    const incidents = incidentsQuery.data?.incidents || [];
    const totalIncidents = incidentsQuery.data?.total_incidents || 0;
    const totalPages = incidentsQuery.data?.total_pages || 1;
    const errorMessage = incidentsQuery.error instanceof Error
        ? incidentsQuery.error.message
        : t('cctvUnavailable');

    const activeFilterCount = useMemo(
        () =>
            Object.entries(filters).filter(
                ([key, value]) =>
                    key !== 'quick_field' && String(value || '').trim(),
            ).length,
        [filters],
    );

    if (!isClient || isLoadingUser || !user) {
        return <PageSpinner />;
    }

    if (!isAuthenticated || !hasCctvAccess) {
        return null;
    }

    return (
        <div className="flex h-screen flex-col ltr">
            <Header
                onSearch={() => {}}
                onClearCache={() => {}}
                apiURL="/api"
                onOpenUploadModal={() => {}}
                isProcessing={false}
                isEditor={writableSections.includes('cctv')}
                t={t}
                isSidebarOpen={isSidebarOpen}
                toggleSidebar={() => setIsSidebarOpen((open) => !open)}
                activeSection="cctv"
            />

            <div className="flex flex-1 overflow-hidden">
                <Sidebar
                    isSidebarOpen={isSidebarOpen}
                    activeSection="cctv"
                    handleSectionChange={handleSectionChange}
                    isShowingFullMemories={false}
                    t={t}
                    lang={currentLang}
                    hiddenSections={[...hiddenSections]}
                />

                <main className="min-w-0 flex-1 overflow-y-auto bg-gray-50 p-4 text-gray-900 dark:bg-[#1f1f1f] dark:text-gray-100 sm:p-6 lg:p-8">
                    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
                        <div>
                            <h1 className="text-2xl font-bold">{t('cctv')}</h1>
                            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                                {t('cctvIncidentPortalDescription')}
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={handleExport}
                                disabled={isExporting || totalIncidents === 0}
                                className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:bg-[#333] dark:text-gray-200 dark:hover:bg-gray-700"
                            >
                                {isExporting ? <Spinner size="xs" /> : (
                                    <Image src="/file-excel.svg" alt="" width={18} height={18} />
                                )}
                                {t('cctvExportResults')}
                            </button>
                            {canManage && (
                                <button
                                    type="button"
                                    onClick={() => setIsCreating(true)}
                                    className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                                >
                                    <Image src="/icons/plus.svg" alt="" width={18} height={18} className="invert" />
                                    {t('cctvNewIncident')}
                                </button>
                            )}
                        </div>
                    </div>

                    <form
                        onSubmit={handleSearch}
                        className="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-[#303030] sm:p-5"
                    >
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(180px,0.45fr)_minmax(260px,1fr)_auto] md:items-end">
                            <SelectControl
                                label={t('cctvSearchBy')}
                                value={draftFilters.quick_field || 'incident_number'}
                                onChange={(value) => updateDraft('quick_field', value)}
                            >
                                <option value="incident_number">{t('cctvIncidentNumber')}</option>
                                <option value="bus_plate_number">{t('cctvBusPlate')}</option>
                                <option value="bus_body_number">{t('cctvBusBody')}</option>
                                <option value="driver_id">{t('cctvDriverId')}</option>
                                <option value="location">{t('cctvLocation')}</option>
                            </SelectControl>
                            <InputControl
                                label={t('cctvSearchText')}
                                value={draftFilters.quick_query || ''}
                                onChange={(value) => updateDraft('quick_query', value)}
                                placeholder={t('cctvIncidentSearchPlaceholder')}
                            />
                            <div className="flex gap-2">
                                <button
                                    type="submit"
                                    disabled={incidentsQuery.isFetching}
                                    className="flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                                >
                                    {incidentsQuery.isFetching ? <Spinner size="xs" /> : (
                                        <Image src="/search-icon.svg" alt="" width={17} height={17} className="invert" />
                                    )}
                                    {t('search')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowAdvanced((visible) => !visible)}
                                    className="h-10 rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                                >
                                    {t('advancedSearch')} {activeFilterCount > 0 ? `(${activeFilterCount})` : ''}
                                </button>
                            </div>
                        </div>

                        {showAdvanced && (
                            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-gray-200 pt-5 dark:border-gray-700 md:grid-cols-2 xl:grid-cols-4">
                                <InputControl
                                    label={t('cctvIncidentNumber')}
                                    value={draftFilters.incident_number || ''}
                                    onChange={(value) => updateDraft('incident_number', value)}
                                />
                                <InputControl
                                    label={t('cctvBusBody')}
                                    value={draftFilters.bus_body_number || ''}
                                    onChange={(value) => updateDraft('bus_body_number', value)}
                                />
                                <InputControl
                                    label={t('cctvBusPlate')}
                                    value={draftFilters.bus_plate_number || ''}
                                    onChange={(value) => updateDraft('bus_plate_number', value)}
                                />
                                <InputControl
                                    label={t('cctvDriverId')}
                                    value={draftFilters.driver_id || ''}
                                    onChange={(value) => updateDraft('driver_id', value)}
                                />
                                <SelectControl
                                    label={t('cctvBusMake')}
                                    value={draftFilters.bus_make || ''}
                                    onChange={(value) => updateDraft('bus_make', value)}
                                >
                                    <option value="">{t('all')}</option>
                                    {options.bus_makes.map((option) => (
                                        <option key={option.id} value={option.label}>{option.label}</option>
                                    ))}
                                </SelectControl>
                                <SelectControl
                                    label={t('cctvBusType')}
                                    value={draftFilters.bus_type || ''}
                                    onChange={(value) => updateDraft('bus_type', value)}
                                >
                                    <option value="">{t('all')}</option>
                                    {options.bus_types.map((option) => (
                                        <option key={option.id} value={option.label}>{option.label}</option>
                                    ))}
                                </SelectControl>
                                <SelectControl
                                    label={t('cctvBusDepot')}
                                    value={draftFilters.bus_depot || ''}
                                    onChange={(value) => updateDraft('bus_depot', value)}
                                >
                                    <option value="">{t('all')}</option>
                                    {options.depots.map((option) => (
                                        <option key={option.id} value={option.label}>{option.label}</option>
                                    ))}
                                </SelectControl>
                                <SelectControl
                                    label={t('cctvRoute')}
                                    value={draftFilters.route_code || ''}
                                    onChange={(value) => updateDraft('route_code', value)}
                                >
                                    <option value="">{t('all')}</option>
                                    {options.routes.map((option) => (
                                        <option key={option.id} value={option.id}>{option.label}</option>
                                    ))}
                                </SelectControl>
                                <SelectControl
                                    label={t('cctvCause')}
                                    value={draftFilters.cause || ''}
                                    onChange={(value) => updateDraft('cause', value)}
                                >
                                    <option value="">{t('all')}</option>
                                    {options.causes.map((option) => (
                                        <option key={option.id} value={option.label}>{option.label}</option>
                                    ))}
                                </SelectControl>
                                <InputControl
                                    label={t('cctvLocation')}
                                    value={draftFilters.location || ''}
                                    onChange={(value) => updateDraft('location', value)}
                                />
                                <InputControl
                                    label={t('fromDate')}
                                    type="date"
                                    value={draftFilters.date_from || ''}
                                    onChange={(value) => updateDraft('date_from', value)}
                                />
                                <InputControl
                                    label={t('toDate')}
                                    type="date"
                                    value={draftFilters.date_to || ''}
                                    onChange={(value) => updateDraft('date_to', value)}
                                />
                                <SelectControl
                                    label={t('status')}
                                    value={draftFilters.status || ''}
                                    onChange={(value) => updateDraft('status', value)}
                                >
                                    <option value="">{t('all')}</option>
                                    <option value="0">{t('cctvStatusNew')}</option>
                                    <option value="1">{t('cctvStatusUploaded')}</option>
                                    <option value="2">{t('cctvStatusReviewed')}</option>
                                </SelectControl>
                                <div className="flex items-end gap-2">
                                    <button
                                        type="submit"
                                        className="h-10 flex-1 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
                                    >
                                        {t('applyFilters')}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleClear}
                                        className="h-10 rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                                    >
                                        {t('clear')}
                                    </button>
                                </div>
                            </div>
                        )}
                    </form>

                    {optionsQuery.error && (
                        <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-300">
                            {optionsQuery.error instanceof Error
                                ? optionsQuery.error.message
                                : t('cctvOptionsUnavailable')}
                        </div>
                    )}

                    <input ref={uploadInputRef} type="file" multiple className="hidden" onChange={handleUpload} />
                    {incidentsQuery.isError ? (
                        <div className="rounded-xl border border-red-200 bg-red-50 p-8 text-center dark:border-red-900/50 dark:bg-red-950/20">
                            <h2 className="font-semibold text-red-800 dark:text-red-300">
                                {t('cctvUnavailable')}
                            </h2>
                            <p className="mt-2 text-sm text-red-700 dark:text-red-400">
                                {errorMessage}
                            </p>
                            <button
                                type="button"
                                onClick={() => incidentsQuery.refetch()}
                                className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white"
                            >
                                {t('retry')}
                            </button>
                        </div>
                    ) : incidentsQuery.isFetching ? (
                        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                            {Array.from({ length: 6 }).map((_, index) => (
                                <div key={index} className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-[#303030]">
                                    <div className="flex">
                                        <div className="w-20 shrink-0 animate-pulse bg-gray-200 dark:bg-gray-700 sm:w-24" />
                                        <div className="flex-1 space-y-3 p-4">
                                            <div className="h-4 w-2/3 animate-pulse rounded bg-gray-200 dark:bg-gray-700" />
                                            {Array.from({ length: 5 }).map((__, line) => (
                                                <div key={line} className="h-3 w-full animate-pulse rounded bg-gray-200 dark:bg-gray-700" />
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <>
                            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                                <p className="text-sm text-gray-500 dark:text-gray-400">
                                    {t('cctvIncidentCount').replace('{count}', String(totalIncidents))}
                                </p>
                                <button
                                    type="button"
                                    onClick={() => incidentsQuery.refetch()}
                                    disabled={incidentsQuery.isFetching}
                                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 disabled:opacity-60 dark:text-gray-300 dark:hover:bg-gray-800"
                                >
                                    {incidentsQuery.isFetching ? <Spinner size="xs" /> : (
                                        <Image src="/icons/refresh.svg" alt="" width={16} height={16} className="dark:invert" />
                                    )}
                                    {t('cctvRefresh')}
                                </button>
                            </div>

                            {incidents.length > 0 ? (
                                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                                    {incidents.map((incident: CctvIncident) => (
                                        <CctvIncidentCard
                                            key={incident.incident_number}
                                            incident={incident}
                                            lang={currentLang}
                                            t={t}
                                            canManage={canManage}
                                            isUploading={uploadingIncident === incident.incident_number}
                                            uploadDisabled={uploadingIncident !== null}
                                            onOpen={(item) => setSelectedIncident(item.incident_number)}
                                            onUpload={(item) => {
                                                uploadIncidentRef.current = item.incident_number;
                                                uploadInputRef.current?.click();
                                            }}
                                        />
                                    ))}
                                </div>
                            ) : (
                                <div className="flex min-h-72 flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center dark:border-gray-700 dark:bg-[#262626]">
                                    <Image src="/cctv.svg" alt="" width={64} height={64} className="mb-4 opacity-35 dark:invert" />
                                    <p className="font-medium text-gray-700 dark:text-gray-200">
                                        {t('cctvNoIncidents')}
                                    </p>
                                    <p className="mt-1 max-w-md text-sm text-gray-500 dark:text-gray-400">
                                        {t('cctvNoIncidentsDescription')}
                                    </p>
                                </div>
                            )}

                            <Pagination
                                currentPage={page}
                                totalPages={totalPages}
                                onPageChange={setPage}
                                t={t}
                            />
                        </>
                    )}
                </main>
            </div>

            {selectedIncident && (
                <CctvIncidentDetailsModal
                    incidentNumber={selectedIncident}
                    options={options}
                    t={t}
                    onClose={() => setSelectedIncident(null)}
                />
            )}

            {isCreating && (
                <CctvIncidentFormModal
                    mode="create"
                    options={options}
                    t={t}
                    onClose={() => setIsCreating(false)}
                    onSubmit={async (values) => {
                        const result = await createIncident.mutateAsync(
                            values as CctvIncidentCreateValues,
                        );
                        setIsCreating(false);
                        setSelectedIncident(result.incident.incident_number);
                        showToast(t('cctvIncidentCreated'), 'success');
                    }}
                />
            )}
        </div>
    );
}

export default function CctvPage() {
    return (
        <Suspense fallback={<PageSpinner />}>
            <CctvPageContent />
        </Suspense>
    );
}
