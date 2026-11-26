# CerfaHub TypeScript SDK

Le client TypeScript de l'[API CerfaHub](https://cerfahub.fr/api) : envoyez les données d'un formulaire CERFA en JSON,
recevez le PDF officiel rempli.

Le client demande le jeton OAuth2, le garde et le renouvelle, et transforme chaque erreur de l'API en exception.

## Installation

```bash
npm install @silarhi/cerfahub
```

Node 20 ou plus (Deno et Bun aussi), sans aucune dépendance : le SDK passe par le `fetch` natif.

**Côté serveur uniquement.** Le secret de votre clé API ne doit jamais partir dans un navigateur.

## Votre premier PDF

Créez une clé API depuis votre tableau de bord CerfaHub, puis :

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

Les champs de chaque formulaire, leur type et leurs contraintes sont dans son schéma (`schema()`) et dans l'onglet API
de sa page sur [cerfahub.fr](https://cerfahub.fr/cerfa).

Une clé `test_` (environnement Test) marche sans rien changer : ses PDF portent la mention SPÉCIMEN et ne comptent pas
dans votre plan.

## Le jeton

Le jeton vaut une heure. Le client le garde en mémoire, ce qui suffit pour un serveur Node qui tourne longtemps. Sur
une plateforme serverless, où chaque appel peut démarrer un nouveau process, donnez-lui un `tokenStore` (Redis, KV...),
sinon chaque appel redemandera un jeton et finira bloqué par la limite de débit de `/oauth/token` :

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

## Les méthodes

| Méthode                                                   | Rend                                                  |
| --------------------------------------------------------- | ----------------------------------------------------- |
| `cerfas()`                                                | la liste des CERFA disponibles                        |
| `cerfa(numero, version = 'latest')`                       | un CERFA                                              |
| `versions(numero)`                                        | ses versions (millésimes)                             |
| `schema(numero, version = 'latest')`                      | son schéma JSON, sous la clé `schema`                 |
| `validate(numero, version, data)`                         | `{ valid, cerfa, version }`, sans PDF ni facturation  |
| `generate(numero, version, data, { storeDocument })`      | un `GeneratedPdf`                                     |

`version` vaut `latest` ou un numéro à deux chiffres (`02`). `latest` suit la version la plus récente : en production,
fixez-la, et passez à la suivante quand vous l'avez testée.

`GeneratedPdf` a `content` (un `Uint8Array`), `save(chemin)`, `documentId` (quand l'environnement garde ses documents
dans Mes documents), `requestId` (à donner au support), et `deprecation` / `sunset` quand une version plus récente
existe ou que celle-ci sera retirée. `{ storeDocument: false }` ne garde pas ce document dans Mes documents.

## Les erreurs

Toutes les erreurs étendent `CerfaHubError`. Celles de l'API étendent `ApiError`, qui porte `status`, `title`, `detail`,
`requestId` et `problem`.

| Erreur                 | Statut   | Quand                                                        |
| ---------------------- | -------- | ------------------------------------------------------------ |
| `ValidationError`      | 422      | les données ne suivent pas le schéma : `violations`          |
| `PaymentRequiredError` | 402      | les générations du mois sont épuisées, ou une facture attend |
| `RateLimitError`       | 429      | trop d'appels : `retryAfter` secondes à attendre             |
| `AuthenticationError`  | 401, 403 | clé refusée, ou scope manquant                               |
| `NotFoundError`        | 404      | CERFA ou version introuvable                                 |
| `NotAvailableError`    | 409      | version pas encore disponible à la génération                |
| `GoneError`            | 410      | version retirée                                              |
| `ApiError`             | autre    | 400, 406, 413, 5xx                                           |
| `TransportError`       |          | l'API n'a pas pu être jointe                                 |
| `UnexpectedResponseError` |       | une réponse qui n'est pas celle de l'API (proxy, mauvaise URL) |

Une erreur 422 donne chaque champ en cause, pour l'afficher sous le bon champ de votre formulaire :

```ts
import { ValidationError } from '@silarhi/cerfahub'

try {
    await cerfahub.generate('15776', '02', data)
} catch (error) {
    if (error instanceof ValidationError) {
        for (const { propertyPath, message, code } of error.violations) {
            // propertyPath : "/vendeur/nom" (JSON Pointer)
        }
    }
}
```

Le client ne réessaie pas tout seul après une 429 : à vous de décider d'attendre ou de mettre l'appel en file.

## Licence

MIT, voir [LICENSE](LICENSE).
