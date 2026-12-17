const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const ts = require('typescript');

function loadComponent(relativePath, mocks) {
    const source = fs.readFileSync(path.join(__dirname, '..', relativePath), 'utf8');
    const compiled = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
    }).outputText;
    const exports = {};
    const load = (name) => {
        if (Object.hasOwn(mocks, name)) return mocks[name];
        return require(name);
    };
    new Function('require', 'exports', compiled)(load, exports);
    return exports;
}

const Empty = () => null;
const incident = {
    incident_number: 'INC-1',
    status: '0',
    evidence_counts: { videos: 1, images: 0, documents: 0 },
};

test('CCTV incident folder uses the evidence stream for video previews', () => {
    const attachment = {
        doc_id: 123,
        incident_number: 'INC-1',
        filename: 'recording.mp4',
        media_type: 'video',
        content_url: '/api/cctv/evidence/123',
        thumbnail_url: '/api/cctv/evidence/123/thumbnail',
    };
    const { CctvIncidentDetailsModal } = loadComponent(
        path.join('src', 'app', 'components', 'CctvIncidentDetailsModal.tsx'),
        {
            'next/image': { __esModule: true, default: Empty },
            '../../hooks/useCctv': {
                useCctvIncident: () => ({
                    data: { incident, attachments: [attachment], can_manage: false },
                }),
                useUpdateCctvIncident: () => ({}),
                useUploadCctvEvidence: () => ({}),
            },
            '../../hooks/useFocusTrap': { useFocusTrap: () => ({ current: null }) },
            '../../lib/apiClient': {},
            '../context/ToastContext': { useToast: () => ({ showToast() {} }) },
            './CctvEvidenceModal': { CctvEvidenceModal: Empty },
            './CctvIncidentFormModal': { CctvIncidentFormModal: Empty },
            './Spinner': { Spinner: Empty },
        },
    );
    const html = renderToStaticMarkup(React.createElement(CctvIncidentDetailsModal, {
        incidentNumber: 'INC-1', options: {}, t: (key) => key, onClose() {},
    }));
    assert.match(html, /<video[^>]*src="\/api\/cctv\/evidence\/123"/);
    assert.match(html, /<video[^>]*preload="metadata"/);
    assert.doesNotMatch(html, /\/api\/cctv\/evidence\/123\/thumbnail/);
});

test('CCTV list shows skeletons instead of stale results while fetching', () => {
    let fetching = false;
    let firstState = true;
    const react = {
        ...React,
        useState(initial) {
            const state = React.useState(initial);
            if (firstState) {
                firstState = false;
                return [true, state[1]];
            }
            return state;
        },
    };
    const { default: Page } = loadComponent(path.join('src', 'app', 'cctv', 'page.tsx'), {
        react: { __esModule: true, ...react, default: react },
        'next/image': { __esModule: true, default: Empty },
        'next/navigation': { useRouter: () => ({}), useSearchParams: () => new URLSearchParams() },
        '../../hooks/useCctv': {
            useCctvOptions: () => ({}),
            useCctvIncidents: () => ({
                isFetching: fetching,
                data: { incidents: [incident], total_incidents: 1, total_pages: 3 },
            }),
            useCreateCctvIncident: () => ({}),
            useUploadCctvEvidence: () => ({}),
        },
        '../../lib/apiClient': {},
        '../components/CctvIncidentCard': { CctvIncidentCard: () => React.createElement('p', null, 'incident card') },
        '../components/CctvIncidentDetailsModal': { CctvIncidentDetailsModal: Empty },
        '../components/CctvIncidentFormModal': { CctvIncidentFormModal: Empty },
        '../components/Header': { Header: Empty },
        '../components/Pagination': {
            Pagination: ({ currentPage, totalPages }) => React.createElement('p', null, `pager ${currentPage}/${totalPages}`),
        },
        '../components/Sidebar': { Sidebar: Empty },
        '../components/Spinner': { PageSpinner: Empty, Spinner: Empty },
        '../context/ToastContext': { useToast: () => ({ showToast() {} }) },
        '../context/UserContext': {
            useUser: () => ({
                user: {}, isAuthenticated: true, isLoading: false, currentLang: 'en',
                allowedSections: ['cctv'], writableSections: [],
            }),
        },
        '../hooks/useTranslations': { useTranslations: () => (key) => key },
    });
    const render = () => {
        firstState = true;
        return renderToStaticMarkup(React.createElement(Page));
    };
    const loaded = render();
    assert.match(loaded, /incident card/);
    assert.match(loaded, /pager 1\/3/);
    fetching = true;
    const loading = render();
    assert.match(loading, /animate-pulse/);
    assert.doesNotMatch(loading, /incident card/);
});

