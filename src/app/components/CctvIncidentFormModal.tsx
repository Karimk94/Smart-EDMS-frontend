"use client";

import Image from 'next/image';
import React, { FormEvent, useEffect, useState } from 'react';
import type {
    CctvIncident,
    CctvIncidentCreateValues,
    CctvIncidentUpdateValues,
    CctvOption,
    CctvOptions,
} from '../../hooks/useCctv';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import type { TFunction } from '../hooks/useTranslations';

interface FormValues {
    incident_number: string;
    incident_date: string;
    incident_time: string;
    bus_body_number: string;
    bus_plate_number: string;
    bus_make: string;
    bus_make_id: string;
    bus_type: string;
    bus_depot: string;
    bus_depot_id: string;
    driver_id: string;
    route_code: string;
    location: string;
    cause: string;
}

interface CctvIncidentFormModalProps {
    mode: 'create' | 'edit';
    incident?: CctvIncident;
    options: CctvOptions;
    t: TFunction;
    onClose: () => void;
    onSubmit: (
        values: CctvIncidentCreateValues | CctvIncidentUpdateValues,
    ) => Promise<void>;
}

function initialValues(incident?: CctvIncident): FormValues {
    return {
        incident_number: incident?.incident_number || '',
        incident_date: incident?.incident_date || new Date().toISOString().slice(0, 10),
        incident_time: incident?.incident_time?.slice(11, 16) || '',
        bus_body_number: incident?.bus_body_number || '',
        bus_plate_number: incident?.bus_plate_number || '',
        bus_make: incident?.bus_make || '',
        bus_make_id: incident?.bus_make_id || '',
        bus_type: incident?.bus_type || '',
        bus_depot: incident?.bus_depot || '',
        bus_depot_id: incident?.bus_depot_id || '',
        driver_id: incident?.driver_id || '',
        route_code: incident?.route_code || '',
        location: incident?.location || '',
        cause: incident?.cause || '',
    };
}

function SelectField({
    label,
    value,
    options,
    onChange,
}: {
    label: string;
    value: string;
    options: CctvOption[];
    onChange: (option: CctvOption | undefined) => void;
}) {
    return (
        <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {label}
            </span>
            <select
                value={value}
                onChange={(event) =>
                    onChange(options.find((option) => option.id === event.target.value))
                }
                className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-gray-600 dark:bg-[#222] dark:text-white dark:focus:ring-blue-900"
            >
                <option value="">—</option>
                {options.map((option) => (
                    <option key={option.id} value={option.id}>
                        {option.label}
                    </option>
                ))}
            </select>
        </label>
    );
}

function TextField({
    label,
    value,
    onChange,
    type = 'text',
    required = false,
    readOnly = false,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    type?: string;
    required?: boolean;
    readOnly?: boolean;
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
                required={required}
                readOnly={readOnly}
                className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-gray-600 dark:bg-[#222] dark:text-white dark:focus:ring-blue-900"
            />
        </label>
    );
}

export function CctvIncidentFormModal({
    mode,
    incident,
    options,
    t,
    onClose,
    onSubmit,
}: CctvIncidentFormModalProps) {
    const focusTrapRef = useFocusTrap(onClose);
    const [values, setValues] = useState(() => initialValues(incident));
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        setValues(initialValues(incident));
    }, [incident]);

    const setValue = (key: keyof FormValues, value: string) => {
        setValues((current) => ({ ...current, [key]: value }));
    };

    const handleSubmit = async (event: FormEvent) => {
        event.preventDefault();
        setIsSubmitting(true);
        try {
            if (mode === 'create') {
                await onSubmit(values);
            } else {
                const {
                    incident_number: _incidentNumber,
                    incident_date: _incidentDate,
                    incident_time: _incidentTime,
                    ...editable
                } = values;
                await onSubmit(editable);
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/65 p-4"
            role="dialog"
            aria-modal="true"
            aria-label={mode === 'create' ? t('cctvNewIncident') : t('cctvEditIncident')}
            onClick={onClose}
        >
            <div
                ref={focusTrapRef}
                className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white shadow-2xl dark:bg-[#2a2a2a]"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-200 bg-white px-5 py-4 dark:border-gray-700 dark:bg-[#2a2a2a]">
                    <div>
                        <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                            {mode === 'create' ? t('cctvNewIncident') : t('cctvEditIncident')}
                        </h2>
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                            {t('cctvIncidentDetailsDescription')}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-full p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
                        aria-label={t('close')}
                    >
                        <Image src="/icons/close.svg" alt="" width={20} height={20} className="dark:invert" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5 p-5">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                        <TextField
                            label={t('cctvIncidentNumber')}
                            value={values.incident_number}
                            onChange={(value) => setValue('incident_number', value)}
                            required={mode === 'create'}
                            readOnly={mode === 'edit'}
                        />
                        {mode === 'create' && (
                            <>
                                <TextField
                                    label={t('cctvIncidentDate')}
                                    type="date"
                                    value={values.incident_date}
                                    onChange={(value) => setValue('incident_date', value)}
                                    required
                                />
                                <TextField
                                    label={t('cctvIncidentTime')}
                                    type="time"
                                    value={values.incident_time}
                                    onChange={(value) => setValue('incident_time', value)}
                                    required
                                />
                            </>
                        )}
                        <TextField
                            label={t('cctvBusBody')}
                            value={values.bus_body_number}
                            onChange={(value) => setValue('bus_body_number', value)}
                        />
                        <TextField
                            label={t('cctvBusPlate')}
                            value={values.bus_plate_number}
                            onChange={(value) => setValue('bus_plate_number', value)}
                        />
                        <SelectField
                            label={t('cctvBusMake')}
                            value={values.bus_make_id}
                            options={options.bus_makes}
                            onChange={(option) => {
                                setValues((current) => ({
                                    ...current,
                                    bus_make_id: option?.id || '',
                                    bus_make: option?.label || '',
                                }));
                            }}
                        />
                        <SelectField
                            label={t('cctvBusType')}
                            value={options.bus_types.find(
                                (option) => option.label === values.bus_type,
                            )?.id || ''}
                            options={options.bus_types}
                            onChange={(option) =>
                                setValue('bus_type', option?.label || '')
                            }
                        />
                        <SelectField
                            label={t('cctvBusDepot')}
                            value={values.bus_depot_id}
                            options={options.depots}
                            onChange={(option) => {
                                setValues((current) => ({
                                    ...current,
                                    bus_depot_id: option?.id || '',
                                    bus_depot: option?.label || '',
                                }));
                            }}
                        />
                        <TextField
                            label={t('cctvDriverId')}
                            value={values.driver_id}
                            onChange={(value) => setValue('driver_id', value)}
                        />
                        <SelectField
                            label={t('cctvRoute')}
                            value={values.route_code}
                            options={options.routes}
                            onChange={(option) =>
                                setValue('route_code', option?.id || '')
                            }
                        />
                        <TextField
                            label={t('cctvLocation')}
                            value={values.location}
                            onChange={(value) => setValue('location', value)}
                        />
                        <SelectField
                            label={t('cctvCause')}
                            value={options.causes.find(
                                (option) => option.label === values.cause,
                            )?.id || ''}
                            options={options.causes}
                            onChange={(option) =>
                                setValue('cause', option?.label || '')
                            }
                        />
                    </div>

                    <div className="flex justify-end gap-3 border-t border-gray-200 pt-4 dark:border-gray-700">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={isSubmitting}
                            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                        >
                            {t('cancel')}
                        </button>
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {isSubmitting ? t('saving') : t('save')}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
