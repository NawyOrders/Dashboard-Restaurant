// The entry point a screen imports: rules, the live-error decision, the field
// wrapper and the fixed error palette. No app-specific imports.
export {
  requiredError,
  emailError,
  minLengthError,
  firstError,
  liveError,
  isFieldInvalid,
  ERROR_PALETTE,
  errorColor,
  FIELD_INPUT,
  FIELD_MESSAGE,
  FIELD_LABEL,
  type Rule,
} from './core'
export { Field, type FieldProps } from './Field'
