import { writeFile } from 'node:fs/promises'

export class GeneratedPdf {
    constructor(
        readonly content: Uint8Array,
        readonly documentId?: string,
        readonly requestId?: string,
        readonly deprecation?: Date,
        readonly sunset?: Date
    ) {}

    static async fromResponse(response: Response): Promise<GeneratedPdf> {
        const deprecation = response.headers.get('Deprecation') ?? ''
        const sunset = Date.parse(response.headers.get('Sunset') ?? '')

        return new GeneratedPdf(
            new Uint8Array(await response.arrayBuffer()),
            response.headers.get('X-Document-Id') ?? undefined,
            response.headers.get('X-Request-Id') ?? undefined,
            /^@-?\d+$/.test(deprecation) ? new Date(Number(deprecation.slice(1)) * 1000) : undefined,
            Number.isNaN(sunset) ? undefined : new Date(sunset)
        )
    }

    save(path: string): Promise<void> {
        return writeFile(path, this.content)
    }
}
