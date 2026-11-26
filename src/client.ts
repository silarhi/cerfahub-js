import { Http } from './internal/http.js'
import { memoryTokenStore, TokenProvider, type TokenStore } from './internal/token.js'
import { Transport } from './internal/transport.js'

export interface ClientOptions {
    clientId: string
    clientSecret: string
    baseUrl?: string
    fetch?: typeof globalThis.fetch
    tokenStore?: TokenStore
    now?: () => number
}

export type Json = Record<string, unknown>

export class Client {
    private readonly http: Http

    constructor(options: ClientOptions) {
        const transport = new Transport(options.fetch ?? globalThis.fetch, options.baseUrl ?? 'https://cerfahub.fr')
        const tokens = new TokenProvider(
            transport,
            options.clientId,
            options.clientSecret,
            options.tokenStore ?? memoryTokenStore(),
            options.now ?? Date.now
        )
        this.http = new Http(transport, tokens)
    }

    versions(numero: string): Promise<Json[]> {
        return this.http.json('GET', `/api/cerfa/${encodeURIComponent(numero)}/versions`)
    }
}
