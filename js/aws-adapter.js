
const AwsAdapter = {
    name: 'AwsAdapter',
    _apiBase: '',
    _imageCache: {},

    init() {
        this._apiBase = AppConfig.aws.apiBaseUrl.replace(/\/$/, '');
        this._imageCache = {};

        if (!this._apiBase) {
            throw new Error('AWS API base URL is not configured.');
        }

        return Promise.resolve();
    },

    async _resolveItemImageUrl(item) {
        if (!item) return item;

        if (item.imageKey && !item.imageUrl) {
            try {
                item.imageUrl = await this.getImageUrl(item.imageKey);
            } catch (err) {
                item.imageUrl = null;
            }
        } else if (!item.imageUrl) {
            item.imageUrl = null;
        }

        return item;
    },

    async _fetch(path, options = {}) {
        const url = `${this._apiBase}${path}`;

        const headers = {
            'Content-Type': 'application/json',
            ...(options.headers || {}),
        };

        if (Auth.isLoggedIn()) {
            const idToken = typeof Auth.getIdToken === 'function'
                ? Auth.getIdToken()
                : null;

            if (!idToken) {
                throw new Error('Authentication error. Please sign in again.');
            }

            headers['Authorization'] = idToken;
        }

        const response = await fetch(url, {
            ...options,
            headers
        });

        if (!response.ok) {
            const errorBody = await response.json().catch(() => ({}));
            const errorMsg = errorBody.error ||
                errorBody.message ||
                `Request failed (${response.status})`;

            throw new Error(errorMsg);
        }

        return response.json();
    },

    async getItems(filters = {}) {
        const params = new URLSearchParams();

        if (filters.search) params.set('search', filters.search);
        if (filters.category) params.set('category', filters.category);
        if (filters.reportType) params.set('reportType', filters.reportType);
        if (filters.collectionStatus) {
            params.set('collectionStatus', filters.collectionStatus);
        }

        const query = params.toString();
        const path = '/items' + (query ? `?${query}` : '');

        const items = await this._fetch(path);

        if (Array.isArray(items)) {
            await Promise.all(
                items.map(item => this._resolveItemImageUrl(item))
            );
        }

        return items;
    },

    async getItem(itemId) {
        const item = await this._fetch(
            `/items/${encodeURIComponent(itemId)}`
        );

        return this._resolveItemImageUrl(item);
    },

    async createItem(itemData) {
        const created = await this._fetch('/items', {
            method: 'POST',
            body: JSON.stringify(itemData),
        });

        return this._resolveItemImageUrl(created);
    },

    async uploadImage(file) {
        const urlData = await this._fetch('/upload-url', {
            method: 'POST',
            body: JSON.stringify({
                fileName: file.name,
                contentType: file.type,
            }),
        });

        const formData = new FormData();

        if (urlData.uploadFields) {
            for (const [key, value] of Object.entries(urlData.uploadFields)) {
                formData.append(key, value);
            }
        }

        formData.append('file', file);

        const uploadResponse = await fetch(urlData.uploadUrl, {
            method: 'POST',
            body: formData,
        });

        if (!uploadResponse.ok) {
            throw new Error(
                'Failed to upload image. Please check the file size and format.'
            );
        }

        return {
            imageKey: urlData.imageKey,
            imageUrl: null,
        };
    },

    async getImageUrl(imageKey) {
        if (!imageKey) return null;

        if (this._imageCache && this._imageCache[imageKey]) {
            return this._imageCache[imageKey];
        }

        try {
            const encodedKey = imageKey
                .split('/')
                .map(segment => encodeURIComponent(segment))
                .join('/');

            const data = await this._fetch(`/images/${encodedKey}`);

            if (data && data.imageUrl) {
                this._imageCache[imageKey] = data.imageUrl;
                return data.imageUrl;
            }
        } catch (err) {
            // Image URL resolution failed; return null gracefully.
        }

        return null;
    },

    async confirmCollection(itemId, claimantName, organiser) {
        const path = `/items/${encodeURIComponent(itemId)}/collect`;

        return await this._fetch(path, {
            method: 'POST',
            body: JSON.stringify({ claimantName }),
        });
    },

    async getCollectionHistory() {
        return this._fetch('/collection_history');
    },

    async getStats() {
        const items = await this._fetch('/items');
        const list = Array.isArray(items) ? items : [];

        return {
            total: list.length,
            lost: list.filter(i => i.reportType === 'LOST').length,
            found: list.filter(i => i.reportType === 'FOUND').length,
            collected: list.filter(
                i => i.collectionStatus === 'COLLECTED'
            ).length,
        };
    },
};
