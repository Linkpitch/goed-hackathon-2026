# list-variants

Lists design variants under `/hackathon/variants` by walking the filesystem at
`/x/alera/projects/hackathon/swarms/variants/swarms/{slug}/variant.yaml` and
extracting `{kind, name, description}` from each.

## Input

```json
{ "kind": "directory" }
```

### Fields

- `kind` (optional): `"directory"` or `"resources"`. When set, only variants of that kind are returned. Anything else returns a 400.

## Output

```json
{
  "variants": [
    {
      "slug": "directory-funding-bubbles",
      "kind": "directory",
      "name": "Funding Bubbles",
      "description": "...",
      "preview_url": "/hackathon/variants/directory-funding-bubbles",
      "thumbnail_url": "/hackathon/variants/directory-funding-bubbles/thumbnail.png"
    }
  ]
}
```

Variants are sorted alphabetically by slug. Slugs missing a `variant.yaml` are
silently skipped (the spec calls for graceful handling while seed variants are
being created in parallel).

## Caching

Results are cached in-process for 60 seconds. Each ephemeral invocation is a
fresh process, so the cache primarily matters for repeat calls within a single
process boundary (tests, sub-routine fan-out).

## Errors

```json
{ "error": "kind must be 'directory' or 'resources'" }
```

## Web Component

```html
<list-variants></list-variants>
<list-variants kind="directory"></list-variants>
```
