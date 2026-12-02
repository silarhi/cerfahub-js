# CerfaHub TypeScript SDK

The TypeScript client of the [CerfaHub API](https://cerfahub.fr/api): send the data of a French CERFA form as JSON,
get back the official PDF, filled in.

The client requests the OAuth2 token, keeps and renews it, and turns each API error into an exception.

## Installation

```bash
npm install @silarhi/cerfahub
```

Node 20 or later (Deno and Bun too), with no dependency at all: the SDK uses the native `fetch`.

**Server side only.** The secret of your API key must never reach a browser.

## Your first PDF

Create an API key from your CerfaHub dashboard, then:

```ts
import { Client } from '@silarhi/cerfahub'

const cerfahub = new Client({
    clientId: process.env.CERFAHUB_CLIENT_ID ?? '',
    clientSecret: process.env.CERFAHUB_CLIENT_SECRET ?? '',
})

const pdf = await cerfahub.generate('15776', '02', {
    vehicule: { immatriculation: 'FG-482-KL' },
    vendeur: { nom: 'MARTIN Jean-Pierre' },
    acheteur: { nom: 'DUBOIS Claire' },
    signatureVendeur: { lieu: 'Toulouse', date: '2026-10-28' },
})

await pdf.save('cession.pdf')
```

The fields of each form, their types and their constraints are in its schema (`schema()`) and in the API tab of its
page on [cerfahub.fr](https://cerfahub.fr/cerfa). Field names are in French, as on the forms themselves.

A `test_` key (Test environment) works without any other change: its PDFs are stamped SPÉCIMEN and do not count
towards your plan.

## The token

A token is valid for one hour. The client keeps it in memory, which is enough for a long-running Node server. On a
serverless platform, where each call may start a new process, give it a `tokenStore` (Redis, KV...), otherwise each
call will request a new token and end up blocked by the rate limit of `/oauth/token`:

```ts
const cerfahub = new Client({
    clientId,
    clientSecret,
    tokenStore: {
        get: async (key) => JSON.parse((await redis.get(key)) ?? 'null') ?? undefined,
        set: async (key, token) => {
            await redis.set(key, JSON.stringify(token), { PXAT: token.expiresAt })
        },
    },
})
```

## Methods

| Method                                               | Returns                                                |
| ---------------------------------------------------- | ------------------------------------------------------ |
| `cerfas()`                                           | the list of available CERFA forms                      |
| `cerfa(numero, version = 'latest')`                  | a CERFA form                                           |
| `versions(numero)`                                   | its versions (millésimes)                              |
| `schema(numero, version = 'latest')`                 | its JSON schema, under the `schema` key                |
| `validate(numero, version, data)`                    | `{ valid, cerfa, version }`, with no PDF and no billing |
| `generate(numero, version, data, { storeDocument })` | a `GeneratedPdf`                                       |

`version` is `latest` or a two-digit number (`02`). `latest` follows the newest version: in production, pin it, and
move to the next one once you have tested it.

`GeneratedPdf` has `content` (a `Uint8Array`), `save(path)`, `documentId` (when the environment keeps its documents in
Mes documents), `requestId` (to give to support), and `deprecation` / `sunset` when a newer version exists or this one
is going to be retired. `{ storeDocument: false }` does not keep this document in Mes documents.

## Errors

Every error extends `CerfaHubError`. Those of the API extend `ApiError`, which carries `status`, `title`, `detail`,
`requestId` and `problem`.

| Error                     | Status   | When                                                           |
| ------------------------- | -------- | -------------------------------------------------------------- |
| `ValidationError`         | 422      | the data does not match the schema: `violations`               |
| `PaymentRequiredError`    | 402      | the generations of the month are used up, or an invoice is due |
| `RateLimitError`          | 429      | too many calls: wait `retryAfter` seconds                      |
| `AuthenticationError`     | 401, 403 | key refused, or missing scope                                  |
| `NotFoundError`           | 404      | unknown CERFA or version                                       |
| `NotAvailableError`       | 409      | version not available for generation yet                       |
| `GoneError`               | 410      | retired version                                                |
| `ApiError`                | other    | 400, 406, 413, 5xx                                             |
| `TransportError`          |          | the API could not be reached                                   |
| `UnexpectedResponseError` |          | an answer that is not the API's (proxy, wrong URL)             |

A 422 error gives each faulty field, so that you can show it under the right field of your form:

```ts
import { ValidationError } from '@silarhi/cerfahub'

try {
    await cerfahub.generate('15776', '02', data)
} catch (error) {
    if (error instanceof ValidationError) {
        for (const { propertyPath, message, code } of error.violations) {
            // propertyPath: "/vendeur/nom" (JSON Pointer)
        }
    }
}
```

The client does not retry on its own after a 429: it is up to you to wait or to queue the call.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT License. See [LICENSE](LICENSE) for details.
