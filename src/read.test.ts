import { describe, expect, it } from 'vitest'
import { client, json, mockFetch, token } from './test-support.js'

describe('the read methods', () => {
    it('list the CERFA without a token', async () => {
        const { fetch, requests } = mockFetch(json(200, [{ numero: '15776' }]))

        expect(await client(fetch).cerfas()).toEqual([{ numero: '15776' }])
        expect(`${requests[0]?.method} ${requests[0]?.url}`).toBe('GET https://cerfahub.fr/api/cerfa')
        expect(requests[0]?.headers.get('Accept')).toBe('application/json')
        expect(requests[0]?.headers.has('Authorization')).toBe(false)
    })

    it('read a CERFA without a token', async () => {
        const { fetch, requests } = mockFetch(json(200, { numero: '15776', version: '02' }))

        expect(await client(fetch).cerfa('15776')).toEqual({ numero: '15776', version: '02' })
        expect(requests[0]?.url).toBe('https://cerfahub.fr/api/cerfa/15776/latest')
        expect(requests[0]?.headers.has('Authorization')).toBe(false)
    })

    it('read the versions and the schema with the token', async () => {
        const { fetch, requests } = mockFetch(token(), json(200, [{ version: '02' }]), json(200, { schema: {} }))
        const sdk = client(fetch)

        expect(await sdk.versions('15776')).toEqual([{ version: '02' }])
        expect(await sdk.schema('15776', '02')).toEqual({ schema: {} })
        expect(requests[1]?.url).toBe('https://cerfahub.fr/api/cerfa/15776/versions')
        expect(requests[2]?.url).toBe('https://cerfahub.fr/api/cerfa/15776/02/schema')
        expect(requests[2]?.headers.get('Authorization')).toBe('Bearer token-1')
        expect(requests[2]?.headers.get('Accept')).toBe('application/json')
    })

    it('encode the segments', async () => {
        const { fetch, requests } = mockFetch(json(200, {}))

        await client(fetch).cerfa('15776/../x', 'la test')

        expect(new URL(requests[0]?.url ?? '').pathname).toBe('/api/cerfa/15776%2F..%2Fx/la%20test')
    })
})
