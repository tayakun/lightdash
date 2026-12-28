import {
    getGithubApiUrl,
    getGithubAppInstallUrl,
    getGithubHost,
} from './githubHost';

describe('githubHost', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it.each([
        ['', 'github.com'],
        [' Octocorp.GHE.com ', 'octocorp.ghe.com'],
        ['github.acme.com:8443', 'github.acme.com:8443'],
    ])('reads GITHUB_HOST "%s" as %s', (value, expected) => {
        vi.stubEnv('GITHUB_HOST', value);
        expect(getGithubHost()).toBe(expected);
    });

    it.each(['https://octocorp.ghe.com', 'octocorp.ghe.com/path', 'a@b.com'])(
        'rejects GITHUB_HOST "%s"',
        (value) => {
            vi.stubEnv('GITHUB_HOST', value);
            expect(() => getGithubHost()).toThrow(/GITHUB_HOST/);
        },
    );

    it.each([
        ['github.com', 'https://api.github.com', 'github.com/apps'],
        [
            'octocorp.ghe.com',
            'https://api.octocorp.ghe.com',
            'octocorp.ghe.com/apps',
        ],
        [
            'github.acme.com',
            'https://github.acme.com/api/v3',
            'github.acme.com/github-apps',
        ],
    ])('derives the API and install URLs of %s', (host, apiUrl, appsUrl) => {
        vi.stubEnv('GITHUB_HOST', host);
        expect(getGithubApiUrl(host)).toBe(apiUrl);
        expect(getGithubAppInstallUrl('my-app', 'state')).toBe(
            `https://${appsUrl}/my-app/installations/new?state=state`,
        );
    });
});
