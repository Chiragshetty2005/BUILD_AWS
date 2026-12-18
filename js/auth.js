
/* ===================================================================
   Campus Lost & Found — AWS Cognito Authentication Module

   AWS MODE ONLY:
   - Authenticates users through Amazon Cognito.
   - Uses USER_PASSWORD_AUTH.
   - Checks the Cognito Organisers group.
   - Uses verified Cognito claims for organiser identity.
   =================================================================== */

const Auth = {
    _isLoggedIn: false,
    _organiser: null,
    _token: null,
    _accessToken: null,
    _idToken: null,
    _refreshToken: null,
    _groups: [],

    /**
     * Login using AWS Cognito only.
     */
    async login(username, password) {
        return this._cognitoLogin(username, password);
    },

    /**
     * AWS Cognito login using InitiateAuth API.
     */
    async _cognitoLogin(username, password) {
        const region = AppConfig.aws.region || 'ap-southeast-2';
        const clientId = AppConfig.aws.cognitoClientId;
        const userPoolId = AppConfig.aws.cognitoUserPoolId;

        const missing = [];

        if (!userPoolId) missing.push('cognitoUserPoolId');
        if (!clientId) missing.push('cognitoClientId');

        if (missing.length > 0) {
            throw new Error(
                `Cognito configuration missing: ${missing.join(', ')}. Check js/env.js.`
            );
        }

        const endpoint = `https://cognito-idp.${region}.amazonaws.com/`;

        const body = {
            AuthFlow: 'USER_PASSWORD_AUTH',
            ClientId: clientId,
            AuthParameters: {
                USERNAME: username,
                PASSWORD: password
            }
        };

        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-amz-json-1.1',
                    'X-Amz-Target':
                        'AWSCognitoIdentityProviderService.InitiateAuth'
                },
                body: JSON.stringify(body)
            });

            const data = await response.json();

            if (!response.ok || data.__type || data.message) {
                throw new Error(data.message || 'Cognito authentication failed.');
            }

            if (data.ChallengeName === 'NEW_PASSWORD_REQUIRED') {
                throw new Error(
                    'Password change required. Set a permanent password in Cognito first.'
                );
            }

            const tokens = data.AuthenticationResult;

            if (!tokens || !tokens.IdToken) {
                throw new Error(
                    'Unexpected Cognito response. No ID token received.'
                );
            }

            // Decode JWT payload.
            const parseJwt = (tokenStr) => {
                if (!tokenStr || typeof tokenStr !== 'string') return {};

                try {
                    const parts = tokenStr.split('.');
                    if (parts.length < 2) return {};

                    const base64 = parts[1]
                        .replace(/-/g, '+')
                        .replace(/_/g, '/');

                    const jsonStr = decodeURIComponent(
                        Array.prototype.map.call(
                            atob(base64),
                            c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)
                        ).join('')
                    );

                    return JSON.parse(jsonStr);
                } catch {
                    return {};
                }
            };

            const idPayload = parseJwt(tokens.IdToken);
            const accessPayload = parseJwt(tokens.AccessToken);

            // Read Cognito group membership.
            const rawGroups =
                idPayload['cognito:groups'] ||
                accessPayload['cognito:groups'] ||
                [];

            const groups = Array.isArray(rawGroups)
                ? rawGroups
                : [];

            const isOrganiser = groups.some(
                group => String(group).toLowerCase() === 'organisers'
            );

            if (!isOrganiser) {
                throw new Error(
                    'Access denied: Your account must belong to the Organisers Cognito group.'
                );
            }

            // Store authenticated tokens.
            this._accessToken = tokens.AccessToken || null;
            this._idToken = tokens.IdToken;
            this._token = tokens.IdToken;
            this._refreshToken = tokens.RefreshToken || null;
            this._groups = groups;
            this._isLoggedIn = true;

            // Organiser identity comes from Cognito claims.
            this._organiser = {
                name:
                    idPayload.name ||
                    idPayload['cognito:username'] ||
                    accessPayload.username ||
                    idPayload.email ||
                    username,

                id: idPayload.sub || accessPayload.sub || 'ORG-COGNITO',
                email: idPayload.email || username,
                role: 'organiser',
                groups: groups
            };

            console.log(
                '[Auth] Cognito organiser login successful as',
                this._organiser.name
            );

            return this._organiser;

        } catch (err) {
            this._isLoggedIn = false;
            this._organiser = null;
            this._token = null;
            this._accessToken = null;
            this._idToken = null;
            this._refreshToken = null;
            this._groups = [];

            console.error('[Auth] Cognito login failed:', err);

            if (err.message && err.message.includes('Failed to fetch')) {
                throw new Error(
                    'Cannot reach AWS Cognito. Check your internet connection and AWS region.'
                );
            }

            throw err;
        }
    },

    /** Log out the current organiser. */
    logout() {
        this._isLoggedIn = false;
        this._organiser = null;
        this._token = null;
        this._accessToken = null;
        this._idToken = null;
        this._refreshToken = null;
        this._groups = [];

        console.log('[Auth] Logged out');
    },

    /** Check whether an organiser is logged in. */
    isLoggedIn() {
        return this._isLoggedIn;
    },

    /** Check whether the authenticated user belongs to Organisers. */
    isOrganiser() {
        if (!this._isLoggedIn) return false;

        return this._groups.some(
            group => String(group).toLowerCase() === 'organisers'
        );
    },

    /** Get the Cognito ID token for API Gateway. */
    getIdToken() {
        return this._idToken || null;
    },

    /** Get the Cognito access token. */
    getAccessToken() {
        return this._accessToken || null;
    },

    /** Get the primary API token. */
    getToken() {
        return this.getIdToken();
    },

    /** Get the authenticated organiser's identity. */
    getOrganiser() {
        if (!this._isLoggedIn || !this._organiser) return null;

        return { ...this._organiser };
    }
};
