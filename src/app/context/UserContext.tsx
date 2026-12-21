"use client";

import React, { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import type { RecentViewMode } from '../../lib/recentViewMode';

interface TabPermission {
    tab_key: string;
    can_read: boolean;
    can_write: boolean;
}

interface User {
    username: string;
    security_level: string;
    lang: 'en' | 'ar';
    theme: 'light' | 'dark';
    quota: number;
    remaining_quota: number;
    view_mode?: 'grid' | 'list';
    profile_view_mode?: 'grid' | 'list';
    recent_zoom?: number;
    recent_view_mode?: RecentViewMode;
    folder_zoom?: number;
    tab_permissions?: TabPermission[];
    is_upper_admin?: boolean;
    is_cctv_admin?: boolean;
    is_cctv_viewer?: boolean;
    has_cctv_access?: boolean;
}

type SectionKey = 'recent' | 'favorites' | 'folders' | 'profilesearch' | 'cctv';

interface UserContextType {
    user: User | undefined;
    isLoading: boolean;
    isAuthenticated: boolean;
    isEditor: boolean;
    login: (credentials: any) => Promise<any>;
    ssoLogin?: () => Promise<any>;
    isSsoLoggingIn?: boolean;
    logout: () => Promise<void>;
    currentLang: 'en' | 'ar';
    currentTheme: 'light' | 'dark';
    allowedSections: SectionKey[];
    writableSections: SectionKey[];
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: React.ReactNode }) {
    const { user, isLoadingUser, login, ssoLogin, isSsoLoggingIn, logout, isAuthenticated } = useAuth();
    const [isClient, setIsClient] = useState(false);

    const [currentLang, setCurrentLang] = useState<'en' | 'ar'>('en');
    const [currentTheme, setCurrentTheme] = useState<'light' | 'dark'>('light');

    // Run once on mount to grab localStorage and avoid hydration mismatch
    useEffect(() => {
        setIsClient(true);
        const storedLang = localStorage.getItem('lang') as 'en' | 'ar';
        if (storedLang) {
            setCurrentLang(storedLang);
            document.documentElement.lang = storedLang;
            document.documentElement.dir = 'ltr';
        }
        const storedTheme = localStorage.getItem('theme') as 'light' | 'dark';
        if (storedTheme) {
            setCurrentTheme(storedTheme);
        }
    }, []);

    // Redirect unauthenticated users away from protected routes to /login
    useEffect(() => {
        if (!isLoadingUser && !isAuthenticated && typeof window !== 'undefined') {
            const path = window.location.pathname;
            if (!path.startsWith('/login') && !path.startsWith('/shared') && path !== '/') {
                window.location.href = `/login?redirect=${encodeURIComponent(path + window.location.search)}`;
            }
        }
    }, [isLoadingUser, isAuthenticated]);

    // Apply theme globally when user is loaded
    useEffect(() => {
        if (user?.theme) {
            setCurrentTheme(user.theme);
            localStorage.setItem('theme', user.theme);
            if (user.theme === 'dark') {
                document.documentElement.classList.add('dark');
            } else {
                document.documentElement.classList.remove('dark');
            }
        }
    }, [user?.theme]);

    // Apply language globally when user is loaded
    useEffect(() => {
        if (user?.lang) {
            setCurrentLang(user.lang);
            localStorage.setItem('lang', user.lang);
            document.documentElement.lang = user.lang;
            document.documentElement.dir = 'ltr';
        }
    }, [user?.lang]);

    // Compute allowed and writable sections from tab_permissions
    // 'favorites' is merged with 'recent' (Smart EDMS) — one toggle controls both
    const allSections: SectionKey[] = ['recent', 'favorites', 'folders', 'profilesearch', 'cctv'];

    const allowedSections: SectionKey[] = user
        ? (user.tab_permissions
            ? (() => {
                const allowed = user.tab_permissions
                    .filter(p => p.can_read)
                    .map(p => p.tab_key as SectionKey)
                    .filter(s => allSections.includes(s));
                // If 'recent' is allowed, also allow 'favorites' (merged)
                if (allowed.includes('recent') && !allowed.includes('favorites')) {
                    allowed.push('favorites');
                }
                return allowed;
            })()
            : [])
        : [];

    if (!user?.has_cctv_access) {
        const cctvIndex = allowedSections.indexOf('cctv');
        if (cctvIndex >= 0) {
            allowedSections.splice(cctvIndex, 1);
        }
    }

    const writableSections: SectionKey[] = user?.tab_permissions
        ? (() => {
            const writable = user.tab_permissions
                .filter(p => p.can_write)
                .map(p => p.tab_key as SectionKey)
                .filter(s => allSections.includes(s));
            // If 'recent' is writable, also make 'favorites' writable
            if (writable.includes('recent') && !writable.includes('favorites')) {
                writable.push('favorites');
            }
            return writable;
        })()
        : (user?.security_level === 'Editor' || user?.security_level === 'Admin'
            ? allSections
            : []);

    const cctvWriteIndex = writableSections.indexOf('cctv');
    if (
        cctvWriteIndex >= 0
        && (!user?.is_cctv_admin || !allowedSections.includes('cctv'))
    ) {
        writableSections.splice(cctvWriteIndex, 1);
    }

    const value = {
        user,
        isLoading: isLoadingUser,
        isAuthenticated, // Use the one from useAuth which checks query success
        isEditor: user?.security_level === 'Editor' || user?.security_level === 'Admin',
        login,
        ssoLogin,
        isSsoLoggingIn,
        logout,
        currentLang,
        currentTheme,
        allowedSections,
        writableSections
    };

    // Prevent hydration mismatch or flash of wrong theme/content by waiting for client and (optionally) user load
    // But we might want to allow public pages? 
    // For now, strict mode for the dashboard part, but the provider is in root layout.
    // If we block rendering until user is loaded, PortalLanding won't show.
    // So we just provide the context.

    return (
        <UserContext.Provider value={value}>
            {children}
        </UserContext.Provider>
    );
}

export function useUser() {
    const context = useContext(UserContext);
    if (context === undefined) {
        throw new Error('useUser must be used within a UserProvider');
    }
    return context;
}
