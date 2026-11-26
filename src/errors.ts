export class CerfaHubError extends Error {
    override name = 'CerfaHubError'
}

export class TransportError extends CerfaHubError {
    override name = 'TransportError'
}

export interface ApiErrorDetails {
    status: number
    title: string | undefined
    detail: string | undefined
    requestId: string | undefined
    problem: Record<string, unknown>
    headers: Headers
}

export class ApiError extends CerfaHubError {
    override name = 'ApiError'
    readonly status: number
    readonly title: string | undefined
    readonly detail: string | undefined
    readonly requestId: string | undefined
    readonly problem: Record<string, unknown>
    protected readonly headers: Headers

    constructor(message: string, details: ApiErrorDetails) {
        super(message)
        this.status = details.status
        this.title = details.title
        this.detail = details.detail
        this.requestId = details.requestId
        this.problem = details.problem
        this.headers = details.headers
    }
}

export class AuthenticationError extends ApiError {
    override name = 'AuthenticationError'
}

const classes: Record<number, typeof ApiError> = {
    401: AuthenticationError,
    403: AuthenticationError,
}

export async function errorFromResponse(response: Response): Promise<ApiError> {
    const problem = parseProblem(await response.text())
    const title = text(problem.title) ?? text(problem.error)
    const detail = text(problem.detail) ?? text(problem.error_description)
    const ErrorClass = classes[response.status] ?? ApiError

    return new ErrorClass(detail ?? title ?? `HTTP ${response.status}`, {
        status: response.status,
        title,
        detail,
        requestId: response.headers.get('X-Request-Id') ?? undefined,
        problem,
        headers: response.headers,
    })
}

function parseProblem(body: string): Record<string, unknown> {
    try {
        const parsed: unknown = JSON.parse(body)

        return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : {}
    } catch {
        return {}
    }
}

function text(value: unknown): string | undefined {
    return typeof value === 'string' && value !== '' ? value : undefined
}
