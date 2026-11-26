import { describe, expect, it } from 'vitest'
import {
    ApiError,
    AuthenticationError,
    CerfaHubError,
    GoneError,
    NotAvailableError,
    NotFoundError,
    PaymentRequiredError,
    RateLimitError,
    UnexpectedResponseError,
    ValidationError,
} from './index.js'
import { client, json, mockFetch } from './test-support.js'

async function call(response: Response): Promise<ApiError> {
    const { fetch } = mockFetch(response)
    const error: unknown = await client(fetch)
        .cerfa('15776')
        .catch((caught: unknown) => caught)
    if (!(error instanceof ApiError)) {
        throw new Error('No ApiError')
    }

    return error
}

describe('the errors', () => {
    it.each([
        [400, ApiError],
        [402, PaymentRequiredError],
        [403, AuthenticationError],
        [404, NotFoundError],
        [406, ApiError],
        [409, NotAvailableError],
        [410, GoneError],
        [413, ApiError],
        [422, ValidationError],
        [429, RateLimitError],
        [500, ApiError],
    ])('%i is its own error', async (status, ErrorClass) => {
        const error = await call(
            json(status, { title: 'An error occurred', detail: 'Something', status }, { 'X-Request-Id': '0193-abc' })
        )

        expect(error.constructor).toBe(ErrorClass)
        expect(error.status).toBe(status)
        expect(error.title).toBe('An error occurred')
        expect(error.detail).toBe('Something')
        expect(error.message).toBe('Something')
        expect(error.requestId).toBe('0193-abc')
    })

    it('give the violations of a 422', async () => {
        const error = await call(
            json(422, {
                status: 422,
                violations: [
                    {
                        propertyPath: '/vendeur/nom',
                        message: 'The data (integer) must match the type: string',
                        code: null,
                    },
                ],
            })
        )

        expect(error).toBeInstanceOf(ValidationError)
        expect((error as ValidationError).violations).toEqual([
            { propertyPath: '/vendeur/nom', message: 'The data (integer) must match the type: string', code: null },
        ])
    })

    it('read Retry-After, then RateLimit-Reset', async () => {
        const retryAfter = await call(json(429, {}, { 'Retry-After': '6', 'RateLimit-Reset': '4' }))
        const reset = await call(json(429, {}, { 'RateLimit-Reset': '4' }))
        const none = await call(json(429, {}))

        expect((retryAfter as RateLimitError).retryAfter).toBe(6)
        expect((reset as RateLimitError).retryAfter).toBe(4)
        expect((none as RateLimitError).retryAfter).toBeUndefined()
    })

    it('keep the status of a body that is not JSON', async () => {
        const error = await call(
            new Response('Request Entity Too Large', { status: 413, headers: { 'Content-Type': 'text/plain' } })
        )

        expect(error.constructor).toBe(ApiError)
        expect(error.status).toBe(413)
        expect(error.problem).toEqual({})
        expect(error.message).toBe('HTTP 413')
    })

    it('make a success that is not JSON an UnexpectedResponseError', async () => {
        const { fetch } = mockFetch(new Response('<html>Portail captif</html>', { status: 200 }))

        const error = await client(fetch)
            .cerfa('15776')
            .catch((caught: unknown) => caught)

        expect(error).toBeInstanceOf(UnexpectedResponseError)
        expect(error).toBeInstanceOf(CerfaHubError)
    })

    it('make a token answer without token an UnexpectedResponseError', async () => {
        const { fetch } = mockFetch(json(200, { token_type: 'Bearer' }))

        await expect(client(fetch).versions('15776')).rejects.toBeInstanceOf(UnexpectedResponseError)
    })
})
