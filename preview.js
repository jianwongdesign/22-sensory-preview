const loading = document.querySelector('.loading');
const status = document.querySelector('#status');
const meter = document.querySelector('progress');
const retry = document.querySelector('#retry');
const iframe = document.querySelector('#shop');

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
        const [client, response] = await Promise.all([
            import('https://playground.wordpress.net/client/index.js'),
            fetch('storefront.bin')
        ]);
        if (!response.ok) throw new Error('Download failed');
        const payload = new Uint8Array(await response.arrayBuffer());
        const bytes = await crypto.subtle.decrypt({name: 'AES-GCM', iv: payload.subarray(0, 12)}, key, payload.subarray(12));
        status.textContent = 'Preparing your studio visit…';
        const playground = await client.startPlaygroundWeb({
            iframe,
            remoteUrl: 'https://playground.wordpress.net/remote.html',
            blueprint: {
                preferredVersions: {php: '8.3', wp: '7.2'},
                landingPage: '/',
                login: false,
                steps: []
            }
        });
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
