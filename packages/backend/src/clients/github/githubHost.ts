import { ParameterError } from '@lightdash/common';
import {
    DEFAULT_GITHUB_HOST_DOMAIN,
    normalizeCredentialHost,
} from '../../utils/credentialDestination';

/** Web host the instance's GitHub App is registered on. */
export const getGithubHost = (): string => {
    const host =
        normalizeCredentialHost(process.env.GITHUB_HOST) ||
        DEFAULT_GITHUB_HOST_DOMAIN;
    if (!/^[a-z0-9.-]+(:\d+)?$/.test(host)) {
        throw new ParameterError(
            `GITHUB_HOST must be a hostname such as "octocorp.ghe.com", without a scheme or path (got "${host}")`,
        );
    }
    return host;
};

export const isDefaultGithubHost = (): boolean =>
    getGithubHost() === DEFAULT_GITHUB_HOST_DOMAIN;

const isGithubCloudHost = (host: string): boolean =>
    host === DEFAULT_GITHUB_HOST_DOMAIN || host.endsWith('.ghe.com');

/** GitHub Enterprise Server is the only flavour without an `api.` subdomain. */
export const getGithubApiUrl = (host: string): string =>
    isGithubCloudHost(host) ? `https://api.${host}` : `https://${host}/api/v3`;

export const getGithubAppInstallUrl = (
    appName: string,
    state: string,
): string => {
    const host = getGithubHost();
    const appsPath = isGithubCloudHost(host) ? 'apps' : 'github-apps';
    return `https://${host}/${appsPath}/${appName}/installations/new?state=${state}`;
};
