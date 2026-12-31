const loading = document.querySelector('.loading');
const status = document.querySelector('#status');
const meter = document.querySelector('progress');
const retry = document.querySelector('#retry');
const iframe = document.querySelector('#shop');

async function loadSnapshot(key) {
    const response = await fetch('storefront.bin', {cache: 'no-cache'});
    if (!response.ok) throw new Error('Download failed');
    const length = Number(response.headers.get('Content-Length'));
    let payload;
    if (response.body && length > 0 && !response.headers.get('Content-Encoding')) {
        payload = new Uint8Array(length);
        const reader = response.body.getReader();
        let offset = 0;
        meter.max = length;
        while (true) {
            const {done, value} = await reader.read();
            if (done) break;
            payload.set(value, offset);
            offset += value.length;
            meter.value = offset;
        }
        if (offset !== length) throw new Error('Incomplete download');
    } else {
        payload = new Uint8Array(await response.arrayBuffer());
    }
    meter.removeAttribute('value');
    status.textContent = 'Preparing your studio visit…';
    return crypto.subtle.decrypt({name: 'AES-GCM', iv: payload.subarray(0, 12)}, key, payload.subarray(12));
}

async function startRuntime() {
    const client = await import('https://playground.wordpress.net/client/index.js');
    const playground = await client.startPlaygroundWeb({
        iframe,
        remoteUrl: 'https://playground.wordpress.net/remote.html',
        blueprint: {preferredVersions: {php: '8.3', wp: '7.2'}, landingPage: '/', login: false, steps: []}
    });
    return {client, playground};
}

async function openStudio() {
    const token = new URLSearchParams(location.hash.slice(1)).get('open');
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
        status.textContent = 'Open the full review link to visit the studio.';
        meter.hidden = true;
        document.querySelector('#access').hidden = false;
        return;
    }
    try {
        iframe.inert = true;
        const keyBytes = Uint8Array.from(atob(token.replace(/-/g, '+').replace(/_/g, '/') + '='), ch => ch.charCodeAt(0));
        const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
        const [{client, playground}, bytes] = await Promise.all([startRuntime(), loadSnapshot(key)]);
        await client.importWordPressFiles(playground, {
            wordPressFilesZip: new File([bytes], '22-sensory-studio.zip', {type: 'application/zip'})
        });
        await playground.goTo('/');
        iframe.inert = false;
        loading.hidden = true;
    } catch (error) {
        status.textContent = error.name === 'OperationError'
            ? 'Please reopen the full review link from the private repository.'
            : 'The studio could not load. Check your connection and try again.';
        meter.hidden = true;
        document.querySelector('#access').hidden = error.name !== 'OperationError';
        retry.hidden = error.name === 'OperationError';
    }
}
retry.addEventListener('click', () => location.reload());
openStudio();
