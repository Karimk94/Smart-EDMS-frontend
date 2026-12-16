const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const query = require('@tanstack/react-query');

const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'hooks', 'useFolderContents.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;

function folderOptions(parentId, searchTerm = '') {
    const exports = {};
    const load = (name) => {
        if (name === '@tanstack/react-query') return { ...query, useQuery: (options) => options };
        if (name === '../lib/apiClient') return { apiClient: { get: () => new Promise(() => {}) } };
        return require(name);
    };
    new Function('require', 'exports', compiled)(load, exports);
    return exports.useFolderContents({ parentId, searchTerm, apiURL: '/api' });
}

test('cached folder navigation is immediately ready, while uncached folders do not show old contents', () => {
    const client = new query.QueryClient({ defaultOptions: { queries: { retry: false } } });
    const root = { contents: [{ id: 'a', name: 'Folder A', type: 'folder' }] };
    const child = { contents: [{ id: 'b', name: 'Folder B', type: 'folder' }] };
    client.setQueryData(folderOptions(null).queryKey, root);
    client.setQueryData(folderOptions('a').queryKey, child);
    const observer = new query.QueryObserver(client, folderOptions(null));
    const unsubscribe = observer.subscribe(() => {});

    observer.setOptions(folderOptions('a'));
    assert.equal(observer.getCurrentResult().data, child);
    assert.equal(observer.getCurrentResult().isLoading, false);

    observer.setOptions(folderOptions(null));
    assert.equal(observer.getCurrentResult().data, root);
    assert.equal(observer.getCurrentResult().isLoading, false);

    observer.setOptions(folderOptions('new'));
    assert.equal(observer.getCurrentResult().data, undefined);
    assert.equal(observer.getCurrentResult().isLoading, true);

    unsubscribe();
    client.clear();
});

test('searching within the same folder retains the previous results while fetching', () => {
    const client = new query.QueryClient({ defaultOptions: { queries: { retry: false } } });
    const data = { contents: [{ id: 'b', name: 'Folder B', type: 'folder' }] };
    client.setQueryData(folderOptions('a').queryKey, data);
    const observer = new query.QueryObserver(client, folderOptions('a'));
    const unsubscribe = observer.subscribe(() => {});

    observer.setOptions(folderOptions('a', 'Folder'));
    assert.equal(observer.getCurrentResult().data, data);
    assert.equal(observer.getCurrentResult().isPlaceholderData, true);

    unsubscribe();
    client.clear();
});
