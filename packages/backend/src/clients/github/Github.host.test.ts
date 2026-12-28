import { generateKeyPairSync } from 'node:crypto';

const requestedUrls: string[] = [];

const respond = (url: string): unknown => {
    if (url.endsWith('/login/oauth/access_token'))
        return {
            access_token: 'ghu_new',
            refresh_token: 'ghr_new',
            expires_in: 28800,
            refresh_token_expires_in: 15897600,
            token_type: 'bearer',
            scope: '',
        };
    if (url.endsWith('/access_tokens'))
        return {
            token: 'ghs_minted',
            expires_at: new Date(Date.now() + 3600_000).toISOString(),
            permissions: {},
        };
    if (url.endsWith('/graphql'))
        return {
            data: {
                createCommitOnBranch: { commit: { oid: 'oid', url: 'url' } },
            },
        };
    return {};
};

const loadClient = async (host: string) => {
    vi.resetModules();
    const { privateKey } = generateKeyPairSync('rsa', {
        modulusLength: 2048,
        privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
        publicKeyEncoding: { type: 'pkcs1', format: 'pem' },
    });
    vi.stubEnv('GITHUB_HOST', host);
    vi.stubEnv('GITHUB_APP_ID', '1');
    vi.stubEnv('GITHUB_CLIENT_ID', 'client-id');
    vi.stubEnv('GITHUB_CLIENT_SECRET', 'client-secret');
    vi.stubEnv(
        'GITHUB_PRIVATE_KEY',
        Buffer.from(privateKey).toString('base64'),
    );
    return import('./Github');
};

describe('GitHub host', () => {
    beforeEach(() => {
        requestedUrls.length = 0;
        vi.stubGlobal('fetch', async (input: string | URL) => {
            const url = String(input);
            requestedUrls.push(url);
            // The token check fails, so a refresh always follows it.
            const isTokenCheck = url.endsWith('/applications/client-id/token');
            return new Response(JSON.stringify(respond(url)), {
                status: isTokenCheck ? 404 : 200,
                headers: {
                    'content-type': 'application/json',
                    date: new Date().toUTCString(),
                },
            });
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
    });

    it.each([
        {
            host: '',
            web: 'https://github.com',
            api: 'https://api.github.com',
            graphql: 'https://api.github.com/graphql',
        },
        {
            host: 'octocorp.ghe.com',
            web: 'https://octocorp.ghe.com',
            api: 'https://api.octocorp.ghe.com',
            graphql: 'https://api.octocorp.ghe.com/graphql',
        },
        {
            host: 'github.acme.com',
            web: 'https://github.acme.com',
            api: 'https://github.acme.com/api/v3',
            graphql: 'https://github.acme.com/api/graphql',
        },
    ])(
        'sends every request to GITHUB_HOST "$host"',
        async ({ host, web, api, graphql }) => {
            const client = await loadClient(host);

            expect(client.getGithubUserAuthorizeUrl('state')).toContain(
                `${web}/login/oauth/authorize?`,
            );

            await client.getGithubApp().oauth.createToken({ code: 'code' });
            await client.getOrRefreshToken('ghu_old', 'ghr_old');
            expect(requestedUrls).toEqual([
                `${web}/login/oauth/access_token`,
                `${api}/applications/client-id/token`,
                `${web}/login/oauth/access_token`,
            ]);

            requestedUrls.length = 0;
            await expect(client.getInstallationToken('42')).resolves.toBe(
                'ghs_minted',
            );
            await client.userTokenHasRepoAccess('ghu', 'acme', 'repo');
            await client.createSignedCommitOnBranch({
                owner: 'acme',
                repo: 'repo',
                branch: 'main',
                expectedHeadOid: 'sha',
                headline: 'headline',
                body: '',
                fileChanges: { additions: [], deletions: [] },
                token: 'ghu',
            });
            await client.getRepoArchiveStream({
                owner: 'acme',
                repo: 'repo',
                ref: 'main',
                token: 'ghs',
            });
            expect(new Set(requestedUrls)).toEqual(
                new Set([
                    `${api}/app/installations/42/access_tokens`,
                    `${api}/repos/acme/repo`,
                    graphql,
                    `${api}/repos/acme/repo/tarball/main`,
                ]),
            );
        },
        // Every case imports the client afresh.
        30_000,
    );
});
