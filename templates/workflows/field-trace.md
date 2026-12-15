# Field-level end-to-end trace

Use when one value is reported or suspected to behave differently at different points — a code, status, key, flag or code value that is written in one place and matched in another. Read-only: the trace never edits business code, and finding a defect here is not authorization to repair it.

Trace **one field at a time**. Name the subject explicitly (for example `<table>.<column>`) before starting. The result fills that field's row in the design's field/enum classification table; a field or enumeration value discovered during the trace is added to the table before any code change.

## 1. Find every writer and every reader

Start from the database column and work outward; never start from a case keyword. Cover every layer the project declares — UI, HTTP API, services, jobs, message consumers, imports, migrations. Search by column name, entity property, DTO field, JSON key, message field and form field name, and where the field is renamed on the way, continue with the new name.

Writers include: form submissions, open APIs, callbacks, message consumption, imports, scheduled-task parameters, migration scripts, triggers, column defaults and framework auto-fill.

## 2. Fill one row per path

Every cell states what happens plus `file:line`. A step that does nothing says so and points at the evidence that it does nothing. A step that was not read says `not inspected`. No blank cells, no inference.

| Path | Client input restriction | Client-side transform | API parsing and validation | Service transform | Write statement and trigger | Transform on read | Display transform | Re-save |
|---|---|---|---|---|---|---|---|---|

Rules for the table:

- New and edit are separate rows; confirm whether they take the same path.
- A CSS `text-transform` is presentation, not conversion: the submitted value may still be raw.
- Record what happens when the API is called directly, bypassing the page.
- For a message path, add the producer's written value and the consumer's parsing to the row.
- A shared helper or interceptor is cited where it is defined, not at each caller.

## 3. Judge only from the table

A problem exists only under one of these, and the finding must name the specific rows or cells that disagree:

1. different writers produce different spellings of the same field;
2. a written spelling is incompatible with at least one reader's matching;
3. saving without changing anything changes the value;
4. only the client restricts the input, and the API accepts a non-standard value.

Each finding carries a status: **verified** (reproduced by a test), **code-confirmed** (read from the code), **suspected**.

## 4. Round-trip test

Test environment only. Every record the test creates carries the unique run prefix (the `auto_mess_` convention from the functional-test prompt) and is removed afterwards; seed data is never modified.

Variants per writer: standard value, all lower case, all upper case, leading and trailing spaces (half-width and full-width), empty string, `null`, omitted.

For each writer:

1. write, then read the stored value from the database;
2. read it back through the query interface and compare with the stored value;
3. submit the read value unchanged as an edit, then compare again;
4. trigger one match that depends on the field (a rule, query or route) and record whether it hits.

Output table: writer | input | stored | read back | value after re-save | matched.

## Completion

The writer/reader inventory carries the search terms and hit counts per term; no cell is blank; the report names the repositories not searched and the tests not run. A trace that ends "not inspected" for a writer is an incomplete trace, not a clean one.
