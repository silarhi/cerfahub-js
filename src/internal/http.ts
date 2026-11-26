import { AuthenticationError, parseJson } from '../errors.js'
import type { TokenProvider } from './token.js'
import type { Transport } from './transport.js'

export class Http {
    constructor(
        private readonly transport: Transport,
        private readonly tokens: TokenProvider
    ) {}

    async send(
        method: string,
        path: string,
        headers: Record<string, string> = {},
        body?: string,
        authenticated = true
    ): Promise<Response> {
        if (!authenticated) {
            return this.transport.send(method, path, headers, body)
        }

        const token = await this.tokens.get()
        try {
            return await this.transport.send(method, path, { ...headers, Authorization: `Bearer ${token}` }, body)
        } catch (error) {
            if (!(error instanceof AuthenticationError) || error.status !== 401) {
                throw error
            }
        }

        this.tokens.invalidate()

        return this.transport.send(
            method,
            path,
            { ...headers, Authorization: `Bearer ${await this.tokens.get()}` },
            body
        )
    }

    async json<T>(
        method: string,
        path: string,
        headers: Record<string, string> = {},
        body?: string,
        authenticated = true
    ): Promise<T> {
        const response = await this.send(method, path, { Accept: 'application/json', ...headers }, body, authenticated)

        return (await parseJson(response)) as T
    }
}
