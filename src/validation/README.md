# validation

Live field validation with one fixed error red. Framework-free core, one React
field wrapper, no imports from the host app and no theme coupling: drop the
`validation/` folder into any React + Tailwind project and it works.

## Usage (three lines)

```tsx
const rules = [requiredError('Email is required'), emailError('Enter a valid email address')]
<Field label="Email" value={email} onChange={setEmail} rules={rules} message={(key) => key} type="email" />
// submit: if (!firstError(email, rules)) save()
```

The error appears as soon as the value is wrong while typing, clears on the
keystroke that fixes it, and also shows when the field is left empty
(`forceTouched` marks every field after a failed submit).

## Behaviour

| Situation | What the user sees |
| --- | --- |
| Typing, value wrong | error message + red border, tinted fill, ring |
| Typing, value fixed | error disappears on that keystroke |
| Empty, never touched | nothing (a fresh form is not a wall of red) |
| Empty, left (blur) | the required error |
| After a failed submit | `forceTouched`, so every invalid field shows |

## Colour

`ERROR_PALETTE` is the standard error red (`#DC2626` text/border, `#FEF2F2`
fill). The styles read `var(--c-error-600, #DC2626)`, so a host that defines the
variables can theme them, and a host that defines nothing still gets a real
error red. Nothing here reads a brand or theme colour, so a tenant's own palette
can never repaint an error.

## API

- `requiredError`, `emailError`, `minLengthError` → `Rule<T>`: value in, error key or null out.
- `firstError(value, rules)` → the first failing key, for submit checks.
- `liveError(value, rules, touched)` / `isFieldInvalid(...)` → what to show now.
- `<Field />` → label, input, error message, hint, adornment; wires `aria-invalid` and `aria-describedby`.
