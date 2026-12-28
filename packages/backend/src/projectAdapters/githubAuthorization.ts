import {
    DbtGithubProjectConfig,
    DbtProjectConfig,
    DbtProjectType,
    ParameterError,
} from '@lightdash/common';
import { getInstallationToken } from '../clients/github/Github';
import { getGithubHost } from '../clients/github/githubHost';
import {
    DEFAULT_GITHUB_HOST_DOMAIN,
    normalizeCredentialHost,
} from '../utils/credentialDestination';

// Worded for "this connection" because the same errors surface for a project's
// own connection and for its additional dbt sources.
export const GITHUB_APP_NOT_INSTALLED_MESSAGE =
    'This connection is set to authenticate with the GitHub App, but the app is not installed for your organization. Install it from Settings > Integrations > GitHub, or switch the connection to a personal access token.';

/**
 * A connection that says "use the GitHub App" but has no installation to use
 * is an error, not a reason to try whatever PAT happens to be stored. Call
 * after the org-level installation has had a chance to fill the id in
 * (see applyCurrentGithubInstallationId).
 */
export const assertGithubInstallationResolved = (
    config: DbtProjectConfig,
): void => {
    if (
        config.type === DbtProjectType.GITHUB &&
        config.authorization_method === 'installation_id' &&
        !config.installation_id
    ) {
        throw new ParameterError(GITHUB_APP_NOT_INSTALLED_MESSAGE);
    }
};

const GITHUB_APP_INSTALLATION_GONE_MESSAGE =
    'This connection is set to authenticate with the Lightdash GitHub App, but its installation no longer exists on GitHub. Reinstall the app from Settings > Integrations > GitHub, or switch the connection to a personal access token.';

// GitHub answers 404 when asked to mint a token for an installation that has
// been uninstalled; the client surfaces it as "Not Found - https://docs…".
const isInstallationNotFound = (error: unknown): boolean =>
    error instanceof Error && /^Not Found\b/.test(error.message);

/**
 * The credential the adapter should clone with. For a GitHub App connection
 * that is always a freshly minted installation token; a stored PAT is never
 * used as a fallback (PROD-11711).
 */
export const getGithubToken = async (
    config: DbtGithubProjectConfig,
): Promise<string | undefined> => {
    if (config.authorization_method !== 'installation_id') {
        return config.personal_access_token;
    }
    assertGithubInstallationResolved(config);
    try {
        return await getInstallationToken(config.installation_id as string);
    } catch (error) {
        // A stored id that outlived its installation used to fail refresh
        // with GitHub's bare "Not Found", which tells the user nothing.
        if (isInstallationNotFound(error)) {
            throw new ParameterError(GITHUB_APP_INSTALLATION_GONE_MESSAGE);
        }
        throw error;
    }
};

/**
 * Host a GitHub dbt clone targets. GitHub App installation tokens are minted
 * by (and only valid against) the host the App is registered on, so a GitHub
 * App connection with any other host is a misconfiguration; a PAT may
 * legitimately target another GitHub Enterprise host.
 */
export const getGithubCloneHostDomain = (
    config: Partial<
        Pick<DbtGithubProjectConfig, 'authorization_method' | 'host_domain'>
    >,
): string | undefined => {
    if (config.authorization_method !== 'installation_id') {
        return config.host_domain;
    }
    const appHost = getGithubHost();
    const connectionHost = normalizeCredentialHost(config.host_domain);
    // The form saves github.com by default and hides the field for the App.
    if (
        connectionHost &&
        connectionHost !== DEFAULT_GITHUB_HOST_DOMAIN &&
        connectionHost !== appHost
    ) {
        throw new ParameterError(
            `This connection is set to authenticate with the GitHub App, which only works with ${appHost}. Remove the custom host domain, or switch the connection to a personal access token.`,
        );
    }
    return appHost;
};

/**
 * The GitHub API client only talks to the App's host, so refuse to send it a
 * credential for a repository that lives on another one.
 */
export const assertGithubApiHost = (
    config: Parameters<typeof getGithubCloneHostDomain>[0],
): void => {
    const connectionHost =
        normalizeCredentialHost(getGithubCloneHostDomain(config)) ||
        DEFAULT_GITHUB_HOST_DOMAIN;
    const appHost = getGithubHost();
    if (connectionHost !== appHost) {
        throw new ParameterError(
            `Write-back is only available for repositories on ${appHost}, but this connection uses ${connectionHost}.`,
        );
    }
};