test('incident cards preserve legacy fields, status date colours and permitted actions', () => {
    const { CctvIncidentCard } = loadComponent(
        path.join('src', 'app', 'components', 'CctvIncidentCard.tsx'),
        { 'next/image': { __esModule: true, default: Empty } },
    );
    const render = (status, canManage = true, overrides = {}) => renderToStaticMarkup(
        React.createElement(CctvIncidentCard, {
            incident: {
                ...incident, status, incident_date: '2026-12-11',
                incident_time: '2026-12-11T07:40:00', bus_plate_number: 'Q-37031',
                bus_depot: 'Khawaneej Depot', location: 'Dubai',
                ...overrides,
            },
            lang: 'en', t: (key) => key, canManage, isUploading: false,
            uploadDisabled: false, onOpen() {}, onUpload() {},
        }),
    );
    for (const [status, color] of [['0', 'bg-red-600'], ['1', 'bg-amber-500'], ['2', 'bg-emerald-600'], ['other', 'bg-blue-600']]) {
        assert.match(render(status), new RegExp(color));
    }
    const html = render('1');
    for (const text of ['11', 'Dec', '2026', '7:40 AM', 'Q-37031', 'Khawaneej Depot', 'Dubai', 'cctvAddFiles', 'open']) {
        assert.ok(html.includes(text), `Missing ${text}`);
    }
    assert.doesNotMatch(render('1', false), /cctvAddFiles/);
    const missing = render('0', true, { incident_date: null, incident_time: null });
    assert.match(missing, /cctvIncidentTime:<\/strong> —/);
    assert.doesNotMatch(missing, /Invalid Date/);
});

test('incident card open and add files actions target the displayed incident', () => {
    const react = { ...React, useState: (value) => [value, () => {}], useEffect: () => {} };
    const { CctvIncidentCard } = loadComponent(
        path.join('src', 'app', 'components', 'CctvIncidentCard.tsx'),
        { react: { __esModule: true, ...react, default: react }, 'next/image': { __esModule: true, default: Empty } },
    );
    const actions = [];
    const tree = CctvIncidentCard({
        incident, lang: 'en', t: (key) => key, canManage: true,
        isUploading: false, uploadDisabled: false,
        onOpen: (item) => actions.push(['open', item.incident_number]),
        onUpload: (item) => actions.push(['upload', item.incident_number]),
    });
    const buttons = [];
    function collect(element) {
        if (!React.isValidElement(element)) return;
        if (element.type === 'button') buttons.push(element);
        React.Children.forEach(element.props.children, collect);
    }
    collect(tree);
    buttons.forEach((button) => button.props.onClick());
    assert.deepEqual(actions, [['open', 'INC-1'], ['open', 'INC-1'], ['upload', 'INC-1']]);
});

test('evidence upload targets the selected incident and refreshes its data', async () => {
    const invalidated = [];
    let request;
    const { useUploadCctvEvidence } = loadComponent(path.join('src', 'hooks', 'useCctv.ts'), {
        '@tanstack/react-query': {
            useMutation: (options) => options,
            useQueryClient: () => ({ invalidateQueries: (options) => invalidated.push(options.queryKey) }),
        },
        '../lib/apiClient': {
            apiClient: { post: async (url, body) => { request = { url, body }; return {}; } },
        },
    });
    const mutation = useUploadCctvEvidence();
    const file = new File(['evidence'], 'video.mp4', { type: 'video/mp4' });
    const args = { incidentNumber: 'INC/1', file };
    const result = await mutation.mutationFn(args);
    mutation.onSuccess(result, args);
    assert.equal(request.url, '/api/cctv/incidents/INC%2F1/files');
    assert.equal(request.body.get('file'), file);
    assert.deepEqual(invalidated, [['cctv', 'incident', 'INC/1'], ['cctv', 'incidents']]);
});

test('shared pager navigates to first and last pages and disables boundary buttons', () => {
    const { Pagination } = loadComponent(path.join('src', 'app', 'components', 'Pagination.tsx'), {});
    for (const currentPage of [1, 2, 3]) {
        const selected = [];
        const pager = Pagination({
            currentPage, totalPages: 3, onPageChange: (page) => selected.push(page), t: (key) => key,
        });
        const children = React.Children.toArray(pager.props.children);
        const first = children[0].type(children[0].props);
        const last = children[4].type(children[4].props);
        assert.equal(first.props.disabled, currentPage === 1);
        assert.equal(last.props.disabled, currentPage === 3);
        if (!first.props.disabled) first.props.onClick();
        if (!last.props.disabled) last.props.onClick();
        assert.deepEqual(selected, currentPage === 1 ? [3] : currentPage === 3 ? [1] : [1, 3]);
    }
});
