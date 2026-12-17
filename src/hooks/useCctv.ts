import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/apiClient';

export type CctvStreamType = 'hls' | 'mjpeg' | 'video';
export type CctvStatus = 'online' | 'offline' | 'unknown';

export interface CctvCamera {
    id: string;
    name: string;
    name_ar?: string | null;
    location?: string | null;
    location_ar?: string | null;
    stream_url: string;
    poster_url?: string | null;
    stream_type: CctvStreamType;
    status: CctvStatus;
    is_live?: boolean;
    document_id?: number;
    source?: 'edms' | 'provider';
}

interface CctvCameraResponse {
    cameras: CctvCamera[];
    can_manage: boolean;
    catalog_source: 'edms' | 'provider';
}

export function useCctvCameras(enabled = true) {
    return useQuery({
        queryKey: ['cctv', 'cameras'],
        queryFn: () => apiClient.get<CctvCameraResponse>('/api/cctv/cameras'),
        enabled,
        staleTime: 15_000,
        refetchInterval: 30_000,
        refetchIntervalInBackground: false,
    });
}

export interface CctvEvidenceCounts {
    videos: number;
    images: number;
    documents: number;
}

export interface CctvIncident {
    system_id: number | null;
    incident_number: string;
    bus_body_number?: string | null;
    bus_depot?: string | null;
    bus_make?: string | null;
    bus_plate_number?: string | null;
    driver_id?: string | null;
    incident_date?: string | null;
    incident_time?: string | null;
    status: '0' | '1' | '2' | string;
    location?: string | null;
    bus_make_id?: string | null;
    bus_depot_id?: string | null;
    cause?: string | null;
    bus_type?: string | null;
    route_code?: string | null;
    security_group?: string | null;
    evidence_counts: CctvEvidenceCounts;
    cover_video_id?: number | null;
}

export interface CctvAttachment {
    doc_id: number;
    incident_number: string;
    filename: string;
    typist?: string | null;
    created_at?: string | null;
    extension?: string | null;
    media_type:
        | 'video'
        | 'image'
        | 'pdf'
        | 'excel'
        | 'powerpoint'
        | 'word'
        | 'text'
        | 'zip'
        | 'cad'
        | 'file';
    thumbnail_url: string;
    content_url: string;
}

export interface CctvOption {
    id: string;
    label: string;
    security_group?: string | null;
}

export interface CctvOptions {
    bus_makes: CctvOption[];
    bus_types: CctvOption[];
    depots: CctvOption[];
    routes: CctvOption[];
    causes: CctvOption[];
}

export interface CctvIncidentFilters {
    quick_field?: string;
    quick_query?: string;
    incident_number?: string;
    bus_body_number?: string;
    bus_plate_number?: string;
    driver_id?: string;
    location?: string;
    bus_depot?: string;
    bus_make?: string;
    bus_type?: string;
    route_code?: string;
    cause?: string;
    date_from?: string;
    date_to?: string;
    status?: string;
}

export interface CctvIncidentCreateValues {
    incident_number: string;
    incident_date: string;
    incident_time: string;
    bus_body_number?: string;
    bus_plate_number?: string;
    bus_make?: string;
    bus_make_id?: string;
    bus_type?: string;
    bus_depot?: string;
    bus_depot_id?: string;
    driver_id?: string;
    route_code?: string;
    location?: string;
    cause?: string;
}

export type CctvIncidentUpdateValues = Omit<
    CctvIncidentCreateValues,
    'incident_number' | 'incident_date' | 'incident_time'
>;

interface CctvIncidentSearchResponse {
    incidents: CctvIncident[];
    page: number;
    page_size: number;
    total_incidents: number;
    total_pages: number;
    can_manage: boolean;
}

export interface CctvIncidentDetailsResponse {
    incident: CctvIncident;
    attachments: CctvAttachment[];
    can_manage: boolean;
}

function cctvSearchParams(
    filters: CctvIncidentFilters,
    page: number,
    pageSize: number,
) {
    const params = new URLSearchParams({
        page: String(page),
        page_size: String(pageSize),
    });
    Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null && String(value).trim()) {
            params.set(key, String(value).trim());
        }
    });
    return params;
}

export function useCctvOptions(enabled = true) {
    return useQuery({
        queryKey: ['cctv', 'options'],
        queryFn: () => apiClient.get<CctvOptions>('/api/cctv/options'),
        enabled,
        staleTime: 5 * 60_000,
    });
}

export function useCctvIncidents(
    filters: CctvIncidentFilters,
    page = 1,
    pageSize = 18,
    enabled = true,
) {
    return useQuery({
        queryKey: ['cctv', 'incidents', filters, page, pageSize],
        queryFn: () => {
            const params = cctvSearchParams(filters, page, pageSize);
            return apiClient.get<CctvIncidentSearchResponse>(
                `/api/cctv/incidents?${params.toString()}`,
            );
        },
        enabled,
        placeholderData: (previousData) => previousData,
    });
}

export function useCctvIncident(
    incidentNumber: string | null,
    enabled = true,
) {
    return useQuery({
        queryKey: ['cctv', 'incident', incidentNumber],
        queryFn: () =>
            apiClient.get<CctvIncidentDetailsResponse>(
                `/api/cctv/incidents/${encodeURIComponent(incidentNumber || '')}`,
            ),
        enabled: enabled && !!incidentNumber,
    });
}

export function useCreateCctvIncident() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (values: CctvIncidentCreateValues) =>
            apiClient.post<{ incident: CctvIncident; system_id: number }>(
                '/api/cctv/incidents',
                values,
            ),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['cctv', 'incidents'] });
        },
    });
}

export function useUpdateCctvIncident(incidentNumber: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (values: CctvIncidentUpdateValues) =>
            apiClient.put<CctvIncidentDetailsResponse>(
                `/api/cctv/incidents/${encodeURIComponent(incidentNumber)}`,
                values,
            ),
        onSuccess: (data) => {
            queryClient.setQueryData(
                ['cctv', 'incident', incidentNumber],
                data,
            );
            queryClient.invalidateQueries({ queryKey: ['cctv', 'incidents'] });
        },
    });
}

export function useUploadCctvEvidence() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ incidentNumber, file }: { incidentNumber: string; file: File }) => {
            const formData = new FormData();
            formData.append('file', file);
            return apiClient.post<{ doc_id: number; attachment: CctvAttachment }>(
                `/api/cctv/incidents/${encodeURIComponent(incidentNumber)}/files`,
                formData,
            );
        },
        onSuccess: (_data, { incidentNumber }) => {
            queryClient.invalidateQueries({
                queryKey: ['cctv', 'incident', incidentNumber],
            });
            queryClient.invalidateQueries({ queryKey: ['cctv', 'incidents'] });
        },
    });
}

export function getCctvIncidentExportUrl(filters: CctvIncidentFilters) {
    const params = cctvSearchParams(filters, 1, 1);
    params.delete('page');
    params.delete('page_size');
    return `/api/cctv/incidents/export?${params.toString()}`;
}
