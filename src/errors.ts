export class CerfaHubError extends Error {
    override name = 'CerfaHubError'
}

export class TransportError extends CerfaHubError {
    override name = 'TransportError'
}

export class UnexpectedResponseError extends CerfaHubError {
    override name = 'UnexpectedResponseError'
}

export async function parseJson(response: Response): Promise<unknown> {
    const body = await response.text()
    try {
        return JSON.parse(body)
    } catch (error) {
        throw new UnexpectedResponseError('The API answered something that is not JSON', { cause: error })
    }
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

export class PaymentRequiredError extends ApiError {
    override name = 'PaymentRequiredError'
}

export class NotFoundError extends ApiError {
    override name = 'NotFoundError'
}

export class NotAvailableError extends ApiError {
    override name = 'NotAvailableError'
}

export class GoneError extends ApiError {
    override name = 'GoneError'
}

export interface Violation {
    propertyPath: string
    message: string
    code: string | null
}

export class ValidationError extends ApiError {
    override name = 'ValidationError'

    get violations(): Violation[] {
        const violations = Array.isArray(this.problem.violations) ? (this.problem.violations as unknown[]) : []

        return violations
            .filter(
                (violation): violation is Record<string, unknown> => typeof violation === 'object' && violation !== null
            )
            .map((violation) => ({
                propertyPath: typeof violation.propertyPath === 'string' ? violation.propertyPath : '',
                message: typeof violation.message === 'string' ? violation.message : '',
                code: typeof violation.code === 'string' ? violation.code : null,
            }))
    }
}

export class RateLimitError extends ApiError {
    override name = 'RateLimitError'

    get retryAfter(): number | undefined {
        for (const header of ['Retry-After', 'RateLimit-Reset']) {
            const value = this.headers.get(header) ?? ''
            if (/^\d+$/.test(value)) {
                return Number(value)
            }
        }

        return undefined
    }
}

const classes: Record<number, typeof ApiError> = {
    401: AuthenticationError,
    402: PaymentRequiredError,
    403: AuthenticationError,
    404: NotFoundError,
    409: NotAvailableError,
    410: GoneError,
    422: ValidationError,
    429: RateLimitError,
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
