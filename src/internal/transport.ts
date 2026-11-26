import { errorFromResponse, TransportError } from '../errors.js'
import { VERSION } from '../version.js'

export class Transport {
    readonly baseUrl: string

    constructor(
        private readonly fetch: typeof globalThis.fetch,
        baseUrl: string
    ) {
        this.baseUrl = baseUrl.replace(/\/+$/, '')
    }

    async send(method: string, path: string, headers: Record<string, string> = {}, body?: string): Promise<Response> {
        let response: Response
        try {
            response = await this.fetch(this.baseUrl + path, {
                method,
                headers: { 'User-Agent': `cerfahub-js/${VERSION}`, ...headers },
                ...(body === undefined ? {} : { body }),
            })
        } catch (error) {
            throw new TransportError(error instanceof Error ? error.message : String(error), { cause: error })
        }

        if (response.status >= 400) {
            throw await errorFromResponse(response)
        }

        return response
    }
}
