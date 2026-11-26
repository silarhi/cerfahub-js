import { describe, expect, it } from 'vitest'
import { AuthenticationError, TransportError, VERSION } from './index.js'
import { client, json, memoryStore, mockFetch, token } from './test-support.js'

describe('the token', () => {
    it('is asked at the first call with the client credentials', async () => {
        const { fetch, requests } = mockFetch(token(), json(200, []))

        await client(fetch).versions('15776')

        expect(requests[0]?.method).toBe('POST')
        expect(requests[0]?.url).toBe('https://cerfahub.fr/oauth/token')
        expect(requests[0]?.headers.get('Content-Type')).toBe('application/x-www-form-urlencoded')
        expect(requests[0]?.body).toBe('grant_type=client_credentials&client_id=id&client_secret=secret')
        expect(requests[1]?.headers.get('Authorization')).toBe('Bearer token-1')
    })

    it('is reused until a minute before it expires', async () => {
        let now = 1_000_000_000
        const { fetch, requests } = mockFetch(
            token('token-1'),
            json(200, []),
            json(200, []),
            json(200, []),
            token('token-2'),
            json(200, [])
        )
        const sdk = client(fetch, { now: () => now })

        await sdk.versions('15776')
        await sdk.versions('15776')
        now += 3539_000
        await sdk.versions('15776')
        now += 1_000
        await sdk.versions('15776')

        expect(requests).toHaveLength(6)
        expect(requests[3]?.headers.get('Authorization')).toBe('Bearer token-1')
        expect(requests[4]?.url).toBe('https://cerfahub.fr/oauth/token')
        expect(requests[5]?.headers.get('Authorization')).toBe('Bearer token-2')
    })

    it('is kept across clients by a given store', async () => {
        const tokenStore = memoryStore()
        const { fetch, requests } = mockFetch(token(), json(200, []), json(200, []))

        await client(fetch, { tokenStore }).versions('15776')
        await client(fetch, { tokenStore }).versions('15776')

        expect(requests).toHaveLength(3)
        expect(requests[2]?.headers.get('Authorization')).toBe('Bearer token-1')
    })

    it('is stored under a key of the client id and the base URL', async () => {
        const tokenStore = memoryStore()
        const { fetch, requests } = mockFetch(
            token('token-1'),
            json(200, []),
            token('token-2'),
            json(200, []),
            token('token-3'),
            json(200, [])
        )

        await client(fetch, { tokenStore }).versions('15776')
        await client(fetch, { tokenStore, clientId: 'other-id' }).versions('15776')
        await client(fetch, { tokenStore, baseUrl: 'https://staging.cerfahub.fr/' }).versions('15776')

        expect(requests).toHaveLength(6)
        expect(requests[3]?.headers.get('Authorization')).toBe('Bearer token-2')
        expect(requests[4]?.url).toBe('https://staging.cerfahub.fr/oauth/token')
        expect(requests[5]?.headers.get('Authorization')).toBe('Bearer token-3')
    })

    it('refused for a wrong secret is an AuthenticationError', async () => {
        const { fetch, requests } = mockFetch(
            json(401, { error: 'invalid_client', error_description: 'Client authentication failed' })
        )

        const error = await client(fetch)
            .versions('15776')
            .catch((caught: unknown) => caught)

        expect(error).toBeInstanceOf(AuthenticationError)
        expect((error as AuthenticationError).status).toBe(401)
        expect((error as AuthenticationError).detail).toBe('Client authentication failed')
        expect(requests).toHaveLength(1)
    })

    it('is asked again once and the call replayed on a 401', async () => {
        const { fetch, requests } = mockFetch(
            token('token-1'),
            json(401, { title: 'Unauthorized', status: 401 }),
            token('token-2'),
            json(200, [{ version: '02' }])
        )

        expect(await client(fetch).versions('15776')).toEqual([{ version: '02' }])
        expect(requests[3]?.headers.get('Authorization')).toBe('Bearer token-2')
    })

    it('refused twice is an AuthenticationError', async () => {
        const { fetch, requests } = mockFetch(
            token('token-1'),
            json(401, { status: 401 }),
            token('token-2'),
            json(401, { status: 401 })
        )

        await expect(client(fetch).versions('15776')).rejects.toBeInstanceOf(AuthenticationError)
        expect(requests).toHaveLength(4)
    })

    it('unreachable is a TransportError', async () => {
        const { fetch } = mockFetch(new TypeError('fetch failed'))

        await expect(client(fetch).versions('15776')).rejects.toBeInstanceOf(TransportError)
    })

    it('and each call send the User-Agent', async () => {
        const { fetch, requests } = mockFetch(token(), json(200, []))

        await client(fetch).versions('15776')

        expect(VERSION).toBe('1.0.0')
        for (const request of requests) {
            expect(request.headers.get('User-Agent')).toBe(`cerfahub-js/${VERSION}`)
        }
    })

    it('is asked once for parallel calls', async () => {
        const urls: string[] = []
        const fetch = async (input: string | URL | Request): Promise<Response> => {
            const url = String(input)
            urls.push(url)

            return url.endsWith('/oauth/token') ? token() : json(200, [])
        }
        const sdk = client(fetch)

        await Promise.all([sdk.versions('15776'), sdk.versions('15776'), sdk.versions('15776')])

        expect(urls.filter((url) => url.endsWith('/oauth/token'))).toHaveLength(1)
        expect(urls).toHaveLength(4)
    })
})
