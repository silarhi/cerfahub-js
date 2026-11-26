import { Client, type ClientOptions } from './index.js'

export interface RecordedRequest {
    url: string
    method: string
    headers: Headers
    body: string
}

export function mockFetch(...responses: (Response | Error)[]): {
    fetch: typeof globalThis.fetch
    requests: RecordedRequest[]
} {
    const requests: RecordedRequest[] = []
    const fakeFetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
        const request = new Request(input, init)
        requests.push({
            url: request.url,
            method: request.method,
            headers: request.headers,
            body: await request.text(),
        })
        const next = responses.shift()
        if (next instanceof Error) {
            throw next
        }

        return next ?? new Response(null, { status: 200 })
    }

    return { fetch: fakeFetch, requests }
}

export function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })
}

export function token(accessToken = 'token-1', expiresIn = 3600): Response {
    return json(200, { token_type: 'Bearer', expires_in: expiresIn, access_token: accessToken })
}

export function client(fetch: typeof globalThis.fetch, options: Partial<ClientOptions> = {}): Client {
    return new Client({ clientId: 'id', clientSecret: 'secret', fetch, ...options })
}

export function memoryStore(): NonNullable<ClientOptions['tokenStore']> {
    const tokens = new Map<string, { accessToken: string; expiresAt: number }>()

    return {
        get: async (key) => tokens.get(key),
        set: async (key, value) => {
            tokens.set(key, value)
        },
    }
}
