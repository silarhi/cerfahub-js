import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ValidationError } from './index.js'
import { client, json, mockFetch, token } from './test-support.js'

const pdfBytes = new TextEncoder().encode('%PDF-1.7 bytes')

describe('the generation', () => {
    it('returns the PDF', async () => {
        const { fetch, requests } = mockFetch(
            token(),
            new Response(pdfBytes, {
                headers: { 'Content-Type': 'application/pdf', 'X-Document-Id': '0193-doc', 'X-Request-Id': '0193-req' },
            })
        )

        const pdf = await client(fetch).generate('15776', '02', { cession: { lieu: "L'Isle-Jourdain" } })

        expect(`${requests[1]?.method} ${requests[1]?.url}`).toBe(
            'POST https://cerfahub.fr/api/cerfa/15776/02/generate'
        )
        expect(requests[1]?.headers.get('Content-Type')).toBe('application/json')
        expect(requests[1]?.headers.get('Accept')).toBe('application/pdf, application/problem+json')
        expect(requests[1]?.body).toBe('{"cession":{"lieu":"L\'Isle-Jourdain"}}')
        expect(requests[1]?.headers.has('X-Store-Document')).toBe(false)
        expect(pdf.content).toEqual(pdfBytes)
        expect(pdf.documentId).toBe('0193-doc')
        expect(pdf.requestId).toBe('0193-req')
        expect(pdf.deprecation).toBeUndefined()
        expect(pdf.sunset).toBeUndefined()
    })

    it('sends X-Store-Document: false when asked', async () => {
        const { fetch, requests } = mockFetch(token(), new Response(pdfBytes))

        const pdf = await client(fetch).generate('15776', '02', {}, { storeDocument: false })

        expect(requests[1]?.headers.get('X-Store-Document')).toBe('false')
        expect(requests[1]?.body).toBe('{}')
        expect(pdf.documentId).toBeUndefined()
    })

    it('reads the lifecycle headers', async () => {
        const { fetch } = mockFetch(
            token(),
            new Response(pdfBytes, { headers: { Deprecation: '@1798761600', Sunset: 'Wed, 30 Jun 2027 22:00:00 GMT' } })
        )

        const pdf = await client(fetch).generate('15776', '02', {})

        expect(pdf.deprecation?.toISOString()).toBe('2027-01-01T00:00:00.000Z')
        expect(pdf.sunset?.toISOString()).toBe('2027-06-30T22:00:00.000Z')
    })

    it('saves the file', async () => {
        const { fetch } = mockFetch(token(), new Response(pdfBytes))
        const directory = await mkdtemp(join(tmpdir(), 'cerfahub-'))

        await (await client(fetch).generate('15776', '02', {})).save(join(directory, 'cession.pdf'))

        expect(await readFile(join(directory, 'cession.pdf'), 'utf8')).toBe('%PDF-1.7 bytes')
        await rm(directory, { recursive: true })
    })
})

describe('the validation', () => {
    it('returns the answer', async () => {
        const { fetch, requests } = mockFetch(token(), json(200, { valid: true, cerfa: '15776*02', version: '02' }))

        expect(await client(fetch).validate('15776', 'latest', {})).toEqual({
            valid: true,
            cerfa: '15776*02',
            version: '02',
        })
        expect(`${requests[1]?.method} ${requests[1]?.url}`).toBe(
            'POST https://cerfahub.fr/api/cerfa/15776/latest/validate'
        )
        expect(requests[1]?.headers.get('Accept')).toBe('application/json')
        expect(requests[1]?.body).toBe('{}')
    })

    it('rejects invalid data with a ValidationError', async () => {
        const { fetch } = mockFetch(token(), json(422, { status: 422, violations: [] }))

        await expect(client(fetch).validate('15776', '02', { vendeur: {} })).rejects.toBeInstanceOf(ValidationError)
    })
})
