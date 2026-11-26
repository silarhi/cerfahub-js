import { GeneratedPdf } from './generated-pdf.js'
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

export interface Validation {
    valid: boolean
    cerfa: string
    version: string
}

export interface GenerateOptions {
    storeDocument?: boolean
}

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

    cerfas(): Promise<Json[]> {
        return this.http.json('GET', '/api/cerfa', {}, undefined, false)
    }

    cerfa(numero: string, version = 'latest'): Promise<Json> {
        return this.http.json('GET', path(numero, version), {}, undefined, false)
    }

    versions(numero: string): Promise<Json[]> {
        return this.http.json('GET', `/api/cerfa/${encodeURIComponent(numero)}/versions`)
    }

    schema(numero: string, version = 'latest'): Promise<Json> {
        return this.http.json('GET', `${path(numero, version)}/schema`)
    }

    validate(numero: string, version: string, data: Json): Promise<Validation> {
        return this.http.json(
            'POST',
            `${path(numero, version)}/validate`,
            { 'Content-Type': 'application/json' },
            JSON.stringify(data)
        )
    }

    async generate(numero: string, version: string, data: Json, options: GenerateOptions = {}): Promise<GeneratedPdf> {
        const response = await this.http.send(
            'POST',
            `${path(numero, version)}/generate`,
            {
                'Content-Type': 'application/json',
                Accept: 'application/pdf, application/problem+json',
                ...(options.storeDocument === false ? { 'X-Store-Document': 'false' } : {}),
            },
            JSON.stringify(data)
        )

        return GeneratedPdf.fromResponse(response)
    }
}

function path(numero: string, version: string): string {
    return `/api/cerfa/${encodeURIComponent(numero)}/${encodeURIComponent(version)}`
}
