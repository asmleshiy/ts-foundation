# @ts-foundation/openapi

OpenAPI 3.1 documents of an HTTP API from `@ts-foundation/schema` classes, and the HTML of a Scalar API reference to
read them. Operations are plain data, so it works with any framework: an adapter reads a framework's routes into
operations, and the same `Field.*` classes that validate a request describe it.

```sh
pnpm add @ts-foundation/openapi @ts-foundation/schema @ts-foundation/core zod
```

```ts
import { OpenApi } from '@ts-foundation/openapi'
import { Field } from '@ts-foundation/schema'

class CreateUserBody {

  @Field.Email({ description: 'Where the user is reached' })
  email: string

}

class UserParams {

  @Field.Uuid()
  id: string

}

class User {

  @Field.Uuid()
  id: string

  @Field.Email()
  email: string

}

const document = OpenApi.document({
  info: {
    title: 'Users',
    version: '1.0.0',
  },
  operations: [
    {
      body: CreateUserBody,
      method: 'post',
      path: '/users',
      responses: { 201: { of: User } },
    },
    {
      method: 'get',
      params: UserParams,
      path: '/users/:id',
      responses: {
        200: { of: User },
        404: { description: 'No such user' },
      },
    },
  ],
})

const html = OpenApi.page({
  title: 'Users API',
  url: '/docs/openapi.json',
})
```

## Documents

`OpenApi.document(args)` returns an OpenAPI `3.1.1` document as a plain JSON object. Its schemas are JSON Schema
draft 2020-12, as `Schema.openapi` gives them; every class it names is a component, referred to as
`#/components/schemas/<name>`.

| Argument     | What it is                                                                                       |
|--------------|--------------------------------------------------------------------------------------------------|
| `info`       | `{ title, version, description? }`                                                               |
| `operations` | the operations, below                                                                            |
| `responses`  | responses added to every operation not giving that status itself, for the errors any route gives |
| `schemas`    | classes added to the components though no operation names them                                   |
| `envelope`   | `({ schema, status }) => JsonSchema`, wrapping the schema of every JSON response                 |
| `servers`    | `{ url, description? }[]`                                                                        |
| `tags`       | `{ name, description? }[]`                                                                       |

### Operations

| Field                                                          | What it is                                                        |
|----------------------------------------------------------------|-------------------------------------------------------------------|
| `method`                                                       | `delete`, `get`, `head`, `options`, `patch`, `post` or `put`      |
| `path`                                                         | `/users/:id` or `/users/{id}`; `:id` is written `{id}`            |
| `responses`                                                    | a response per status (or `default`), below                       |
| `body`, `body_media_type`                                      | a class, a required request body; `application/json` unless given |
| `query`, `params`, `headers`                                   | classes, one parameter per field                                  |
| `parameters`                                                   | OpenAPI parameter objects, added after those of the classes       |
| `summary`, `description`, `tags`, `operation_id`, `deprecated` | as in OpenAPI                                                     |

Two operations of one method and path throw `TypeFailure`.

### Parameters

Each field of `query`, `params` and `headers` is one parameter:

- named by its input key, its alias when it has one;
- its schema the field's JSON Schema, nested classes inlined, with its `description` and `deprecated`;
- required unless `optional`, `default`, `fallback` or `when` says otherwise; a path parameter is always required;
- left out when `hidden`.

A `{name}` of the path that no field of `params` names is documented as a required string.

### Responses

| Field         | What it is                                                                 |
|---------------|----------------------------------------------------------------------------|
| `of`          | a class, referred to, or `[Class]`, an array of it                         |
| `schema`      | a JSON Schema, as is                                                       |
| `media_type`  | the content's media type, `application/json` unless given                  |
| `headers`     | the headers it carries by name, each `{ schema, description?, required? }` |
| `description` | the status's reason phrase (`Created`) unless given                        |

With neither `of` nor `schema`, a response has no content, unless `media_type` names one (a page, a file), documented
without a schema. Both throw `TypeFailure`.

`envelope` wraps the schema of every response with JSON content (`application/json` or a `*+json` type), an
operation's and the document's, for an API that sends its results inside an object of its own; a file, a page or
text is documented as it is:

```ts
OpenApi.document({
  envelope: ({ schema, status }) => ({
    properties: { [Number(status) >= 400 ? 'error' : 'data']: schema },
    type: 'object',
  }),
  info: {
    title: 'Users',
    version: '1.0.0',
  },
  operations: [],
})
```

## The API reference page

`OpenApi.page(args)` returns the HTML of a Scalar API reference reading a document.

| Argument  | What it is                                                                             |
|-----------|----------------------------------------------------------------------------------------|
| `title`   | the page's title                                                                       |
| `url`     | the document's URL                                                                     |
| `sources` | several documents, `{ title, url, slug?, default? }[]`, for its reader to choose among |
| `script`  | the URL of Scalar's script; `@scalar/api-reference@1.77.0` on jsDelivr unless given    |
| `nonce`   | set on both scripts, for a Content Security Policy allowing scripts by nonce only      |

One of `url` and `sources` is given, else `TypeFailure`. A source's `slug` names it in the page's URL, and `default`
opens it first. The title and the URLs are escaped.

## Not covered

Security schemes, request and response examples, several media types for one body or response, callbacks and
webhooks.
