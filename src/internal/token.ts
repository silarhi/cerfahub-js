import { createHash } from 'node:crypto'
import { parseJson, UnexpectedResponseError } from '../errors.js'
import type { Transport } from './transport.js'

export interface StoredToken {
    accessToken: string
    expiresAt: number
}

export interface TokenStore {
    get(key: string): Promise<StoredToken | undefined>
    set(key: string, token: StoredToken): Promise<void>
}

const MARGIN = 60_000

export function memoryTokenStore(): TokenStore {
    const tokens = new Map<string, StoredToken>()

    return {
        get: async (key) => tokens.get(key),
        set: async (key, token) => {
            tokens.set(key, token)
        },
    }
}

export class TokenProvider {
    private token: StoredToken | undefined
    private stale = false
    private pending: Promise<string> | undefined
    private readonly key: string

    constructor(
        private readonly transport: Transport,
        private readonly clientId: string,
        private readonly clientSecret: string,
        private readonly store: TokenStore,
        private readonly now: () => number
    ) {
        this.key = `cerfahub_token_${createHash('sha256').update(`${transport.baseUrl}\0${clientId}`).digest('hex')}`
    }

    get(): Promise<string> {
        this.pending ??= this.resolve().finally(() => {
            this.pending = undefined
        })

        return this.pending
    }

    private async resolve(): Promise<string> {
        if (!this.stale) {
            this.token ??= await this.store.get(this.key)
        }
        if (this.token === undefined || this.token.expiresAt <= this.now()) {
            this.token = await this.request()
            this.stale = false
            await this.store.set(this.key, this.token)
        }

        return this.token.accessToken
    }

    invalidate(): void {
        this.token = undefined
        this.stale = true
    }

    private async request(): Promise<StoredToken> {
        const now = this.now()
        const response = await this.transport.send(
            'POST',
            '/oauth/token',
            { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
            new URLSearchParams({
                grant_type: 'client_credentials',
                client_id: this.clientId,
                client_secret: this.clientSecret,
            }).toString()
        )
        const body = (await parseJson(response)) as { access_token?: unknown; expires_in?: unknown } | null
        if (typeof body?.access_token !== 'string' || typeof body.expires_in !== 'number') {
            throw new UnexpectedResponseError('The token endpoint answered without access_token or expires_in')
        }

        return { accessToken: body.access_token, expiresAt: now + Math.max(0, body.expires_in * 1000 - MARGIN) }
    }
}
