module-02-http-status-codes/README.md# HTTP Status Code Corrections

A teammate's API returns 200 OK for every response, including errors. Below are the five corrected responses, using a consistent error schema: `{ "error": { "code": "MACHINE_CODE", "message": "human message" } }`.

## 1. Form submission missing a required field

**Original**: 200 OK with `{"error": "name is required"}`
**Corrected**: **400 Bad Request**

This is a client-side validation failure — the request itself is malformed (missing required data), which is exactly what 400 exists for. It is not a 422 here because 422 is reserved for syntactically valid requests that fail semantic/business-rule validation; a genuinely missing required field is a basic malformed-request case.

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "name is required"
  }
}
```

## 2. Requesting a resource that does not exist

**Original**: 200 OK with `{"data": null}`
**Corrected**: **404 Not Found**

Returning 200 with a null payload forces every client to add an extra null-check on top of the HTTP status, defeating the purpose of status codes as a machine-readable signal. A missing resource is unambiguously a 404.

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found"
  }
}
```

## 3. Successfully deleting an account

**Original**: 200 OK with `{"message": "deleted"}`
**Corrected**: **204 No Content**

This was actually a success case, so no error correction is needed for the status code family, but 204 is more correct than 200 here specifically because a DELETE that succeeds has nothing further to return — 204 signals success with an intentionally empty body, so no JSON body should be sent at all.

```
(no body)
```

## 4. Request without a valid auth token

**Original**: 200 OK with `{"error": "please log in"}`
**Corrected**: **401 Unauthorized**

The client has not proven who they are at all (no valid token), which is distinct from being authenticated but forbidden — 401 specifically means "you need to authenticate," and clients rely on this exact code to trigger a re-login flow automatically.

```json
{
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Please log in to continue"
  }
}
```

## 5. Server crashes while processing a payment

**Original**: 200 OK with `{"error": "something went wrong"}`
**Corrected**: **500 Internal Server Error**

This is not the client's fault at all — nothing about the request was wrong, the server itself failed. Returning 200 here is the most dangerous case of the five: a payment client could interpret 200 as "the payment succeeded" and never retry or alert the user, when in fact the charge may have failed or be in an inconsistent state.

```json
{
  "error": {
    "code": "INTERNAL_ERROR",
    "message": "An unexpected error occurred. Please try again."
  }
}
```

## Why returning 200 for errors breaks API clients

Returning 200 for every response forces every client to abandon HTTP status codes entirely and instead parse the response body to determine success or failure, which defeats the entire point of a standardized status-code layer that generic tooling (retry logic, circuit breakers, monitoring/alerting, HTTP caches) can act on without understanding the API's specific JSON shape. It is also actively dangerous for idempotency and retry logic: a client or proxy that retries on 5xx but not on 200 will silently fail to retry a request that actually failed server-side (as in case 5), and monitoring systems that alert on non-2xx rates will report a falsely healthy API even while every request is erroring.
